"""
Real-time weather data service using Open-Meteo API (free, no API key required).
Fetches marine/weather conditions at chokepoints and along shipping lanes.
"""

import httpx
from datetime import datetime
from app.data.geo_data import CHOKEPOINTS, PORTS

# Critical maritime locations to monitor
MONITOR_POINTS = {
    # Chokepoints
    "suez_canal": {"lat": 30.43, "lng": 32.34, "label": "Suez Canal"},
    "panama_canal": {"lat": 9.1, "lng": -79.7, "label": "Panama Canal"},
    "strait_of_malacca": {"lat": 2.5, "lng": 101.5, "label": "Strait of Malacca"},
    "strait_of_hormuz": {"lat": 26.56, "lng": 56.25, "label": "Strait of Hormuz"},
    "bab_el_mandeb": {"lat": 12.58, "lng": 43.33, "label": "Bab el-Mandeb"},
    "taiwan_strait": {"lat": 24.0, "lng": 119.0, "label": "Taiwan Strait"},
    "cape_of_good_hope": {"lat": -34.35, "lng": 18.49, "label": "Cape of Good Hope"},
    # Key ports
    "south_china_sea": {"lat": 15.0, "lng": 115.0, "label": "South China Sea"},
    "arabian_sea": {"lat": 15.0, "lng": 65.0, "label": "Arabian Sea"},
    "north_atlantic": {"lat": 45.0, "lng": -30.0, "label": "North Atlantic"},
    "north_pacific": {"lat": 35.0, "lng": -170.0, "label": "North Pacific"},
    "indian_ocean": {"lat": -5.0, "lng": 75.0, "label": "Indian Ocean"},
    "bay_of_bengal": {"lat": 15.0, "lng": 88.0, "label": "Bay of Bengal"},
    "mediterranean": {"lat": 35.0, "lng": 18.0, "label": "Mediterranean Sea"},
}

_client = httpx.AsyncClient(timeout=10.0)


async def fetch_marine_weather(lat: float, lng: float) -> dict:
    """Fetch marine weather from Open-Meteo for a single point."""
    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": lat,
        "longitude": lng,
        "current": "temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,weather_code",
        "hourly": "wind_speed_10m,wind_gusts_10m,precipitation,weather_code,visibility",
        "forecast_days": 3,
        "timezone": "UTC",
    }
    try:
        resp = await _client.get(url, params=params)
        resp.raise_for_status()
        return resp.json()
    except Exception as e:
        return {"error": str(e)}


def _weather_code_to_text(code: int) -> str:
    """Convert WMO weather code to human-readable text."""
    codes = {
        0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
        45: "Fog", 48: "Depositing rime fog",
        51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
        61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
        71: "Slight snow", 73: "Moderate snow", 75: "Heavy snow",
        77: "Snow grains", 80: "Slight rain showers", 81: "Moderate rain showers",
        82: "Violent rain showers", 85: "Slight snow showers", 86: "Heavy snow showers",
        95: "Thunderstorm", 96: "Thunderstorm with slight hail",
        99: "Thunderstorm with heavy hail",
    }
    return codes.get(code, f"Unknown ({code})")


def _assess_maritime_risk(current: dict) -> dict:
    """Assess maritime risk from current weather conditions."""
    wind_speed = current.get("wind_speed_10m", 0)
    wind_gusts = current.get("wind_gusts_10m", 0)
    precipitation = current.get("precipitation", 0)
    weather_code = current.get("weather_code", 0)

    risk_score = 0
    alerts = []

    # Wind assessment (Beaufort scale for maritime)
    if wind_speed > 90:
        risk_score += 40
        alerts.append(f"Hurricane-force winds: {wind_speed} km/h — Shipping SUSPENDED")
    elif wind_speed > 63:
        risk_score += 30
        alerts.append(f"Storm-force winds: {wind_speed} km/h — High risk to vessels")
    elif wind_speed > 50:
        risk_score += 20
        alerts.append(f"Gale-force winds: {wind_speed} km/h — Delays expected")
    elif wind_speed > 34:
        risk_score += 10
        alerts.append(f"Strong winds: {wind_speed} km/h — Caution advised")

    # Gust assessment
    if wind_gusts > 100:
        risk_score += 15
        alerts.append(f"Dangerous gusts: {wind_gusts} km/h")

    # Precipitation
    if precipitation > 20:
        risk_score += 15
        alerts.append(f"Heavy precipitation: {precipitation} mm — Visibility reduced")
    elif precipitation > 5:
        risk_score += 5

    # Thunderstorms
    if weather_code >= 95:
        risk_score += 25
        alerts.append("Active thunderstorms — Lightning risk to operations")

    risk_level = "low"
    if risk_score >= 50:
        risk_level = "critical"
    elif risk_score >= 30:
        risk_level = "high"
    elif risk_score >= 15:
        risk_level = "moderate"

    return {
        "risk_score": min(risk_score, 100),
        "risk_level": risk_level,
        "alerts": alerts,
    }


async def get_all_maritime_weather() -> dict:
    """Fetch weather for all monitored maritime points. Returns structured data for agents."""
    results = {}
    for point_id, point in MONITOR_POINTS.items():
        data = await fetch_marine_weather(point["lat"], point["lng"])
        if "error" in data:
            results[point_id] = {
                "location": point["label"],
                "lat": point["lat"],
                "lng": point["lng"],
                "error": data["error"],
            }
            continue

        current = data.get("current", {})
        risk = _assess_maritime_risk(current)

        results[point_id] = {
            "location": point["label"],
            "lat": point["lat"],
            "lng": point["lng"],
            "timestamp": current.get("time", datetime.utcnow().isoformat()),
            "temperature_c": current.get("temperature_2m"),
            "wind_speed_kmh": current.get("wind_speed_10m"),
            "wind_direction_deg": current.get("wind_direction_10m"),
            "wind_gusts_kmh": current.get("wind_gusts_10m"),
            "precipitation_mm": current.get("precipitation"),
            "weather_code": current.get("weather_code"),
            "weather_description": _weather_code_to_text(current.get("weather_code", 0)),
            **risk,
        }

    return results


def apply_disruption_overlays(weather: dict, disruptions: list[dict]) -> dict:
    """Overlay active weather-related disruptions onto real weather data.
    If a disruption (typhoon, storm, etc.) is near a monitored point, adjust
    the weather to reflect the disruption so the UI stays consistent."""
    import math

    WEATHER_TYPES = {"weather", "storm", "typhoon", "hurricane", "cyclone"}

    active = [
        d for d in disruptions
        if d.get("is_active")
        and (
            d.get("disruption_type", "").lower() in WEATHER_TYPES
            or any(kw in (d.get("title", "") + d.get("description", "")).lower()
                   for kw in ("typhoon", "storm", "hurricane", "cyclone", "monsoon"))
        )
    ]
    if not active:
        return weather

    for point_id, info in weather.items():
        if "error" in info:
            continue
        plat, plng = info["lat"], info["lng"]
        for d in active:
            dlat, dlng = d.get("lat", 0), d.get("lng", 0)
            radius_km = d.get("radius_km", 300)
            # Rough degree distance (1 deg ≈ 111 km)
            dist_deg = math.sqrt((plat - dlat) ** 2 + (plng - dlng) ** 2)
            dist_km = dist_deg * 111
            if dist_km > radius_km * 1.5:
                continue
            # This point is within the disruption zone — override weather
            severity = d.get("severity", 5)
            title = d.get("title", "Severe Weather")
            # Scale wind/conditions to disruption severity
            if severity >= 8:
                info["weather_description"] = "Violent storm — Shipping suspended"
                info["wind_speed_kmh"] = max(info.get("wind_speed_kmh", 0), 100 + severity * 5)
                info["wind_gusts_kmh"] = max(info.get("wind_gusts_kmh", 0), 130 + severity * 5)
                info["precipitation_mm"] = max(info.get("precipitation_mm", 0), 35)
                info["risk_level"] = "critical"
                info["risk_score"] = max(info.get("risk_score", 0), 80)
                info["alerts"] = [f"🌀 {title}", f"Shipping SUSPENDED — Severity {severity}/10"]
            elif severity >= 5:
                info["weather_description"] = "Tropical storm / Heavy rain"
                info["wind_speed_kmh"] = max(info.get("wind_speed_kmh", 0), 60 + severity * 5)
                info["wind_gusts_kmh"] = max(info.get("wind_gusts_kmh", 0), 80 + severity * 7)
                info["precipitation_mm"] = max(info.get("precipitation_mm", 0), 20)
                info["risk_level"] = "high"
                info["risk_score"] = max(info.get("risk_score", 0), 50)
                info["alerts"] = [f"🌀 {title}", f"Delays expected — Severity {severity}/10"]
            else:
                info["weather_description"] = "Developing tropical disturbance"
                info["wind_speed_kmh"] = max(info.get("wind_speed_kmh", 0), 35 + severity * 3)
                info["wind_gusts_kmh"] = max(info.get("wind_gusts_kmh", 0), 50 + severity * 4)
                info["risk_level"] = "moderate" if info.get("risk_level") == "low" else info["risk_level"]
                info["risk_score"] = max(info.get("risk_score", 0), 25)
                info["alerts"] = [f"⚠ {title}", "Monitor closely — conditions developing"]
            break  # Only apply the most relevant disruption per point

    return weather


async def get_weather_summary_for_agents() -> str:
    """Get a text summary of all maritime weather for AI agents to consume."""
    data = await get_all_maritime_weather()
    lines = [f"=== LIVE MARITIME WEATHER REPORT — {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')} ===\n"]

    for point_id, info in data.items():
        if "error" in info:
            lines.append(f"⚠ {info['location']}: Data unavailable")
            continue

        status = f"{info['weather_description']}, Wind: {info['wind_speed_kmh']} km/h"
        if info.get("precipitation_mm", 0) > 0:
            status += f", Precip: {info['precipitation_mm']} mm"

        risk_icon = {"low": "🟢", "moderate": "🟡", "high": "🟠", "critical": "🔴"}.get(info["risk_level"], "⚪")
        lines.append(f"{risk_icon} {info['location']}: {status} — Risk: {info['risk_level'].upper()}")

        for alert in info.get("alerts", []):
            lines.append(f"   ⚠ {alert}")

    return "\n".join(lines)
