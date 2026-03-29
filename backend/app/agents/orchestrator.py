"""
Agent orchestrator: runs all specialized agents in parallel,
then feeds results to the moderator for synthesis.
Supports WebSocket streaming of agent responses.
Injects real-time data from live feeds into agent context.
"""

import asyncio
import json
from app.agents.base import ModeratorAgent, AgentResponse
from app.agents.news_agent import NewsAnalysisAgent
from app.agents.weather_agent import WeatherAgent
from app.agents.geopolitical_agent import GeopoliticalAgent
from app.agents.traffic_agent import TrafficPortAgent
from app.services.live_feed import get_live_feed


# Singleton agent instances
_agents = [
    NewsAnalysisAgent(),
    WeatherAgent(),
    GeopoliticalAgent(),
    TrafficPortAgent(),
]
_moderator = ModeratorAgent()


async def run_analysis(
    disruption: dict,
    shipments: list,
    facilities: list,
    ws_broadcast=None,
) -> dict:
    """
    Run all agents in parallel, then synthesize via moderator.
    Optionally broadcasts each agent's response via WebSocket.

    Returns:
        {
            "agents": [AgentResponse.to_dict(), ...],
            "moderator": { verdict dict },
            "disruption_id": str
        }
    """
    agent_responses: list[AgentResponse] = []

    # Get live data context from real APIs
    feed = get_live_feed()
    live_context = feed.get_full_context_for_agents()

    # Run agents sequentially with stagger to avoid rate limits
    for i, agent in enumerate(_agents):
        try:
            if i > 0:
                await asyncio.sleep(2)  # Stagger API calls
            resp = await agent.analyze(disruption, shipments, facilities, live_data=live_context)
        except Exception as e:
            resp = AgentResponse(
                agent_name=agent.name,
                agent_icon=agent.icon,
                risk_score=50,
                confidence=10,
                assessment=f"Analysis failed: {type(e).__name__}",
                reasoning=str(e)[:200],
                evidence=[],
                recommendation="Manual review recommended.",
            )

        agent_responses.append(resp)

        # Stream to WebSocket if available
        if ws_broadcast:
            await ws_broadcast({
                "type": "agent_response",
                "data": resp.to_dict(),
                "agent_index": i,
                "total_agents": len(_agents),
            })

    # Wait before moderator to avoid rate limit
    await asyncio.sleep(3)

    # Run moderator synthesis
    moderator_verdict = await _moderator.synthesize(agent_responses, disruption)

    if ws_broadcast:
        await ws_broadcast({
            "type": "moderator_verdict",
            "data": moderator_verdict,
        })

    return {
        "agents": [r.to_dict() for r in agent_responses],
        "moderator": moderator_verdict,
        "disruption_id": disruption.get("id", ""),
    }
