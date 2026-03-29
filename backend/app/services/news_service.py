"""
Real-time news & geopolitical intelligence service.
Uses free APIs:
- GDELT Project (free, no key) — global events & conflict data
- RSS feeds from major shipping/logistics news sources
- WikiMedia EventStreams for real-time edits about disruptions
"""

import httpx
import re
from datetime import datetime, timedelta
from html import unescape

_client = httpx.AsyncClient(timeout=15.0)

# ── GDELT: Global event monitoring ─────────────────────────────────────────

GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc"

SUPPLY_CHAIN_QUERIES = [
    "shipping route blocked OR port congestion OR container shipping delay sourcelang:english",
    "Suez Canal ship OR Panama Canal vessel OR Strait Malacca tanker OR Red Sea cargo sourcelang:english",
    "trade sanctions shipping OR tariffs imports exports OR embargo goods sourcelang:english",
    "typhoon port closure OR hurricane shipping OR cyclone maritime freight sourcelang:english",
    "Taiwan strait military vessel OR South China Sea naval incident sourcelang:english",
    "port strike longshoremen OR dock workers walkout OR freight logistics backlog sourcelang:english",
]

# Keywords that indicate an article is likely relevant to supply chain / maritime
_RELEVANCE_KEYWORDS = {
    "ship", "shipping", "port", "cargo", "freight", "vessel", "container",
    "tanker", "maritime", "canal", "strait", "trade", "tariff", "sanctions",
    "logistics", "supply chain", "dock", "harbor", "harbour", "naval",
    "import", "export", "warehouse", "embargo", "customs", "route",
    "disruption", "blockade", "transit", "tonnage", "bulk", "carrier",
}


def _is_relevant(title: str) -> bool:
    """Check if an article title is relevant to supply chain / maritime."""
    title_lower = title.lower()
    # Must contain at least one strong industry keyword (word-boundary match)
    strong_keywords = [
        r"\bship\b", r"\bshipping\b", r"\bport\b", r"\bcargo\b", r"\bfreight\b",
        r"\bvessel\b", r"\bcontainer\b", r"\btanker\b", r"\bmaritime\b",
        r"\bcanal\b", r"\bstrait\b", r"\btrade war\b", r"\btariff\b",
        r"\bsanctions?\b", r"\blogistics\b", r"\bsupply chain\b", r"\bdock\b",
        r"\bharbou?r\b", r"\bnaval\b", r"\bimports?\b", r"\bexports?\b",
        r"\bwarehouse\b", r"\bembargo\b", r"\bcustoms\b", r"\bdisruption\b",
        r"\bblockade\b", r"\btransit\b", r"\btonnage\b", r"\bbulk carrier\b",
        r"\bchokepoint\b", r"\bsea lane\b",
    ]
    return any(re.search(kw, title_lower) for kw in strong_keywords)


async def fetch_gdelt_news(query: str, max_records: int = 10) -> list[dict]:
    """Fetch recent news articles from GDELT matching a query."""
    # GDELT requires OR'd terms wrapped in parentheses (but not sourcelang filters)
    # Split out sourcelang if present
    sourcelang = ""
    if "sourcelang:" in query:
        parts = query.rsplit("sourcelang:", 1)
        query = parts[0].strip()
        sourcelang = f" sourcelang:{parts[1].strip()}"
    if " OR " in query:
        query = f"({query})"
    query = query + sourcelang
    params = {
        "query": query,
        "mode": "artlist",
        "maxrecords": str(max_records),
        "format": "json",
        "timespan": "3d",
        "sort": "datedesc",
    }
    try:
        resp = await _client.get(GDELT_DOC_API, params=params)
        resp.raise_for_status()
        data = resp.json()
        articles = data.get("articles", [])
        return [
            {
                "title": a.get("title", "").strip(),
                "url": a.get("url", ""),
                "source": a.get("domain", ""),
                "date": a.get("seendate", ""),
                "language": a.get("language", "English"),
                "source_country": a.get("sourcecountry", ""),
            }
            for a in articles
            if a.get("title")
        ]
    except Exception as e:
        return [{"error": str(e), "query": query}]


async def get_supply_chain_news() -> list[dict]:
    """Fetch all supply-chain-relevant news from GDELT."""
    all_articles = []
    seen_titles = set()
    for query in SUPPLY_CHAIN_QUERIES:
        articles = await fetch_gdelt_news(query, max_records=8)
        for a in articles:
            if "error" not in a and a["title"] not in seen_titles and _is_relevant(a["title"]):
                seen_titles.add(a["title"])
                all_articles.append(a)
    # Sort by date descending
    all_articles.sort(key=lambda x: x.get("date", ""), reverse=True)
    return all_articles[:25]  # cap at 25


# ── RSS: Shipping-specific news feeds ──────────────────────────────────────

RSS_FEEDS = {
    "gcaptain": "https://gcaptain.com/feed/",
    "splash247": "https://splash247.com/feed/",
    "maritime_executive": "https://maritime-executive.com/feed",
    "freightwaves": "https://www.freightwaves.com/feed",
    "lloyds_list": "https://lloydslist.maritimeintelligence.informa.com/feed",
}


async def fetch_rss_feed(name: str, url: str, limit: int = 5) -> list[dict]:
    """Parse an RSS feed and return articles."""
    try:
        resp = await _client.get(url, headers={"User-Agent": "Supplyment/1.0"})
        resp.raise_for_status()
        xml = resp.text

        # Simple XML parsing (no lxml dependency needed)
        items = re.findall(r"<item>(.*?)</item>", xml, re.DOTALL)[:limit]
        articles = []
        for item in items:
            title_m = re.search(r"<title><!\[CDATA\[(.*?)\]\]></title>|<title>(.*?)</title>", item)
            link_m = re.search(r"<link>(.*?)</link>", item)
            date_m = re.search(r"<pubDate>(.*?)</pubDate>", item)
            desc_m = re.search(r"<description><!\[CDATA\[(.*?)\]\]></description>|<description>(.*?)</description>", item, re.DOTALL)

            title = unescape((title_m.group(1) or title_m.group(2)).strip()) if title_m else ""
            link = link_m.group(1).strip() if link_m else ""
            date = date_m.group(1).strip() if date_m else ""
            desc = ""
            if desc_m:
                raw = (desc_m.group(1) or desc_m.group(2) or "").strip()
                desc = unescape(re.sub(r"<[^>]+>", "", raw))[:300]

            if title:
                articles.append({
                    "title": title,
                    "url": link,
                    "source": name,
                    "date": date,
                    "summary": desc,
                })
        return articles
    except Exception:
        return []


async def get_maritime_news() -> list[dict]:
    """Fetch latest shipping/maritime news from RSS feeds."""
    all_articles = []
    for name, url in RSS_FEEDS.items():
        articles = await fetch_rss_feed(name, url, limit=3)
        all_articles.extend(articles)
    return all_articles


# ── Geopolitical Risk Indicators ───────────────────────────────────────────

GEOPOLITICAL_HOTSPOTS = [
    {
        "region": "Red Sea / Bab el-Mandeb",
        "lat": 12.58, "lng": 43.33,
        "query": "Red Sea shipping attack OR Houthi maritime OR Bab el-Mandeb shipping sourcelang:english",
        "risk_baseline": 0.8,
    },
    {
        "region": "Taiwan Strait",
        "lat": 24.0, "lng": 119.5,
        "query": "Taiwan strait military shipping OR China Taiwan naval exercise sourcelang:english",
        "risk_baseline": 0.6,
    },
    {
        "region": "South China Sea",
        "lat": 15.0, "lng": 115.0,
        "query": "South China Sea dispute shipping OR Philippines China maritime sourcelang:english",
        "risk_baseline": 0.5,
    },
    {
        "region": "Strait of Hormuz / Persian Gulf",
        "lat": 26.56, "lng": 56.25,
        "query": "Hormuz strait shipping OR Iran tanker seizure OR Persian Gulf maritime sourcelang:english",
        "risk_baseline": 0.5,
    },
    {
        "region": "Black Sea / Ukraine",
        "lat": 44.0, "lng": 35.0,
        "query": "Black Sea shipping corridor OR Ukraine grain export maritime sourcelang:english",
        "risk_baseline": 0.7,
    },
    {
        "region": "US-China Trade",
        "lat": 35.0, "lng": -120.0,
        "query": "US China tariff trade war technology sanctions sourcelang:english",
        "risk_baseline": 0.4,
    },
]


async def get_geopolitical_intelligence() -> list[dict]:
    """Assess geopolitical risks at key maritime hotspots using GDELT."""
    results = []
    for hotspot in GEOPOLITICAL_HOTSPOTS:
        articles = await fetch_gdelt_news(hotspot["query"], max_records=8)
        valid = [a for a in articles if "error" not in a]
        article_count = len(valid)

        # More articles = higher current activity
        activity_score = min(1.0, hotspot["risk_baseline"] + (article_count * 0.05))

        # Only include headlines that are somewhat relevant
        _geo_keywords = {"military", "naval", "war", "attack", "conflict", "sanction",
                         "tariff", "missile", "strike", "tension", "defense", "defence",
                         "ship", "shipping", "vessel", "maritime", "strait", "sea", "trade",
                         "iran", "china", "taiwan", "ukraine", "russia", "houthi", "yemen"}
        relevant_headlines = [
            a["title"] for a in valid
            if any(kw in a["title"].lower() for kw in _geo_keywords)
        ][:3]

        results.append({
            "region": hotspot["region"],
            "lat": hotspot["lat"],
            "lng": hotspot["lng"],
            "risk_score": round(activity_score, 2),
            "recent_articles": article_count,
            "headlines": relevant_headlines,
            "sources": list(set(a["source"] for a in valid[:3])),
        })

    return results


# ── Unified summary for AI agents ──────────────────────────────────────────

async def get_news_summary_for_agents() -> str:
    """Get a comprehensive text briefing for AI agents."""
    lines = [f"=== LIVE NEWS & GEOPOLITICAL INTELLIGENCE — {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')} ===\n"]

    # GDELT supply chain news
    lines.append("── SUPPLY CHAIN NEWS (last 72h) ──")
    sc_news = await get_supply_chain_news()
    if sc_news:
        for a in sc_news[:12]:
            lines.append(f"• [{a.get('source', '?')}] {a['title']}")
    else:
        lines.append("  No recent supply chain news available.")

    # Maritime news
    lines.append("\n── MARITIME & SHIPPING NEWS ──")
    maritime = await get_maritime_news()
    if maritime:
        for a in maritime[:8]:
            summary = f" — {a['summary'][:120]}..." if a.get("summary") else ""
            lines.append(f"• [{a['source']}] {a['title']}{summary}")
    else:
        lines.append("  No recent maritime news available.")

    # Geopolitical
    lines.append("\n── GEOPOLITICAL RISK ASSESSMENT ──")
    geo = await get_geopolitical_intelligence()
    for r in geo:
        icon = "🔴" if r["risk_score"] >= 0.7 else "🟠" if r["risk_score"] >= 0.5 else "🟡"
        lines.append(f"{icon} {r['region']}: Risk {r['risk_score']:.0%} ({r['recent_articles']} recent articles)")
        for h in r["headlines"]:
            lines.append(f"   → {h}")

    return "\n".join(lines)
