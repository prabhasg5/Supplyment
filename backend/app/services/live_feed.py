"""
Unified live data feed service.
Aggregates weather, news, and geopolitical data from real APIs
and provides it to the simulation engine and AI agents.
Runs periodic background fetches and caches results.
"""

import asyncio
from datetime import datetime, timedelta

from app.services.weather_service import (
    get_all_maritime_weather,
    get_weather_summary_for_agents,
)
from app.services.news_service import (
    get_supply_chain_news,
    get_maritime_news,
    get_geopolitical_intelligence,
    get_news_summary_for_agents,
)


class LiveDataFeed:
    """Singleton that periodically fetches real-world data and caches it."""

    def __init__(self):
        self._weather_cache: dict = {}
        self._news_cache: list = []
        self._maritime_news_cache: list = []
        self._geopolitical_cache: list = []
        self._weather_summary: str = ""
        self._news_summary: str = ""
        self._last_weather_fetch: datetime | None = None
        self._last_news_fetch: datetime | None = None
        self._running = False
        self._task: asyncio.Task | None = None
        self._broadcast_fn = None  # WebSocket broadcast function

    def set_broadcast(self, fn):
        """Set the WebSocket broadcast function for pushing live updates."""
        self._broadcast_fn = fn

    async def start(self):
        """Start background data fetching (non-blocking)."""
        if self._running:
            return
        self._running = True
        # Don't block startup — fetch in background
        self._task = asyncio.create_task(self._initial_and_periodic())

    async def stop(self):
        """Stop background fetching."""
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass

    async def _initial_and_periodic(self):
        """Do initial fetch then switch to periodic mode."""
        try:
            await self._fetch_all()
        except Exception as e:
            print(f"[LiveFeed] Initial fetch error (non-fatal): {e}")
        await self._periodic_fetch()

    async def _periodic_fetch(self):
        """Periodically refresh live data."""
        while self._running:
            try:
                # Weather: every 5 minutes
                if not self._last_weather_fetch or (
                    datetime.utcnow() - self._last_weather_fetch > timedelta(minutes=5)
                ):
                    await self._fetch_weather()

                # News: every 10 minutes
                if not self._last_news_fetch or (
                    datetime.utcnow() - self._last_news_fetch > timedelta(minutes=10)
                ):
                    await self._fetch_news()

            except Exception as e:
                print(f"Live data feed error: {e}")

            await asyncio.sleep(60)  # Check every minute

    async def _fetch_all(self):
        """Fetch all data sources."""
        await asyncio.gather(
            self._fetch_weather(),
            self._fetch_news(),
            return_exceptions=True,
        )

    async def _fetch_weather(self):
        """Fetch and cache weather data from Open-Meteo API."""
        try:
            weather = await get_all_maritime_weather()
            self._weather_cache = weather
            self._weather_summary = await get_weather_summary_for_agents()
            self._last_weather_fetch = datetime.utcnow()
            print(f"[LiveFeed] Weather updated: {len(self._weather_cache)} points")
            # Push to connected clients
            if self._broadcast_fn:
                await self._broadcast_fn({
                    "type": "live_weather_update",
                    "data": self._weather_cache,
                    "timestamp": self._last_weather_fetch.isoformat(),
                })
        except Exception as e:
            print(f"[LiveFeed] Weather fetch error: {e}")

    async def _fetch_news(self):
        """Fetch and cache news data."""
        try:
            results = await asyncio.gather(
                get_supply_chain_news(),
                get_maritime_news(),
                get_geopolitical_intelligence(),
                get_news_summary_for_agents(),
                return_exceptions=True,
            )
            if not isinstance(results[0], Exception):
                self._news_cache = results[0]
            if not isinstance(results[1], Exception):
                self._maritime_news_cache = results[1]
            if not isinstance(results[2], Exception):
                self._geopolitical_cache = results[2]
            if not isinstance(results[3], Exception):
                self._news_summary = results[3]
            self._last_news_fetch = datetime.utcnow()
            total_articles = len(self._news_cache) + len(self._maritime_news_cache)
            print(f"[LiveFeed] News updated: {len(self._news_cache)} articles, {len(self._geopolitical_cache)} hotspots")
            # Push to connected clients
            if self._broadcast_fn:
                await self._broadcast_fn({
                    "type": "live_news_update",
                    "data": {
                        "supply_chain": self._news_cache[:15],
                        "maritime": self._maritime_news_cache[:10],
                        "geopolitical": self._geopolitical_cache,
                    },
                    "total_articles": total_articles,
                    "timestamp": self._last_news_fetch.isoformat(),
                })
        except Exception as e:
            print(f"[LiveFeed] News fetch error: {e}")

    # ── Public getters ──────────────────────────────────────────────────────

    @property
    def weather(self) -> dict:
        return self._weather_cache

    @property
    def news(self) -> list:
        return self._news_cache

    @property
    def maritime_news(self) -> list:
        return self._maritime_news_cache

    @property
    def geopolitical(self) -> list:
        return self._geopolitical_cache

    @property
    def weather_summary(self) -> str:
        return self._weather_summary

    @property
    def news_summary(self) -> str:
        return self._news_summary

    def get_full_context_for_agents(self) -> str:
        """Get combined weather + news context for AI agent consumption."""
        parts = []
        if self._weather_summary:
            parts.append(self._weather_summary)
        if self._news_summary:
            parts.append(self._news_summary)
        if not parts:
            return "No live data available yet. Agents should rely on historical context and synthetic disruption data."
        return "\n\n".join(parts)

    def get_weather_at(self, lat: float, lng: float, radius_deg: float = 5.0) -> list[dict]:
        """Get weather data for points near a given location."""
        nearby = []
        for pid, data in self._weather_cache.items():
            if "error" in data:
                continue
            dlat = abs(data["lat"] - lat)
            dlng = abs(data["lng"] - lng)
            if dlat < radius_deg and dlng < radius_deg:
                nearby.append(data)
        return nearby

    def to_dict(self) -> dict:
        """Serializable snapshot of all live data."""
        return {
            "weather": self._weather_cache,
            "news": self._news_cache[:15],
            "maritime_news": self._maritime_news_cache[:10],
            "geopolitical": self._geopolitical_cache,
            "last_weather_fetch": self._last_weather_fetch.isoformat() if self._last_weather_fetch else None,
            "last_news_fetch": self._last_news_fetch.isoformat() if self._last_news_fetch else None,
        }


# Singleton
_feed: LiveDataFeed | None = None


def get_live_feed() -> LiveDataFeed:
    global _feed
    if _feed is None:
        _feed = LiveDataFeed()
    return _feed
