from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.db.postgres import get_db
from app.models.database import Organization, Facility, Shipment, Inventory, Disruption

router = APIRouter()


@router.get("/overview")
async def data_overview(db: AsyncSession = Depends(get_db)):
    """Get an overview of all data in the system."""
    orgs = (await db.execute(select(func.count(Organization.id)))).scalar()
    facilities = (await db.execute(select(func.count(Facility.id)))).scalar()
    shipments = (await db.execute(select(func.count(Shipment.id)))).scalar()
    disruptions = (await db.execute(
        select(func.count(Disruption.id)).where(Disruption.is_active == True)
    )).scalar()

    return {
        "organizations": orgs,
        "facilities": facilities,
        "active_shipments": shipments,
        "active_disruptions": disruptions,
    }


@router.get("/organizations")
async def list_organizations(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Organization))
    orgs = result.scalars().all()
    return [o.to_dict() for o in orgs]


@router.get("/facilities")
async def list_facilities(org_id: str = None, db: AsyncSession = Depends(get_db)):
    query = select(Facility)
    if org_id:
        query = query.where(Facility.org_id == org_id)
    result = await db.execute(query)
    facilities = result.scalars().all()
    return [f.to_dict() for f in facilities]


@router.get("/inventory")
async def list_inventory(facility_id: str = None, db: AsyncSession = Depends(get_db)):
    query = select(Inventory)
    if facility_id:
        query = query.where(Inventory.facility_id == facility_id)
    result = await db.execute(query)
    inventory = result.scalars().all()
    return [i.to_dict() for i in inventory]


@router.get("/globe")
async def globe_data(db: AsyncSession = Depends(get_db)):
    """Get all data needed for the globe visualization in a single call."""
    # Facilities as points
    facilities_result = await db.execute(select(Facility))
    facilities = [f.to_dict() for f in facilities_result.scalars().all()]

    # Active shipments as arcs
    shipments_result = await db.execute(select(Shipment))
    shipments = [s.to_dict() for s in shipments_result.scalars().all()]

    # Active disruptions as rings
    disruptions_result = await db.execute(
        select(Disruption).where(Disruption.is_active == True)
    )
    disruptions = [d.to_dict() for d in disruptions_result.scalars().all()]

    # Organizations
    orgs_result = await db.execute(select(Organization))
    orgs = [o.to_dict() for o in orgs_result.scalars().all()]

    return {
        "organizations": orgs,
        "facilities": facilities,
        "shipments": shipments,
        "disruptions": disruptions,
    }
