"""
Simulation Engine: Event ticker that drives real-time supply chain updates.
Each tick (5 seconds real-time = 1 hour simulation time):
- Advances shipment positions along routes
- Updates inventory levels
- Checks for scripted disruption events
- Triggers agent analysis on new disruptions
- Broadcasts all changes via WebSocket
"""

import asyncio
import random
from datetime import datetime, timedelta
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.postgres import async_session
from app.models.database import Shipment, Disruption, SimulationState, Inventory
from app.agents.orchestrator import run_analysis
from app.data.generator import _interpolate_position


class SimulationEngine:
    """Manages the simulation loop and event injection."""

    def __init__(self, broadcast_fn=None):
        self._running = False
        self._task: asyncio.Task | None = None
        self._broadcast = broadcast_fn
        self._tick_count = 0
        self._sim_time = datetime.utcnow()
        self._tick_interval = 5  # seconds between ticks
        self._hours_per_tick = 1  # simulation hours per real tick

    @property
    def is_running(self) -> bool:
        return self._running

    @property
    def tick_count(self) -> int:
        return self._tick_count

    @property
    def sim_time(self) -> datetime:
        return self._sim_time

    async def start(self):
        """Start the simulation loop."""
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._run_loop())

    async def stop(self):
        """Stop the simulation loop."""
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def _run_loop(self):
        """Main simulation loop."""
        while self._running:
            try:
                await self._tick()
                await asyncio.sleep(self._tick_interval)
            except asyncio.CancelledError:
                break
            except Exception as e:
                print(f"Simulation tick error: {e}")
                await asyncio.sleep(self._tick_interval)

    async def _tick(self):
        """Execute one simulation tick."""
        self._tick_count += 1
        self._sim_time += timedelta(hours=self._hours_per_tick)

        async with async_session() as db:
            # 1. Advance shipment positions
            shipment_updates = await self._advance_shipments(db)

            # 2. Check for scripted disruptions
            new_disruptions = await self._check_disruption_events(db)

            # 3. Update simulation state
            await db.execute(
                update(SimulationState).where(SimulationState.id == "main").values(
                    current_tick=self._tick_count,
                    simulation_time=self._sim_time,
                    is_running=True,
                )
            )
            await db.commit()

        # 4. Broadcast state to connected clients
        if self._broadcast:
            await self._broadcast({
                "type": "simulation_tick",
                "tick": self._tick_count,
                "simulation_time": self._sim_time.isoformat(),
                "shipment_updates": shipment_updates,
                "new_disruptions": [d.to_dict() if hasattr(d, 'to_dict') else d for d in new_disruptions],
            })

        # 5. If new disruptions, trigger agent analysis (fire-and-forget)
        if new_disruptions:
            for disr in new_disruptions:
                asyncio.create_task(self._auto_analyze(disr))

    async def _advance_shipments(self, db: AsyncSession) -> list[dict]:
        """Move in-transit shipments along their routes."""
        result = await db.execute(
            select(Shipment).where(Shipment.status.in_(["in_transit", "delayed"]))
        )
        shipments = result.scalars().all()
        updates = []

        for ship in shipments:
            # Sea freight: very slow progression so routes stay visible
            # ~0.001 per tick (5s) → full journey takes ~1000 ticks ≈ 83 minutes
            progress_per_tick = 0.001

            # Delayed shipments move even slower
            if ship.status == "delayed":
                progress_per_tick *= 0.5

            new_progress = min(1.0, ship.progress + progress_per_tick)

            # Interpolate new position
            waypoints = ship.route_waypoints or []
            if waypoints:
                wp_tuples = [(w[0], w[1]) for w in waypoints]
                new_lat, new_lng = _interpolate_position(wp_tuples, new_progress)
            else:
                new_lat = ship.current_lat
                new_lng = ship.current_lng

            # Check if delivered
            new_status = ship.status
            if new_progress >= 1.0:
                new_status = "delivered"

            ship.progress = round(new_progress, 4)
            ship.current_lat = round(new_lat, 4)
            ship.current_lng = round(new_lng, 4)
            ship.status = new_status

            updates.append({
                "id": ship.id,
                "progress": ship.progress,
                "current_lat": ship.current_lat,
                "current_lng": ship.current_lng,
                "status": ship.status,
                "org_id": ship.org_id,
            })

        return updates

    async def _check_disruption_events(self, db: AsyncSession) -> list:
        """Check for scripted disruption events based on simulation tick."""
        new_disruptions = []

        # Scripted events at specific ticks
        scripted = {
            3: {
                "disruption_type": "weather",
                "title": "Tropical Storm Forming in Western Pacific",
                "description": "Tropical depression organizing ~800km east of Philippines. Projected to intensify to tropical storm within 24 hours. Shipping advisory issued for trans-Pacific routes.",
                "severity": 5,
                "lat": 18.0,
                "lng": 128.0,
                "radius_km": 400,
                "is_active": True,
                "estimated_duration_hours": 48,
                "affected_routes": ["shenzhen_to_la", "shanghai_to_la"],
                "source": "simulation",
            },
            8: {
                "disruption_type": "port_congestion",
                "title": "Suez Canal Traffic Jam — 15+ Vessel Queue",
                "description": "Container vessel grounding in Great Bitter Lake section has created a growing queue. Northbound transit suspended. Southbound moving at reduced speed. Estimated clearance in 48-72 hours.",
                "severity": 8,
                "lat": 30.43,
                "lng": 32.34,
                "radius_km": 100,
                "is_active": True,
                "estimated_duration_hours": 72,
                "affected_routes": ["shenzhen_to_rotterdam_suez", "chittagong_to_savannah_suez"],
                "source": "simulation",
            },
            15: {
                "disruption_type": "conflict",
                "title": "Taiwan Strait Military Exercises Announced",
                "description": "PLA Navy announces 3-day live-fire exercises in waters southwest of Taiwan. Commercial shipping advised to reroute. TSMC shipments at risk of delay.",
                "severity": 8,
                "lat": 24.0,
                "lng": 119.5,
                "radius_km": 300,
                "is_active": True,
                "estimated_duration_hours": 96,
                "affected_routes": ["kaohsiung_to_shenzhen"],
                "source": "simulation",
            },
            22: {
                "disruption_type": "infrastructure",
                "title": "Panama Canal Drought — Draft Restrictions",
                "description": "Gatun Lake water levels at historic lows. Daily transit slots reduced from 36 to 24. Maximum draft reduced to 44 feet. Vessels with heavy cargo must lighten load or wait.",
                "severity": 6,
                "lat": 9.1,
                "lng": -79.7,
                "radius_km": 50,
                "is_active": True,
                "estimated_duration_hours": 720,
                "affected_routes": [],
                "source": "simulation",
            },
        }

        if self._tick_count in scripted:
            event = scripted[self._tick_count]
            from app.data.generator import _uid
            disr = Disruption(
                id=_uid(),
                start_time=self._sim_time,
                **event,
            )
            db.add(disr)
            new_disruptions.append(disr)

            # Also randomly delay some shipments near the disruption
            result = await db.execute(
                select(Shipment).where(Shipment.status == "in_transit")
            )
            for ship in result.scalars().all():
                if ship.route_waypoints:
                    # Check if any waypoint is near the disruption
                    for wp in ship.route_waypoints:
                        dist_sq = (wp[0] - event["lat"]) ** 2 + (wp[1] - event["lng"]) ** 2
                        if dist_sq < (event["radius_km"] / 111) ** 2:  # rough deg conversion
                            if random.random() < 0.4:
                                ship.status = "delayed"
                                ship.delay_hours += random.uniform(6, 36)
                                ship.risk_score = min(100, ship.risk_score + random.uniform(15, 40))
                            break

        return new_disruptions

    async def _auto_analyze(self, disruption):
        """Automatically trigger agent analysis for a new disruption."""
        try:
            d_dict = disruption.to_dict() if hasattr(disruption, 'to_dict') else disruption
            async with async_session() as db:
                ship_result = await db.execute(
                    select(Shipment).where(Shipment.status.in_(["in_transit", "delayed"]))
                )
                shipments = [s.to_dict() for s in ship_result.scalars().all()]

                from app.models.database import Facility
                fac_result = await db.execute(select(Facility))
                facilities = [f.to_dict() for f in fac_result.scalars().all()]

            analysis = await run_analysis(
                d_dict, shipments, facilities, ws_broadcast=self._broadcast
            )

            if self._broadcast:
                await self._broadcast({
                    "type": "analysis_complete",
                    "data": analysis,
                })
        except Exception as e:
            print(f"Auto-analysis error: {e}")


# Singleton engine instance
_engine: SimulationEngine | None = None


def get_simulation_engine(broadcast_fn=None) -> SimulationEngine:
    global _engine
    if _engine is None:
        _engine = SimulationEngine(broadcast_fn)
    elif broadcast_fn and not _engine._broadcast:
        _engine._broadcast = broadcast_fn
    return _engine
