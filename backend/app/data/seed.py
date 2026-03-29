"""
Database seed script: populates PostgreSQL with synthetic supply chain data.
Run via `python -m app.data.seed` from the backend directory, or called during app startup.
"""

import asyncio
from datetime import datetime
from sqlalchemy import text
from app.db.postgres import async_session, init_db
from app.models.database import (
    Organization, Facility, Shipment, Inventory, Contract, Disruption, SimulationState,
)
from app.data.generator import generate_all_data


async def seed_database(force: bool = False):
    """
    Seed the database with generated data.
    If force=True, drops and recreates all data.
    Otherwise, skips if data already exists.
    """
    await init_db()

    async with async_session() as session:
        # Check if data already exists
        result = await session.execute(text("SELECT COUNT(*) FROM organizations"))
        count = result.scalar()
        if count and count > 0 and not force:
            print(f"Database already seeded ({count} organizations). Skipping. Use force=True to re-seed.")
            return

        if force:
            # Clear tables in reverse dependency order
            for table in ["disruptions", "contracts", "inventory", "shipments", "facilities", "organizations", "simulation_state"]:
                await session.execute(text(f"DELETE FROM {table}"))
            await session.commit()
            print("Cleared existing data.")

        # Generate data
        data = generate_all_data()
        print(f"Generated: {len(data['organizations'])} orgs, {len(data['facilities'])} facilities, "
              f"{len(data['shipments'])} shipments, {len(data['inventory'])} inventory items, "
              f"{len(data['contracts'])} contracts, {len(data['disruptions'])} disruptions")

        # Organizations
        for org in data["organizations"]:
            session.add(Organization(**org))

        # Facilities
        for fac in data["facilities"]:
            session.add(Facility(**fac))

        # Shipments
        for ship in data["shipments"]:
            session.add(Shipment(**ship))

        # Inventory
        for inv in data["inventory"]:
            inv["id"] = inv.get("id") or str(__import__("uuid").uuid4())
            inv["last_updated"] = datetime.utcnow()
            session.add(Inventory(**inv))

        # Contracts
        for contract in data["contracts"]:
            session.add(Contract(**contract))

        # Disruptions
        for disr in data["disruptions"]:
            session.add(Disruption(**disr))

        # Simulation state
        session.add(SimulationState(
            id="main",
            current_tick=0,
            simulation_time=datetime.utcnow(),
            is_running=False,
            speed_multiplier=1.0,
        ))

        await session.commit()
        print("Database seeded successfully!")


async def main():
    await seed_database(force=True)


if __name__ == "__main__":
    asyncio.run(main())
