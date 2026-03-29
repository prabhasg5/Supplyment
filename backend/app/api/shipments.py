from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.postgres import get_db
from app.models.database import Shipment

router = APIRouter()


@router.get("/")
async def list_shipments(org_id: str = None, db: AsyncSession = Depends(get_db)):
    query = select(Shipment)
    if org_id:
        query = query.where(Shipment.org_id == org_id)
    result = await db.execute(query)
    shipments = result.scalars().all()
    return [s.to_dict() for s in shipments]


@router.get("/{shipment_id}")
async def get_shipment(shipment_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Shipment).where(Shipment.id == shipment_id))
    shipment = result.scalar_one_or_none()
    if not shipment:
        return {"error": "Shipment not found"}
    return shipment.to_dict()
