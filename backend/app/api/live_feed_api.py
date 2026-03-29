"""
Live data feed API endpoints.
Exposes real-time weather, news, and geopolitical data to the frontend.
"""

from fastapi import APIRouter
from app.services.live_feed import get_live_feed

router = APIRouter()


@router.get("/weather")
async def live_weather():
    """Get current maritime weather at all monitored points."""
    feed = get_live_feed()
    return feed.weather


@router.get("/news")
async def live_news():
    """Get recent supply chain and maritime news."""
    feed = get_live_feed()
    return {
        "supply_chain": feed.news[:15],
        "maritime": feed.maritime_news[:10],
    }


@router.get("/geopolitical")
async def live_geopolitical():
    """Get geopolitical risk assessments for key maritime regions."""
    feed = get_live_feed()
    return feed.geopolitical


@router.get("/all")
async def live_all():
    """Get all live data in a single call."""
    feed = get_live_feed()
    return feed.to_dict()


@router.get("/summary")
async def live_summary():
    """Get the text summary that agents consume."""
    feed = get_live_feed()
    return {
        "weather_summary": feed.weather_summary,
        "news_summary": feed.news_summary,
    }
