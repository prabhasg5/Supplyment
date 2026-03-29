from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.postgres import get_db
from app.models.database import Disruption

router = APIRouter()


@router.get("/")
async def list_disruptions(active_only: bool = True, db: AsyncSession = Depends(get_db)):
    query = select(Disruption)
    if active_only:
        query = query.where(Disruption.is_active == True)
    result = await db.execute(query)
    disruptions = result.scalars().all()
    return [d.to_dict() for d in disruptions]


@router.get("/{disruption_id}")
async def get_disruption(disruption_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Disruption).where(Disruption.id == disruption_id))
    disruption = result.scalar_one_or_none()
    if not disruption:
        return {"error": "Disruption not found"}
    return disruption.to_dict()
