import json
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db.postgres import init_db
from app.db.neo4j_client import Neo4jClient

settings = get_settings()


# --- WebSocket Connection Manager ---
class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        data = json.dumps(message, default=str)
        for connection in self.active_connections:
            try:
                await connection.send_text(data)
            except Exception:
                pass


manager = ConnectionManager()


# --- App Lifecycle ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_db()
    # Auto-seed database on first run
    try:
        from app.data.seed import seed_database
        await seed_database(force=False)
    except Exception as e:
        print(f"Seed warning (non-fatal): {e}")
    # Auto-seed Neo4j on first run
    try:
        from app.data.seed_neo4j import seed_neo4j
        await seed_neo4j(force=False)
    except Exception as e:
        print(f"Neo4j seed warning (non-fatal): {e}")
    # Initialize simulation engine with WebSocket broadcast
    from app.services.simulation import get_simulation_engine
    engine = get_simulation_engine(broadcast_fn=manager.broadcast)
    # Start live data feeds (weather, news, geopolitical)
    from app.services.live_feed import get_live_feed
    live_feed = get_live_feed()
    live_feed.set_broadcast(manager.broadcast)
    await live_feed.start()
    yield
    # Shutdown
    await live_feed.stop()
    engine_shutdown = get_simulation_engine()
    await engine_shutdown.stop()
    await Neo4jClient.close()


# --- FastAPI App ---
app = FastAPI(
    title="Supplyment API",
    description="Predictive Supply Chain Routing Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Health Check ---
@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "supplyment-api"}


# --- WebSocket for real-time updates ---
@app.websocket("/ws/updates")
async def websocket_updates(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            if message.get("type") == "ping":
                await websocket.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        manager.disconnect(websocket)


# --- Simulation Control ---
@app.post("/simulation/start")
async def start_simulation():
    from app.services.simulation import get_simulation_engine
    engine = get_simulation_engine(broadcast_fn=manager.broadcast)
    await engine.start()
    return {"status": "running", "tick": engine.tick_count}


@app.post("/simulation/stop")
async def stop_simulation():
    from app.services.simulation import get_simulation_engine
    engine = get_simulation_engine()
    await engine.stop()
    return {"status": "stopped", "tick": engine.tick_count}


@app.get("/simulation/status")
async def simulation_status():
    from app.services.simulation import get_simulation_engine
    engine = get_simulation_engine()
    return {
        "running": engine.is_running,
        "tick": engine.tick_count,
        "simulation_time": engine.sim_time.isoformat(),
    }


# --- Import and register routers ---
from app.api import shipments, routes, disruptions, agents, whatif, data_api, live_feed_api

# Wire WebSocket broadcast into agent API routes
agents.set_ws_broadcast(manager.broadcast)

app.include_router(shipments.router, prefix="/api/shipments", tags=["Shipments"])
app.include_router(routes.router, prefix="/api/routes", tags=["Routes"])
app.include_router(disruptions.router, prefix="/api/disruptions", tags=["Disruptions"])
app.include_router(agents.router, prefix="/api/agents", tags=["AI Agents"])
app.include_router(whatif.router, prefix="/api/whatif", tags=["What-If"])
app.include_router(data_api.router, prefix="/api/data", tags=["Data"])
app.include_router(live_feed_api.router, prefix="/api/live", tags=["Live Feed"])
