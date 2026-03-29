"""
Base agent framework for the AI analysis system.
"""

import json
import asyncio
from abc import ABC, abstractmethod
from groq import AsyncGroq
from app.config import get_settings

settings = get_settings()
_groq_client: AsyncGroq | None = None


def get_groq_client() -> AsyncGroq:
    global _groq_client
    if _groq_client is None:
        _groq_client = AsyncGroq(api_key=settings.GROQ_API_KEY)
    return _groq_client


class AgentResponse:
    """Structured response from an AI agent."""

    def __init__(
        self,
        agent_name: str,
        agent_icon: str,
        risk_score: int,
        confidence: int,
        assessment: str,
        reasoning: str,
        evidence: list[str],
        recommendation: str,
        affected_routes: list[str] | None = None,
    ):
        self.agent_name = agent_name
        self.agent_icon = agent_icon
        self.risk_score = risk_score  # 0-100
        self.confidence = confidence  # 0-100
        self.assessment = assessment  # one-line summary
        self.reasoning = reasoning  # detailed explanation
        self.evidence = evidence  # bullet-point evidence
        self.recommendation = recommendation
        self.affected_routes = affected_routes or []

    def to_dict(self) -> dict:
        return {
            "agent_name": self.agent_name,
            "agent_icon": self.agent_icon,
            "risk_score": self.risk_score,
            "confidence": self.confidence,
            "assessment": self.assessment,
            "reasoning": self.reasoning,
            "evidence": self.evidence,
            "recommendation": self.recommendation,
            "affected_routes": self.affected_routes,
        }


class BaseAgent(ABC):
    """Abstract base class for all AI agents."""

    name: str = "Base Agent"
    icon: str = "🤖"
    expertise: str = "General analysis"

    @abstractmethod
    def get_system_prompt(self) -> str:
        """Return the system prompt that defines this agent's persona and expertise."""
        ...

    def build_context(self, disruption: dict, shipments: list, facilities: list, live_data: str = "") -> str:
        """Build the analysis context from supply chain data + live feeds."""
        context_parts = []

        # Live data feeds (weather, news, geopolitical)
        if live_data:
            context_parts.append("## LIVE REAL-TIME DATA FEEDS\n" + live_data)

        # Disruption info
        context_parts.append(f"## Disruption Event\n"
                            f"- Type: {disruption.get('disruption_type', 'unknown')}\n"
                            f"- Title: {disruption.get('title', 'Unknown event')}\n"
                            f"- Description: {disruption.get('description', '')}\n"
                            f"- Severity: {disruption.get('severity', 5)}/10\n"
                            f"- Location: ({disruption.get('lat', 0)}, {disruption.get('lng', 0)})\n"
                            f"- Radius: {disruption.get('radius_km', 100)} km\n"
                            f"- Duration estimate: {disruption.get('estimated_duration_hours', 24)} hours\n"
                            f"- Affected routes: {', '.join(disruption.get('affected_routes', []))}")

        # Affected shipments
        if shipments:
            context_parts.append("\n## Potentially Affected Shipments")
            for s in shipments[:10]:
                context_parts.append(
                    f"- {s.get('cargo_description', s.get('cargo_type', ''))} | "
                    f"{s.get('origin_name', '')} → {s.get('dest_name', '')} | "
                    f"Mode: {s.get('transport_mode', '')} | "
                    f"Value: ${s.get('value_usd', 0):,.0f} | "
                    f"Progress: {s.get('progress', 0)*100:.0f}% | "
                    f"Status: {s.get('status', '')}"
                )

        # Nearby facilities
        if facilities:
            context_parts.append("\n## Nearby Facilities")
            for f in facilities[:8]:
                context_parts.append(
                    f"- {f.get('name', '')} ({f.get('facility_type', '')}) | "
                    f"Org: {f.get('org_id', '')} | "
                    f"Utilization: {f.get('current_utilization', 0)*100:.0f}%"
                )

        return "\n".join(context_parts)

    async def analyze(
        self, disruption: dict, shipments: list, facilities: list, live_data: str = ""
    ) -> AgentResponse:
        """Run the agent's analysis using Groq LLM."""
        context = self.build_context(disruption, shipments, facilities, live_data)

        response_format = """{
    "risk_score": <0-100>,
    "confidence": <0-100>,
    "assessment": "<one-line summary>",
    "reasoning": "<2-3 sentence detailed analysis>",
    "evidence": ["<evidence point 1>", "<evidence point 2>", ...],
    "recommendation": "<specific actionable recommendation>",
    "affected_routes": ["<route_id_1>", ...]
}"""

        user_prompt = f"""Analyze the following supply chain disruption from your area of expertise ({self.expertise}).

{context}

Respond ONLY with valid JSON in this exact format:
{response_format}

Be specific, cite evidence, and give a clear recommendation. Risk score 0 = no risk, 100 = catastrophic."""

        client = get_groq_client()
        last_error = None
        models = [settings.GROQ_MODEL, settings.GROQ_FALLBACK_MODEL]
        success = False
        for model in models:
            if success:
                break
            for attempt in range(3):
                try:
                    if attempt > 0:
                        wait = 2 ** attempt
                        print(f"[{self.name}] Rate limit retry {attempt} on {model}, waiting {wait}s...")
                        await asyncio.sleep(wait)
                    completion = await client.chat.completions.create(
                        model=model,
                        messages=[
                            {"role": "system", "content": self.get_system_prompt()},
                            {"role": "user", "content": user_prompt},
                        ],
                        temperature=0.3,
                        max_tokens=768,
                        response_format={"type": "json_object"},
                    )
                    raw = completion.choices[0].message.content
                    data = json.loads(raw)
                    return AgentResponse(
                        agent_name=self.name,
                        agent_icon=self.icon,
                        risk_score=max(0, min(100, int(data.get("risk_score", 50)))),
                        confidence=max(0, min(100, int(data.get("confidence", 50)))),
                        assessment=str(data.get("assessment", "")),
                        reasoning=str(data.get("reasoning", "")),
                        evidence=list(data.get("evidence", [])),
                        recommendation=str(data.get("recommendation", "")),
                        affected_routes=list(data.get("affected_routes", [])),
                    )
                except Exception as e:
                    last_error = e
                    print(f"[{self.name}] Error with {model} attempt {attempt}: {e}")
                    if "rate_limit" in str(e).lower() or "429" in str(e):
                        continue
                    break

        return AgentResponse(
            agent_name=self.name,
            agent_icon=self.icon,
            risk_score=50,
            confidence=20,
            assessment=f"Analysis unavailable: {type(last_error).__name__}",
            reasoning=f"The {self.name} could not complete its analysis due to: {str(last_error)[:200]}",
            evidence=[],
            recommendation="Proceed with caution; manual review recommended.",
        )


class ModeratorAgent:
    """
    Synthesizes all agent analyses into a final verdict.
    Runs after all specialized agents complete.
    """

    name = "Moderator"
    icon = "⚖️"

    async def synthesize(self, agent_responses: list[AgentResponse], disruption: dict) -> dict:
        """Combine all agent responses into a final moderated verdict."""
        # Build debate summary for the moderator
        debate = []
        for resp in agent_responses:
            debate.append(
                f"### {resp.agent_name} ({resp.agent_icon})\n"
                f"- Risk Score: {resp.risk_score}/100\n"
                f"- Confidence: {resp.confidence}%\n"
                f"- Assessment: {resp.assessment}\n"
                f"- Reasoning: {resp.reasoning}\n"
                f"- Evidence: {'; '.join(resp.evidence)}\n"
                f"- Recommendation: {resp.recommendation}"
            )

        debate_text = "\n\n".join(debate)

        system_prompt = """You are the Moderator Agent — a senior supply chain risk analyst who synthesizes multiple expert opinions into a final, actionable verdict.

Your role:
1. Weigh each agent's analysis by their confidence level
2. Identify agreements and conflicts between agents
3. Produce a balanced final verdict with clear reasoning
4. Cite which agent's evidence was most compelling
5. Give a concrete, prioritized action plan with SPECIFIC geographic routing suggestions

IMPORTANT — action_plan items MUST be location-aware:
- Name real ports, straits, canals, and waterways (e.g. "Reroute via Cape of Good Hope through Durban and Cape Town")
- Reference real alternative routes: "Divert from Suez Canal to Cape route via Mombasa → Durban → Cape Town → Algeciras"
- Include specific chokepoints to avoid or use: Suez Canal, Panama Canal, Strait of Malacca, Strait of Hormuz, Bab el-Mandeb, Taiwan Strait, South China Sea
- Name intermediate ports for shelter or transshipment: Singapore, Colombo, Jebel Ali, Piraeus, Rotterdam, etc.

You must be objective, data-driven, and decisive. When agents disagree, explain WHY you sided with one over another."""

        user_prompt = f"""## Disruption: {disruption.get('title', 'Unknown')}
Type: {disruption.get('disruption_type', '')}, Severity: {disruption.get('severity', 5)}/10

## Agent Debate
{debate_text}

Synthesize all analyses into a final verdict. Respond ONLY with valid JSON:
{{
    "overall_risk": <0-100>,
    "confidence": <0-100>,
    "verdict": "<one-line final assessment>",
    "explanation": "<2-4 sentences explaining your reasoning, citing which agents you agreed/disagreed with and why>",
    "action_plan": ["<specific action with NAMED ports/routes, e.g. 'Reroute Shenzhen→Rotterdam cargo via Cape of Good Hope: Shenzhen → Singapore → Durban → Cape Town → Algeciras → Rotterdam'>", ...],
    "agreements": ["<point where agents agreed>", ...],
    "conflicts": ["<point where agents disagreed and your resolution>", ...]
}}"""

        client = get_groq_client()
        last_error = None
        models = [settings.GROQ_MODEL, settings.GROQ_FALLBACK_MODEL]
        for model in models:
            for attempt in range(3):
                try:
                    if attempt > 0:
                        wait = 2 ** attempt
                        print(f"[Moderator] Rate limit retry {attempt} on {model}, waiting {wait}s...")
                        await asyncio.sleep(wait)
                    completion = await client.chat.completions.create(
                        model=model,
                        messages=[
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        temperature=0.2,
                        max_tokens=768,
                        response_format={"type": "json_object"},
                    )
                    raw = completion.choices[0].message.content
                    data = json.loads(raw)
                    return {
                        "overall_risk": max(0, min(100, int(data.get("overall_risk", 50)))),
                        "confidence": max(0, min(100, int(data.get("confidence", 50)))),
                        "verdict": str(data.get("verdict", "")),
                        "explanation": str(data.get("explanation", "")),
                        "action_plan": list(data.get("action_plan", [])),
                        "agreements": list(data.get("agreements", [])),
                        "conflicts": list(data.get("conflicts", [])),
                    }
                except Exception as e:
                    last_error = e
                    print(f"[Moderator] Error with {model} attempt {attempt}: {e}")
                    if "rate_limit" in str(e).lower() or "429" in str(e):
                        continue
                    break

        return {
                "overall_risk": 50,
                "confidence": 20,
                "verdict": f"Synthesis unavailable: {type(last_error).__name__ if last_error else 'Unknown'}",
                "explanation": f"Could not synthesize agent responses: {str(last_error)[:200] if last_error else 'Unknown error'}",
                "action_plan": ["Manual review of all agent assessments recommended"],
                "agreements": [],
                "conflicts": [],
            }
