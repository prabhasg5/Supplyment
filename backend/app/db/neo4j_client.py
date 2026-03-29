from neo4j import AsyncGraphDatabase
from app.config import get_settings

settings = get_settings()


class Neo4jClient:
    _driver = None

    @classmethod
    async def get_driver(cls):
        if cls._driver is None:
            cls._driver = AsyncGraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD),
            )
        return cls._driver

    @classmethod
    async def close(cls):
        if cls._driver is not None:
            await cls._driver.close()
            cls._driver = None

    @classmethod
    async def execute_query(cls, query: str, parameters: dict = None, **kwargs):
        driver = await cls.get_driver()
        params = dict(parameters or {})
        params.update(kwargs)
        async with driver.session() as session:
            result = await session.run(query, params)
            return [record.data() async for record in result]

    @classmethod
    async def execute_write(cls, query: str, parameters: dict = None, **kwargs):
        driver = await cls.get_driver()
        params = dict(parameters or {})
        params.update(kwargs)
        async with driver.session() as session:
            result = await session.run(query, params)
            summary = await result.consume()
            return summary
