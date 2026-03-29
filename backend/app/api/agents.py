from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.postgres import get_db
from app.models.database import Disruption, Shipment, Facility
from app.agents.orchestrator import run_analysis

router = APIRouter()

# Injected by main.py at startup
_ws_broadcast = None

def set_ws_broadcast(fn):
    global _ws_broadcast
    _ws_broadcast = fn


@router.post("/analyze/{disruption_id}")
async def analyze_disruption(disruption_id: str, org_id: str | None = None, db: AsyncSession = Depends(get_db)):
    """Run all AI agents on a specific disruption and return the full debate + verdict."""
    # Fetch disruption
    result = await db.execute(select(Disruption).where(Disruption.id == disruption_id))
    disruption = result.scalar_one_or_none()
    if not disruption:
        return {"error": "Disruption not found"}

    disruption_dict = disruption.to_dict()

    # Fetch potentially affected shipments (in-transit or delayed), optionally filtered by org
    ship_query = select(Shipment).where(Shipment.status.in_(["in_transit", "delayed"]))
    if org_id:
        ship_query = ship_query.where(Shipment.org_id == org_id)
    ship_result = await db.execute(ship_query)
    shipments = [s.to_dict() for s in ship_result.scalars().all()]

    # Fetch facilities, optionally filtered by org
    fac_query = select(Facility)
    if org_id:
        fac_query = fac_query.where(Facility.org_id == org_id)
    fac_result = await db.execute(fac_query)
    facilities = [f.to_dict() for f in fac_result.scalars().all()]

    # Run agent analysis (broadcast to WebSocket if available)
    analysis = await run_analysis(disruption_dict, shipments, facilities, ws_broadcast=_ws_broadcast)
    return analysis


@router.post("/analyze")
async def analyze_custom(scenario: dict, db: AsyncSession = Depends(get_db)):
    """Run AI agents on a custom disruption scenario (for what-if mode)."""
    # Fetch current shipments
    ship_result = await db.execute(
        select(Shipment).where(Shipment.status.in_(["in_transit", "delayed"]))
    )
    shipments = [s.to_dict() for s in ship_result.scalars().all()]

    fac_result = await db.execute(select(Facility))
    facilities = [f.to_dict() for f in fac_result.scalars().all()]

    analysis = await run_analysis(scenario, shipments, facilities, ws_broadcast=_ws_broadcast)
    return analysis


@router.get("/disruptions/active")
async def get_active_disruptions_for_analysis(db: AsyncSession = Depends(get_db)):
    """List active disruptions that can be analyzed."""
    result = await db.execute(
        select(Disruption).where(Disruption.is_active == True)
    )
    disruptions = [d.to_dict() for d in result.scalars().all()]
    return {"disruptions": disruptions, "count": len(disruptions)}
