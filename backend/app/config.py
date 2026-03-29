from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # Database
    DATABASE_URL: str = "postgresql+asyncpg://supplyment:supplyment_dev_2024@localhost:5432/supplyment"
    DATABASE_URL_SYNC: str = "postgresql://supplyment:supplyment_dev_2024@localhost:5432/supplyment"

    # Neo4j
    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USER: str = "neo4j"
    NEO4J_PASSWORD: str = "supplyment_neo4j_2024"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Groq LLM
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    GROQ_FALLBACK_MODEL: str = "llama-3.1-8b-instant"

    # Simulation
    SIMULATION_TICK_SECONDS: int = 5
    SIMULATION_HOURS_PER_TICK: int = 1

    class Config:
        env_file = ".env"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
