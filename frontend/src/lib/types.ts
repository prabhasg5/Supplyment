// ============================================
// Canonical Data Model — TypeScript Types
// Matches backend Pydantic/SQLAlchemy models
// ============================================

export interface Organization {
  id: string;
  name: string;
  industry: string;
  color: string;
  hq_lat: number;
  hq_lng: number;
  description: string;
}

export interface Facility {
  id: string;
  org_id: string;
  name: string;
  facility_type: 'factory' | 'warehouse' | 'port' | 'distribution_center' | 'cold_storage';
  lat: number;
  lng: number;
  city: string;
  country: string;
  capacity: number;
  current_utilization: number;
}

export interface Shipment {
  id: string;
  org_id: string;
  origin_facility_id: string;
  destination_facility_id: string;
  cargo_type: string;
  cargo_description: string;
  weight_kg: number;
  value_usd: number;
  status: 'in_transit' | 'delayed' | 'delivered' | 'rerouted' | 'pending';
  transport_mode: 'sea';
  current_lat: number | null;
  current_lng: number | null;
  progress: number;
  route_waypoints: [number, number][];
  departure_time: string;
  eta: string | null;
  delay_hours: number;
  risk_score: number;
  origin_lat: number;
  origin_lng: number;
  origin_name: string;
  dest_lat: number;
  dest_lng: number;
  dest_name: string;
}

export interface InventoryItem {
  id: string;
  facility_id: string;
  product_name: string;
  product_category: string;
  quantity: number;
  max_capacity: number;
  reorder_point: number;
  unit_value_usd: number;
  last_updated: string;
}

export interface Disruption {
  id: string;
  disruption_type: 'weather' | 'conflict' | 'port_congestion' | 'infrastructure' | 'pandemic';
  title: string;
  description: string;
  severity: number;
  lat: number;
  lng: number;
  radius_km: number;
  is_active: boolean;
  start_time: string;
  estimated_duration_hours: number;
  affected_routes: string[];
  source: 'simulation' | 'api' | 'manual';
}

export interface AgentResponse {
  agent_name: string;
  agent_icon: string;
  assessment: string;
  risk_score: number;
  confidence: number;
  reasoning: string;
  evidence: string[];
  recommendation: string;
  affected_shipments: string[];
  timestamp: string;
}

export interface ModeratorVerdict {
  overall_risk: number;
  confidence: number;
  verdict: string;
  explanation: string;
  action_plan: string[];
  agreements: string[];
  conflicts: string[];
}

export interface RouteRecommendation {
  route_id: string;
  description: string;
  waypoints: { lat: number; lng: number }[];
  total_distance_km: number;
  total_time_hours: number;
  cost_per_kg: number;
  risk_score: number;
  comparison: {
    time_diff_hours: number;
    cost_diff_pct: number;
    risk_reduction: number;
  };
}

export interface GlobeData {
  organizations: Organization[];
  facilities: Facility[];
  shipments: Shipment[];
  disruptions: Disruption[];
}

export type ViewMode = 'globe' | 'map';

export interface WhatIfScenario {
  name: string;
  description: string;
  disruption_type: string;
  severity: number;
  lat: number;
  lng: number;
  radius_km: number;
  duration_hours: number;
}
