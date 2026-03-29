from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class GeoPoint(BaseModel):
    lat: float
    lng: float


class AgentResponse(BaseModel):
    agent_name: str
    agent_icon: str = "🤖"
    assessment: str
    risk_score: int  # 0-100
    confidence: int  # 0-100
    reasoning: str
    evidence: list[str]
    recommendation: str
    affected_shipments: list[str] = []
    timestamp: datetime = None

    def model_post_init(self, __context):
        if self.timestamp is None:
            self.timestamp = datetime.utcnow()


class ModeratorVerdict(BaseModel):
    overall_risk_score: int
    confidence: int
    verdict: str
    explanation: str
    agreements: list[str]
    conflicts: list[str]
    recommended_actions: list[dict]
    agent_responses: list[AgentResponse]
    timestamp: datetime = None

    def model_post_init(self, __context):
        if self.timestamp is None:
            self.timestamp = datetime.utcnow()


class RouteRecommendation(BaseModel):
    route_id: str
    description: str
    waypoints: list[GeoPoint]
    total_distance_km: float
    total_time_hours: float
    cost_per_kg: float
    risk_score: float
    comparison: dict  # {"time_diff_hours": +12, "cost_diff_pct": +15, "risk_reduction": -70}


class WhatIfScenario(BaseModel):
    name: str
    description: str
    disruption_type: str
    severity: int
    affected_region: GeoPoint
    radius_km: float
    duration_hours: float


class DisruptionEvent(BaseModel):
    disruption_type: str
    title: str
    description: str
    severity: int
    lat: float
    lng: float
    radius_km: float = 100
    estimated_duration_hours: float = 24
