from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.postgres import get_db
from app.models.database import Shipment, Facility
from app.agents.orchestrator import run_analysis

router = APIRouter()

# Pre-built what-if scenarios for the demo
PRESET_SCENARIOS = {
    "suez_blocked": {
        "disruption_type": "infrastructure",
        "title": "Suez Canal Fully Blocked",
        "description": "Complete blockage of the Suez Canal due to mega container vessel grounding. All traffic halted. Estimated 7-14 days to clear. All Asia-Europe and Asia-East Coast US routes via Suez affected. Vessels must reroute via Cape of Good Hope adding 10-14 days transit time.",
        "severity": 10,
        "lat": 30.43,
        "lng": 32.34,
        "radius_km": 200,
        "estimated_duration_hours": 240,
        "affected_routes": ["shenzhen_to_rotterdam_suez", "chittagong_to_savannah_suez"],
    },
    "taiwan_conflict": {
        "disruption_type": "conflict",
        "title": "Taiwan Strait Crisis — Full Naval Blockade",
        "description": "Military blockade of Taiwan Strait. All commercial shipping suspended. TSMC chip exports halted indefinitely. Massive semiconductor supply chain disruption. Global tech sector at critical risk.",
        "severity": 10,
        "lat": 24.0,
        "lng": 119.5,
        "radius_km": 500,
        "estimated_duration_hours": 720,
        "affected_routes": ["kaohsiung_to_shenzhen"],
    },
    "pandemic_resurgence": {
        "disruption_type": "pandemic",
        "title": "Global Pandemic Resurgence — Port Lockdowns",
        "description": "New highly transmissible variant triggers port worker infections worldwide. Shanghai, Shenzhen, Singapore, and Rotterdam implement partial lockdowns. Container processing rates drop 60%. Cold chain logistics for pharmaceuticals critically impacted.",
        "severity": 9,
        "lat": 22.54,
        "lng": 114.06,
        "radius_km": 2000,
        "estimated_duration_hours": 2160,
        "affected_routes": ["shenzhen_to_la", "ho_chi_minh_to_la", "shenzhen_to_rotterdam_suez"],
    },
    "us_china_tariffs": {
        "disruption_type": "trade_policy",
        "title": "US-China Trade War Escalation — 50% Tariffs",
        "description": "US imposes 50% blanket tariff on all Chinese imports. China retaliates with export controls on rare earth minerals and semiconductor materials. Apple and Walmart supply chains from China face massive cost increases.",
        "severity": 9,
        "lat": 35.0,
        "lng": 105.0,
        "radius_km": 3000,
        "estimated_duration_hours": 4320,
        "affected_routes": ["shenzhen_to_la", "shanghai_to_la"],
    },
    "red_sea_escalation": {
        "disruption_type": "conflict",
        "title": "Red Sea Total Shipping Halt",
        "description": "Escalated attacks on commercial vessels in the Red Sea and Gulf of Aden. All major carriers suspend Red Sea transit. Suez Canal effectively unusable from the south. All Asia→Europe and Asia→US East Coast traffic forced via Cape of Good Hope.",
        "severity": 9,
        "lat": 13.5,
        "lng": 44.0,
        "radius_km": 800,
        "estimated_duration_hours": 1440,
        "affected_routes": ["chittagong_to_savannah_suez", "shenzhen_to_rotterdam_suez"],
    },
}


@router.get("/presets")
async def get_preset_scenarios():
    """Get available preset what-if scenarios."""
    return {
        key: {"id": key, "title": val["title"], "severity": val["severity"], "type": val["disruption_type"]}
        for key, val in PRESET_SCENARIOS.items()
    }


@router.post("/simulate/{scenario_id}")
async def simulate_preset(scenario_id: str, db: AsyncSession = Depends(get_db)):
    """Run a preset what-if scenario through the AI agent debate."""
    scenario = PRESET_SCENARIOS.get(scenario_id)
    if not scenario:
        return {"error": f"Unknown scenario: {scenario_id}. Available: {list(PRESET_SCENARIOS.keys())}"}

    ship_result = await db.execute(
        select(Shipment).where(Shipment.status.in_(["in_transit", "delayed"]))
    )
    shipments = [s.to_dict() for s in ship_result.scalars().all()]

    fac_result = await db.execute(select(Facility))
    facilities = [f.to_dict() for f in fac_result.scalars().all()]

    analysis = await run_analysis(scenario, shipments, facilities)
    analysis["scenario"] = scenario
    return analysis


@router.post("/simulate")
async def simulate_custom(scenario: dict, db: AsyncSession = Depends(get_db)):
    """Run a custom what-if scenario through the AI agent debate."""
    ship_result = await db.execute(
        select(Shipment).where(Shipment.status.in_(["in_transit", "delayed"]))
    )
    shipments = [s.to_dict() for s in ship_result.scalars().all()]

    fac_result = await db.execute(select(Facility))
    facilities = [f.to_dict() for f in fac_result.scalars().all()]

    analysis = await run_analysis(scenario, shipments, facilities)
    return analysis
