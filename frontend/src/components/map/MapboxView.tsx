"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useSupplyChainStore } from "@/store/supplyChainStore";
import { api, wsClient } from "@/lib/api";
import type {
  Shipment,
  Facility,
  Disruption,
  InventoryItem,
  AgentResponse,
} from "@/lib/types";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

const ORG_COLORS: Record<string, string> = {
  apple: "#0071e3",
  walmart: "#0071ce",
  pfizer: "#a855f7",
};

const TRANSPORT_COLORS: Record<string, string> = {
  sea: "#06b6d4",
  air: "#f59e0b",
  rail: "#10b981",
  truck: "#f97316",
};

const RISK_COLOR = (score: number) => {
  // Normalize: if score > 1, treat as 0-100 scale
  const s = score > 1 ? score / 100 : score;
  if (s >= 0.7) return "#ef4444";
  if (s >= 0.4) return "#f59e0b";
  return "#22c55e";
};

/** Normalize risk score to 0-1 range */
const normalizeRisk = (score: number) => (score > 1 ? score / 100 : score);

/** Display risk as percentage string */
const riskPct = (score: number) => Math.round(normalizeRisk(score) * 100) + "%";

const resolveOrgColor = (orgId: string): string => {
  const key = Object.keys(ORG_COLORS).find((k) =>
    orgId.toLowerCase().includes(k)
  );
  return key ? ORG_COLORS[key] : "#00f0ff";
};

function generateArc(
  start: [number, number],
  end: [number, number],
  numPoints = 64
): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i <= numPoints; i++) {
    const t = i / numPoints;
    const lng = start[0] + (end[0] - start[0]) * t;
    const lat = start[1] + (end[1] - start[1]) * t;
    const dist = Math.sqrt(
      (end[0] - start[0]) ** 2 + (end[1] - start[1]) ** 2
    );
    const bulge = Math.sin(t * Math.PI) * dist * 0.15;
    points.push([lng, lat + bulge]);
  }
  return points;
}

function getShipmentCoords(s: Shipment): [number, number][] {
  if (s.route_waypoints?.length >= 2) {
    return s.route_waypoints.map(
      ([lat, lng]) => [lng, lat] as [number, number]
    );
  }
  if (s.transport_mode === "sea") {
    return generateArc(
      [s.origin_lng, s.origin_lat],
      [s.dest_lng, s.dest_lat]
    );
  }
  return [
    [s.origin_lng, s.origin_lat],
    [s.dest_lng, s.dest_lat],
  ];
}

function shipmentToRouteGeoJSON(
  s: Shipment,
  overrideColor?: string
): GeoJSON.Feature {
  return {
    type: "Feature",
    properties: {
      id: s.id,
      transport_mode: s.transport_mode,
      status: s.status,
      risk_score: s.risk_score,
      progress: s.progress,
      org_id: s.org_id,
      color: overrideColor ?? TRANSPORT_COLORS[s.transport_mode] ?? "#00f0ff",
    },
    geometry: { type: "LineString", coordinates: getShipmentCoords(s) },
  };
}

/** Check if a shipment passes near a disruption */
function isShipmentAffectedByDisruption(
  s: Shipment,
  d: Disruption
): boolean {
  const radius = (d.radius_km || 300) / 111;
  const coords = getShipmentCoords(s);
  for (const [lng, lat] of coords) {
    if (Math.abs(lat - d.lat) < radius && Math.abs(lng - d.lng) < radius)
      return true;
  }
  return false;
}

// Known geographic locations: ports, chokepoints, sea areas — used for naming alt-route waypoints
const KNOWN_LOCATIONS: { name: string; lat: number; lng: number }[] = [
  // Major seaports
  { name: "Shenzhen (Yantian)", lat: 22.54, lng: 114.06 },
  { name: "Shanghai (Yangshan)", lat: 30.63, lng: 122.09 },
  { name: "Ningbo-Zhoushan", lat: 29.87, lng: 121.54 },
  { name: "Guangzhou (Nansha)", lat: 22.63, lng: 113.59 },
  { name: "Busan", lat: 35.08, lng: 129.08 },
  { name: "Kaohsiung", lat: 22.62, lng: 120.29 },
  { name: "Singapore", lat: 1.27, lng: 103.82 },
  { name: "Port Klang", lat: 3.00, lng: 101.39 },
  { name: "Laem Chabang", lat: 13.08, lng: 100.88 },
  { name: "Ho Chi Minh City", lat: 10.51, lng: 107.01 },
  { name: "Chittagong", lat: 22.35, lng: 91.81 },
  { name: "Colombo", lat: 6.95, lng: 79.84 },
  { name: "Nhava Sheva (Mumbai)", lat: 18.95, lng: 72.93 },
  { name: "Jebel Ali (Dubai)", lat: 25.01, lng: 55.06 },
  { name: "Salalah", lat: 16.95, lng: 54.00 },
  { name: "Jeddah", lat: 21.49, lng: 39.19 },
  { name: "Port Said", lat: 31.27, lng: 32.30 },
  { name: "Suez", lat: 29.97, lng: 32.55 },
  { name: "Djibouti", lat: 11.59, lng: 43.15 },
  { name: "Durban", lat: -29.86, lng: 31.02 },
  { name: "Cape Town", lat: -33.92, lng: 18.42 },
  { name: "Mombasa", lat: -4.04, lng: 39.67 },
  { name: "Rotterdam", lat: 51.91, lng: 4.49 },
  { name: "Antwerp", lat: 51.23, lng: 4.39 },
  { name: "Hamburg", lat: 53.53, lng: 9.97 },
  { name: "Piraeus", lat: 37.95, lng: 23.64 },
  { name: "Algeciras", lat: 36.13, lng: -5.44 },
  { name: "Gioia Tauro", lat: 38.43, lng: 15.90 },
  { name: "Le Havre", lat: 49.49, lng: 0.11 },
  { name: "Felixstowe", lat: 51.95, lng: 1.35 },
  { name: "Los Angeles", lat: 33.74, lng: -118.26 },
  { name: "Savannah", lat: 32.08, lng: -81.09 },
  { name: "New York / Newark", lat: 40.67, lng: -74.14 },
  { name: "Houston", lat: 29.73, lng: -95.27 },
  { name: "Seattle / Tacoma", lat: 47.58, lng: -122.35 },
  { name: "Colón (Panama)", lat: 9.35, lng: -79.90 },
  { name: "Balboa (Panama)", lat: 8.95, lng: -79.56 },
  { name: "Santos", lat: -23.95, lng: -46.33 },
  // Chokepoints & sea areas
  { name: "Suez Canal", lat: 30.43, lng: 32.34 },
  { name: "Panama Canal", lat: 9.10, lng: -79.70 },
  { name: "Strait of Malacca", lat: 2.50, lng: 101.20 },
  { name: "Strait of Hormuz", lat: 26.57, lng: 56.25 },
  { name: "Bab el-Mandeb", lat: 12.58, lng: 43.33 },
  { name: "Cape of Good Hope", lat: -34.36, lng: 18.47 },
  { name: "Taiwan Strait", lat: 24.00, lng: 119.50 },
  { name: "South China Sea", lat: 14.00, lng: 114.00 },
  // Open-ocean reference points
  { name: "North Pacific (mid)", lat: 35.00, lng: -170.00 },
  { name: "North Atlantic (mid)", lat: 45.00, lng: -35.00 },
  { name: "Arabian Sea", lat: 16.00, lng: 64.00 },
  { name: "Bay of Bengal", lat: 14.00, lng: 87.00 },
  { name: "Indian Ocean", lat: -10.00, lng: 70.00 },
  { name: "Mediterranean Sea", lat: 36.00, lng: 18.00 },
  { name: "Philippine Sea", lat: 18.00, lng: 130.00 },
  { name: "East China Sea", lat: 28.00, lng: 125.00 },
  { name: "Andaman Sea", lat: 10.00, lng: 96.00 },
  { name: "Red Sea", lat: 20.00, lng: 38.50 },
  { name: "Gulf of Aden", lat: 12.50, lng: 47.00 },
  { name: "Mozambique Channel", lat: -17.00, lng: 41.00 },
  { name: "Gulf of Mexico", lat: 25.00, lng: -90.00 },
  { name: "Caribbean Sea", lat: 15.00, lng: -75.00 },
  { name: "Coral Sea", lat: -15.00, lng: 155.00 },
];

/** Find the nearest named location to a [lng, lat] coordinate */
function nearestLocationName(lng: number, lat: number): string {
  let best = "Open Sea";
  let bestDist = Infinity;
  for (const loc of KNOWN_LOCATIONS) {
    const dLat = lat - loc.lat;
    const dLng = lng - loc.lng;
    const dist = dLat * dLat + dLng * dLng;
    if (dist < bestDist) {
      bestDist = dist;
      best = loc.name;
    }
  }
  // Only use the name if reasonably close (within ~8 degrees ≈ ~900 km)
  if (bestDist > 64) return `${best} waters`;
  return best;
}

interface AltRoute {
  route_nodes: { id: string; name: string; lat: number; lng: number }[];
  total_distance: number;
  total_hours: number;
  cost_per_kg: number;
  avg_risk: number;
  for_shipment_id?: string;
}

/** Generate a detour route that avoids disruption zones, using real location names */
function generateDetourRoute(
  s: Shipment,
  activeDisruptions: Disruption[]
): AltRoute | null {
  const coords = getShipmentCoords(s);
  if (coords.length < 2) return null;

  // Find which disruptions affect this shipment
  const affecting = activeDisruptions.filter((d) =>
    isShipmentAffectedByDisruption(s, d)
  );
  if (affecting.length === 0) return null;

  // For short routes (≤3 waypoints), inject extra midpoints so detour can diverge
  let expandedCoords = coords;
  if (coords.length <= 3) {
    expandedCoords = [coords[0]];
    for (let i = 1; i < coords.length; i++) {
      const [lng0, lat0] = coords[i - 1];
      const [lng1, lat1] = coords[i];
      expandedCoords.push([(lng0 * 2 + lng1) / 3, (lat0 * 2 + lat1) / 3]);
      expandedCoords.push([(lng0 + lng1 * 2) / 3, (lat0 + lat1 * 2) / 3]);
      expandedCoords.push(coords[i]);
    }
  }

  // Create a detour by offsetting mid-waypoints away from the disruption
  const detourCoords: [number, number][] = [expandedCoords[0]];
  for (let i = 1; i < expandedCoords.length - 1; i++) {
    const [lng, lat] = expandedCoords[i];
    let offsetLat = 0;
    let offsetLng = 0;
    for (const d of affecting) {
      const dLat = lat - d.lat;
      const dLng = lng - d.lng;
      const dist = Math.sqrt(dLat * dLat + dLng * dLng);
      const radius = (d.radius_km || 300) / 111;
      if (dist < radius * 2) {
        const strength = Math.max(0.3, 1 - dist / (radius * 2));
        const norm = dist > 0 ? 1 / dist : 1;
        offsetLat += dLat * norm * radius * strength * 0.8;
        offsetLng += dLng * norm * radius * strength * 0.8;
      }
    }
    // Ensure minimum offset so the detour is visually distinct
    if (Math.abs(offsetLat) < 0.5 && Math.abs(offsetLng) < 0.5) {
      const sign = i % 2 === 0 ? 1 : -1;
      offsetLat += sign * 1.5;
      offsetLng += sign * -1.0;
    }
    detourCoords.push([lng + offsetLng, lat + offsetLat]);
  }
  detourCoords.push(expandedCoords[expandedCoords.length - 1]);

  // Compute estimated distance (simple)
  let totalDist = 0;
  for (let i = 1; i < detourCoords.length; i++) {
    const dlat = (detourCoords[i][1] - detourCoords[i - 1][1]) * 111;
    const dlng =
      (detourCoords[i][0] - detourCoords[i - 1][0]) *
      111 *
      Math.cos((detourCoords[i][1] * Math.PI) / 180);
    totalDist += Math.sqrt(dlat * dlat + dlng * dlng);
  }

  const speedKmH = s.transport_mode === "sea" ? 30 : s.transport_mode === "air" ? 800 : 60;
  const hours = totalDist / speedKmH;
  const costMultiplier = 1.15 + Math.random() * 0.2;

  // Deduplicate consecutive identical names
  const nodes: AltRoute["route_nodes"] = [];
  let prevName = "";
  for (let i = 0; i < detourCoords.length; i++) {
    const [cLng, cLat] = detourCoords[i];
    let name: string;
    if (i === 0) name = s.origin_name;
    else if (i === detourCoords.length - 1) name = s.dest_name;
    else name = nearestLocationName(cLng, cLat);
    // Avoid consecutive duplicate names — append "passage" suffix
    if (name === prevName) name = `Near ${name}`;
    prevName = name;
    nodes.push({ id: `detour-${s.id}-${i}`, name, lat: cLat, lng: cLng });
  }

  return {
    route_nodes: nodes,
    total_distance: Math.round(totalDist),
    total_hours: Math.round(hours),
    cost_per_kg: Math.round(costMultiplier * 100) / 100,
    avg_risk: Math.max(0.05, normalizeRisk(s.risk_score) * 0.3 + Math.random() * 0.1),
    for_shipment_id: s.id,
  };
}

export default function MapboxView() {
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasOverlayRef = useRef<HTMLCanvasElement>(null);
  const facilityMarkersRef = useRef<mapboxgl.Marker[]>([]);
  const shipMarkersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const sourcesAddedRef = useRef(false);
  const facilitiesAddedRef = useRef(false);

  const [routePanel, setRoutePanel] = useState<Shipment | null>(null);
  const [inventoryPanel, setInventoryPanel] = useState<{
    facility: Facility;
    items: InventoryItem[];
  } | null>(null);
  const [altRoutes, setAltRoutes] = useState<AltRoute[]>([]);
  const [loadingAlts, setLoadingAlts] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [clickedAltRoute, setClickedAltRoute] = useState<AltRoute | null>(null);
  const [autoAltRoutes, setAutoAltRoutes] = useState<AltRoute[]>([]);
  const autoAltRoutesRef = useRef<AltRoute[]>([]);

  // Weather & news data for map markers
  const [weatherData, setWeatherData] = useState<Record<string, any>>({});
  const [newsData, setNewsData] = useState<{ supply_chain: any[]; maritime: any[] }>({ supply_chain: [], maritime: [] });
  const [geoData, setGeoData] = useState<any[]>([]);

  const {
    focusPoint,
    facilities: allFacilities,
    shipments: allShipments,
    disruptions,
    setViewMode,
    selectedShipment,
    setSelectedShipment,
    setSelectedDisruption,
    blockedShipmentIds,
    acceptedShipmentIds,
    blockRoute,
    acceptRoute,
    clearRouteDecision,
    mapStyle,
    toggleMapStyle,
    agentResponses,
    moderatorVerdict,
    selectedOrg,
  } = useSupplyChainStore();

  // Filter data to the selected organization
  const facilities = selectedOrg
    ? allFacilities.filter((f) => f.org_id === selectedOrg.id)
    : allFacilities;
  const shipments = selectedOrg
    ? allShipments.filter((s) => s.org_id === selectedOrg.id)
    : allShipments;

  const isDark = mapStyle === "dark";

  // ── Canvas overlay: draw route lines externally on top of Mapbox ──
  const drawCanvasRoutes = useCallback(() => {
    const map = mapRef.current;
    const canvas = canvasOverlayRef.current;
    if (!map || !canvas) return;

    const rect = canvas.parentElement?.getBoundingClientRect();
    if (!rect) return;

    // Match canvas size to container (retina-aware)
    const dpr = window.devicePixelRatio || 1;
    const w = rect.width;
    const h = rect.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const risky = riskyShipmentIds.current;
    const allAlts = [...autoAltRoutesRef.current, ...altRoutes];

    // Helper: project [lng,lat] → screen pixel {x,y} (or null if behind globe)
    const proj = (lngLat: [number, number]): { x: number; y: number } | null => {
      try {
        const p = map.project(lngLat as [number, number]);
        // Filter out points behind the globe (off-screen or NaN)
        if (!isFinite(p.x) || !isFinite(p.y)) return null;
        if (p.x < -200 || p.x > w + 200 || p.y < -200 || p.y > h + 200) return null;
        return p;
      } catch {
        return null;
      }
    };

    // Draw a polyline from coords array
    const drawLine = (
      coords: [number, number][],
      color: string,
      lineWidth: number,
      dash?: number[],
      glowColor?: string,
      glowWidth?: number,
    ) => {
      const points = coords.map(proj).filter(Boolean) as { x: number; y: number }[];
      if (points.length < 2) return;

      // Glow
      if (glowColor && glowWidth) {
        ctx.save();
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = glowWidth;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.globalAlpha = 0.35;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Main line
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = dash ? "butt" : "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = 1;
      if (dash) ctx.setLineDash(dash);
      else ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    };

    // Only draw route for the selected (clicked) shipment
    if (routePanel) {
      const s = routePanel;
      const coords = getShipmentCoords(s);

      if (blockedShipmentIds.has(s.id)) {
        // Blocked route (dim red)
        ctx.save();
        ctx.globalAlpha = 0.25;
        drawLine(coords, "#ef4444", 2, [4, 8]);
        ctx.restore();
      } else if (risky.has(s.id)) {
        // Risky route (red)
        drawLine(coords, "#ef4444", 3.5, [6, 5], "#ef4444", 14);
      } else {
        // Normal route
        const color = TRANSPORT_COLORS[s.transport_mode] ?? "#00f0ff";
        drawLine(coords, color, 3, [8, 6], color, 10);
      }

      // Alt routes for this shipment (green)
      for (const alt of allAlts) {
        if (alt.for_shipment_id !== s.id) continue;
        const altCoords: [number, number][] = alt.route_nodes.map((n) => [n.lng, n.lat]);
        drawLine(altCoords, "#22c55e", 3, [10, 8], "#22c55e", 10);
      }
    }
  }, [shipments, blockedShipmentIds, altRoutes, routePanel]);

  // Sync canvas drawing with map movement
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const draw = () => drawCanvasRoutes();
    map.on("move", draw);
    map.on("resize", draw);
    // Initial draw
    draw();
    return () => {
      map.off("move", draw);
      map.off("resize", draw);
    };
  }, [drawCanvasRoutes]);

  // Redraw canvas whenever data changes
  useEffect(() => {
    drawCanvasRoutes();
  }, [drawCanvasRoutes, autoAltRoutes, altRoutes, shipments, blockedShipmentIds, routePanel]);

  // Compute risky shipment IDs from agent data + disruption proximity
  const riskyShipmentIds = useRef(new Set<string>());
  riskyShipmentIds.current = new Set<string>();
  const activeDisruptions = disruptions.filter((d) => d.is_active);
  for (const agent of agentResponses) {
    if (agent.risk_score >= 60 && agent.affected_shipments?.length) {
      agent.affected_shipments.forEach((id) =>
        riskyShipmentIds.current.add(id)
      );
    }
  }
  for (const s of shipments) {
    if (s.status === "delivered") continue;
    for (const d of activeDisruptions) {
      if (isShipmentAffectedByDisruption(s, d)) {
        riskyShipmentIds.current.add(s.id);
        break;
      }
    }
    if (s.risk_score >= 0.7) riskyShipmentIds.current.add(s.id);
    // Also flag shipments with risk_score > 40 (backend returns 0-100 scale)
    if (s.risk_score >= 40) riskyShipmentIds.current.add(s.id);
  }
  // Serialized key so callbacks/effects can react to risky-set changes
  const riskyKey = Array.from(riskyShipmentIds.current).sort().join(",");

  // Auto-generate alternative detour routes for all risky in-transit shipments
  useEffect(() => {
    const risky = riskyShipmentIds.current;
    const riskyShips = shipments.filter(
      (s) => s.status !== "delivered" && risky.has(s.id)
    );
    const generated: AltRoute[] = [];
    for (const s of riskyShips) {
      const alt = generateDetourRoute(s, activeDisruptions);
      if (alt) generated.push(alt);
    }
    setAutoAltRoutes(generated);
    autoAltRoutesRef.current = generated;
  }, [shipments, disruptions, agentResponses]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchInventory = useCallback(async (facilityId: string) => {
    try {
      return (await api.getInventory(facilityId)) as InventoryItem[];
    } catch {
      return [];
    }
  }, []);

  const fetchAltRoutes = useCallback(async (s: Shipment) => {
    setLoadingAlts(true);
    setAltRoutes([]);
    try {
      const routes = await api.getAlternativeRoutes(
        s.origin_facility_id,
        s.destination_facility_id,
        3
      );
      setAltRoutes(routes || []);
    } catch {
      setAltRoutes([]);
    }
    setLoadingAlts(false);
  }, []);

  const clearShipMarkers = useCallback(() => {
    shipMarkersRef.current.forEach((m) => m.remove());
    shipMarkersRef.current.clear();
  }, []);

  const clearFacilityMarkers = useCallback(() => {
    facilityMarkersRef.current.forEach((m) => m.remove());
    facilityMarkersRef.current = [];
    facilitiesAddedRef.current = false;
  }, []);

  const createFacilityEl = useCallback((f: Facility): HTMLDivElement => {
    const el = document.createElement("div");
    const color = resolveOrgColor(f.org_id);
    const emojiMap: Record<string, string> = {
      factory: "\u{1F3ED}",
      warehouse: "\u{1F4E6}",
      distribution_center: "\u{1F4E6}",
      port: "\u2693",
      cold_storage: "\u2744\uFE0F",
    };
    const emoji = emojiMap[f.facility_type] ?? "";
    // Location pin SVG marker
    el.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;filter:drop-shadow(0 2px 6px ${color}88);transition:transform .2s" onmouseenter="this.style.transform='scale(1.15) translateY(-2px)'" onmouseleave="this.style.transform='scale(1)'">
      <svg width="32" height="40" viewBox="0 0 32 40">
        <path d="M16 0C7.16 0 0 7.16 0 16c0 12 16 24 16 24s16-12 16-24C32 7.16 24.84 0 16 0z" fill="${color}"/>
        <circle cx="16" cy="15" r="8" fill="${color}" stroke="white" stroke-width="2"/>
        <text x="16" y="19" text-anchor="middle" font-size="11" fill="white">${emoji}</text>
      </svg>
      <div style="font-size:9px;color:#cbd5e1;white-space:nowrap;margin-top:-2px;text-shadow:0 1px 3px rgba(0,0,0,.8)">${f.name.length > 18 ? f.name.slice(0, 16) + '…' : f.name}</div>
    </div>`;
    el.style.cursor = "pointer";
    return el;
  }, []);

  const createShipEl = useCallback(
    (s: Shipment): HTMLDivElement => {
      const el = document.createElement("div");
      const isBlk = blockedShipmentIds.has(s.id);
      const isAcc = acceptedShipmentIds.has(s.id);
      const isSel = selectedShipment?.id === s.id;
      const isRisky = riskyShipmentIds.current.has(s.id);
      const sz = isSel ? 38 : 28;
      const color = TRANSPORT_COLORS[s.transport_mode] ?? "#00f0ff";
      const emojiMap: Record<string, string> = {
        sea: "\u{1F6A2}",
        air: "\u2708\uFE0F",
        rail: "\u{1F683}",
        truck: "\u{1F69B}",
      };
      const emoji = emojiMap[s.transport_mode] ?? "\u{1F4E6}";
      let bc = color;
      if (isBlk) bc = "#ef4444";
      else if (isRisky && !isAcc) bc = "#f59e0b";
      else if (isAcc) bc = "#22c55e";
      const inner = document.createElement("div");
      Object.assign(inner.style, {
        width: sz + "px",
        height: sz + "px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: isDark ? "#0a0e27ee" : "#ffffffee",
        border: "2px solid " + bc,
        borderRadius: "50%",
        cursor: "pointer",
        fontSize: (isSel ? 20 : 16) + "px",
        boxShadow:
          "0 0 " + (isSel ? 16 : isRisky ? 14 : 8) + "px " + bc + "66",
        transition: "all .2s",
        opacity: isBlk ? "0.4" : "1",
      });
      inner.textContent = emoji;
      if (isRisky && !isBlk && !isAcc) {
        inner.style.animation = "pulse-risk 1.5s ease-in-out infinite";
      }
      el.appendChild(inner);
      el.style.cursor = "pointer";
      return el;
    },
    [blockedShipmentIds, acceptedShipmentIds, selectedShipment, isDark, riskyKey]
  );

  const updateMapData = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const risky = riskyShipmentIds.current;

    // ── Update GeoJSON sources (disruptions, weather, news) ──
    // Route lines are drawn on the canvas overlay, not Mapbox layers

    // Normal routes (non-risky, non-blocked)
    const normalFeatures = shipments
      .filter(
        (s) =>
          s.status !== "delivered" &&
          !risky.has(s.id) &&
          !blockedShipmentIds.has(s.id)
      )
      .map((s) => shipmentToRouteGeoJSON(s));
    if (map.getSource("routes")) {
      (map.getSource("routes") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: normalFeatures,
      });
    }

    // Risky routes (red)
    const riskyFeatures = shipments
      .filter(
        (s) =>
          s.status !== "delivered" &&
          risky.has(s.id) &&
          !blockedShipmentIds.has(s.id)
      )
      .map((s) => shipmentToRouteGeoJSON(s, "#ef4444"));
    
    if (map.getSource("risky-routes")) {
      (map.getSource("risky-routes") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: riskyFeatures,
      });
    }

    // Blocked routes
    const blockedFeatures = shipments
      .filter((s) => blockedShipmentIds.has(s.id))
      .map((s) => shipmentToRouteGeoJSON(s));
    if (map.getSource("blocked-routes")) {
      (map.getSource("blocked-routes") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: blockedFeatures,
      });
    }

    // Alt routes (green) — combine auto-generated + manually fetched
    const allAlts = [...autoAltRoutes, ...altRoutes];
    const altFeatures: GeoJSON.Feature[] = allAlts.map((alt, idx) => ({
      type: "Feature" as const,
      properties: {
        id: alt.for_shipment_id ? `alt-${alt.for_shipment_id}-${idx}` : `alt-${idx}`,
        color: "#22c55e",
        risk: alt.avg_risk,
        shipment_id: alt.for_shipment_id || "",
        alt_index: idx,
      },
      geometry: {
        type: "LineString" as const,
        coordinates: alt.route_nodes.map(
          (n) => [n.lng, n.lat] as [number, number]
        ),
      },
    }));
    if (map.getSource("alt-routes")) {
      (map.getSource("alt-routes") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: altFeatures,
      });
    }

    // Disruptions
    const disruptionFeatures: GeoJSON.Feature[] = activeDisruptions.map(
      (d: Disruption) => ({
        type: "Feature" as const,
        properties: {
          id: d.id,
          title: d.title,
          severity: d.severity,
          radius_km: d.radius_km || 300,
        },
        geometry: { type: "Point" as const, coordinates: [d.lng, d.lat] },
      })
    );
    if (map.getSource("disruptions")) {
      (map.getSource("disruptions") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: disruptionFeatures,
      });
    }

    // ── Weather dots (blue) — only show negative/risky conditions ──
    const weatherFeatures: GeoJSON.Feature[] = Object.values(weatherData)
      .filter((w: any) => !w.error && w.lat != null && w.lng != null && (w.risk_level === 'high' || w.risk_level === 'critical' || w.risk_level === 'moderate' || (w.wind_speed_kmh && w.wind_speed_kmh > 30) || (w.precipitation_mm && w.precipitation_mm > 5) || (w.alerts && w.alerts.length > 0)))
      .map((w: any) => ({
        type: "Feature" as const,
        properties: {
          location: w.location,
          weather_description: w.weather_description,
          wind_speed_kmh: w.wind_speed_kmh,
          wind_gusts_kmh: w.wind_gusts_kmh,
          precipitation_mm: w.precipitation_mm,
          risk_level: w.risk_level,
          risk_score: w.risk_score || 0,
          alerts: JSON.stringify(w.alerts || []),
        },
        geometry: { type: "Point" as const, coordinates: [w.lng, w.lat] },
      }));
    if (map.getSource("weather-points")) {
      (map.getSource("weather-points") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: weatherFeatures,
      });
    }

    // ── News/geo dots (red) — use geo data which has coordinates ──
    const GEO_COORDS: Record<string, [number, number]> = {
      "South China Sea": [115, 15],
      "Taiwan Strait": [119.5, 24],
      "Red Sea / Bab el-Mandeb": [43.33, 12.58],
      "Red Sea / Suez": [43.33, 12.58],
      "Red Sea": [43, 13],
      "Horn of Africa": [45, 10],
      "Eastern Mediterranean": [33, 34],
      "Persian Gulf": [52, 27],
      "Strait of Hormuz / Persian Gulf": [56.25, 26.56],
      "Strait of Hormuz": [56.25, 26.56],
      "Black Sea / Ukraine": [35, 44],
      "Black Sea": [34, 44],
      "US-China Trade": [-120, 35],
      "Southeast Asia": [105, 5],
      "Baltic Sea": [20, 57],
      "West Africa": [-5, 5],
      "Arctic Shipping": [-30, 72],
    };
    const newsFeatures: GeoJSON.Feature[] = geoData
      .filter((g: any) => {
        // Try exact match, or partial match
        const c = GEO_COORDS[g.region] || Object.entries(GEO_COORDS).find(([k]) => g.region?.includes(k) || k.includes(g.region))?.[1];
        return c != null;
      })
      .map((g: any) => {
        const c = GEO_COORDS[g.region] || Object.entries(GEO_COORDS).find(([k]) => g.region?.includes(k) || k.includes(g.region))![1];
        return {
          type: "Feature" as const,
          properties: {
            region: g.region,
            risk_score: g.risk_score,
            recent_articles: g.recent_articles,
            headlines: JSON.stringify(g.headlines || []),
          },
          geometry: { type: "Point" as const, coordinates: c },
        };
      });
    if (map.getSource("news-points")) {
      (map.getSource("news-points") as mapboxgl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: newsFeatures,
      });
    }

    // ── Facility markers — create once, never recreate ──
    if (!facilitiesAddedRef.current && facilities.length > 0) {
      facilitiesAddedRef.current = true;
      facilities.forEach((f: Facility) => {
        const el = createFacilityEl(f);
        const marker = new mapboxgl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([f.lng, f.lat])
          .addTo(map);
        el.addEventListener("click", async (e) => {
          e.stopPropagation();
          const items = await fetchInventory(f.id);
          setInventoryPanel({ facility: f, items: items || [] });
          setRoutePanel(null);
        });
        facilityMarkersRef.current.push(marker);
      });
    }

    // ── Ship markers — update positions in-place, only create new ones ──
    const activeShipments = shipments.filter(
      (s: Shipment) => s.status !== "delivered"
    );
    const activeIds = new Set(activeShipments.map((s) => s.id));

    // Remove markers for delivered/gone shipments
    shipMarkersRef.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove();
        shipMarkersRef.current.delete(id);
      }
    });

    // Update existing or create new ship markers
    activeShipments.forEach((s: Shipment) => {
      const lat = s.current_lat ?? s.origin_lat;
      const lng = s.current_lng ?? s.origin_lng;
      const existing = shipMarkersRef.current.get(s.id);

      if (existing) {
        // Re-create DOM element to reflect updated risky/blocked/selected state
        existing.remove();
        shipMarkersRef.current.delete(s.id);
      }
      // Create (or re-create) marker
      const el = createShipEl(s);
      const marker = new mapboxgl.Marker({ element: el, anchor: "center" })
        .setLngLat([lng, lat])
        .addTo(map);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelectedShipment(s);
        setRoutePanel(s);
        setInventoryPanel(null);
        setShowComparison(true);
        fetchAltRoutes(s);
      });
      shipMarkersRef.current.set(s.id, marker);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shipments,
    facilities,
    disruptions,
    blockedShipmentIds,
    acceptedShipmentIds,
    selectedShipment,
    altRoutes,
    autoAltRoutes,
    isDark,
    createFacilityEl,
    createShipEl,
    setSelectedShipment,
    fetchInventory,
    fetchAltRoutes,
    weatherData,
    geoData,
  ]);

  const addSourcesAndLayers = useCallback(
    (map: mapboxgl.Map) => {
      // Guard: if sources AND layers already exist, skip
      if (map.getSource("routes") && map.getLayer("disruption-circles")) {
        sourcesAddedRef.current = true;
        return;
      }

      // Remove existing sources if layers are missing (stale state)
      const srcNames = ["routes", "risky-routes", "blocked-routes", "alt-routes", "disruptions", "weather-points", "news-points"];
      const layerNames = [
        "disruption-circles", "disruption-dots",
        "weather-dots-glow", "weather-area", "weather-dots",
        "news-dots-glow", "news-area", "news-dots",
        "3d-buildings",
      ];
      for (const id of layerNames) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      for (const id of srcNames) {
        if (map.getSource(id)) map.removeSource(id);
      }

      map.addSource("routes", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("risky-routes", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("blocked-routes", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("alt-routes", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("disruptions", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("weather-points", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("news-points", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // ── BOTTOM LAYER: Area overlays (rendered first, below routes) ──

      // Disruption area circles (large translucent zones)
      map.addLayer({
        id: "disruption-circles",
        type: "circle",
        source: "disruptions",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1, 20,
            4, 45,
            8, 90,
          ],
          "circle-color": "#ef4444",
          "circle-opacity": 0.08,
          "circle-stroke-color": "#ef4444",
          "circle-stroke-width": 1.5,
          "circle-stroke-opacity": 0.4,
        },
      });

      // Weather area glow + fill (below routes)
      map.addLayer({
        id: "weather-dots-glow",
        type: "circle",
        source: "weather-points",
        paint: {
          "circle-radius": [
            "interpolate", ["linear"], ["zoom"],
            1, 30, 3, 50, 5, 70, 8, 100,
          ],
          "circle-color": "#3b82f6",
          "circle-opacity": 0.10,
          "circle-blur": 0.6,
        },
      });
      map.addLayer({
        id: "weather-area",
        type: "circle",
        source: "weather-points",
        paint: {
          "circle-radius": [
            "interpolate", ["linear"], ["zoom"],
            1, 18, 3, 35, 5, 55, 8, 80,
          ],
          "circle-color": [
            "case",
            ["==", ["get", "risk_level"], "critical"], "#1d4ed8",
            ["==", ["get", "risk_level"], "high"], "#2563eb",
            "#3b82f6",
          ],
          "circle-opacity": 0.18,
          "circle-stroke-color": "#60a5fa",
          "circle-stroke-width": 1.5,
          "circle-stroke-opacity": 0.4,
        },
      });

      // News/Geo area glow + fill (below routes)
      map.addLayer({
        id: "news-dots-glow",
        type: "circle",
        source: "news-points",
        paint: {
          "circle-radius": [
            "interpolate", ["linear"], ["zoom"],
            1, 30, 3, 50, 5, 70, 8, 100,
          ],
          "circle-color": "#ef4444",
          "circle-opacity": 0.10,
          "circle-blur": 0.6,
        },
      });
      map.addLayer({
        id: "news-area",
        type: "circle",
        source: "news-points",
        paint: {
          "circle-radius": [
            "interpolate", ["linear"], ["zoom"],
            1, 18, 3, 35, 5, 55, 8, 80,
          ],
          "circle-color": "#ef4444",
          "circle-opacity": 0.15,
          "circle-stroke-color": "#f87171",
          "circle-stroke-width": 1.5,
          "circle-stroke-opacity": 0.4,
        },
      });

      // ── MIDDLE LAYER: Route lines are now drawn on canvas overlay ──
      // (Mapbox GL line layers removed — they don't render on globe projection)

      // ── TOP LAYER: Small point dots (rendered above route lines) ──

      // Disruption dots
      map.addLayer({
        id: "disruption-dots",
        type: "circle",
        source: "disruptions",
        paint: {
          "circle-radius": 7,
          "circle-color": "#ef4444",
          "circle-opacity": 0.85,
          "circle-stroke-color": "#fca5a5",
          "circle-stroke-width": 2.5,
        },
      });

      // Weather dots (small indicator)
      map.addLayer({
        id: "weather-dots",
        type: "circle",
        source: "weather-points",
        paint: {
          "circle-radius": [
            "interpolate", ["linear"], ["zoom"],
            1, 8, 4, 12, 8, 16,
          ],
          "circle-color": [
            "case",
            ["==", ["get", "risk_level"], "critical"], "#1d4ed8",
            ["==", ["get", "risk_level"], "high"], "#2563eb",
            "#3b82f6",
          ],
          "circle-opacity": 0.85,
          "circle-stroke-color": "#93c5fd",
          "circle-stroke-width": 2.5,
        },
      });

      // News dots (small indicator)
      map.addLayer({
        id: "news-dots",
        type: "circle",
        source: "news-points",
        paint: {
          "circle-radius": [
            "interpolate", ["linear"], ["zoom"],
            1, 8, 4, 12, 8, 16,
          ],
          "circle-color": "#ef4444",
          "circle-opacity": 0.85,
          "circle-stroke-color": "#fca5a5",
          "circle-stroke-width": 2.5,
        },
      });

      // 3D buildings
      const layers = map.getStyle().layers;
      let labelLayerId: string | undefined;
      if (layers) {
        for (const layer of layers) {
          if (
            layer.type === "symbol" &&
            (layer.layout as any)?.["text-field"]
          ) {
            labelLayerId = layer.id;
            break;
          }
        }
      }
      map.addLayer(
        {
          id: "3d-buildings",
          source: "composite",
          "source-layer": "building",
          filter: ["==", "extrude", "true"],
          type: "fill-extrusion",
          minzoom: 12,
          paint: {
            "fill-extrusion-color": isDark ? "#1a1f3d" : "#d4d8e8",
            "fill-extrusion-height": [
              "interpolate",
              ["linear"],
              ["zoom"],
              12,
              0,
              12.5,
              ["get", "height"],
            ],
            "fill-extrusion-base": [
              "interpolate",
              ["linear"],
              ["zoom"],
              12,
              0,
              12.5,
              ["get", "min_height"],
            ],
            "fill-extrusion-opacity": 0.7,
          },
        } as any,
        labelLayerId
      );

      sourcesAddedRef.current = true;
    },
    [isDark]
  );

  // Init map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;

    const styleUrl = isDark
      ? "mapbox://styles/mapbox/dark-v11"
      : "mapbox://styles/mapbox/light-v11";
    const hasFocus = focusPoint?.lng != null && focusPoint?.lat != null;
    const center: [number, number] = hasFocus
      ? [focusPoint.lng, focusPoint.lat]
      : [30, 10];
    const zoom = hasFocus ? 3.5 : 0.1;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: styleUrl,
      center,
      zoom,
      pitch: hasFocus ? 40 : 0,
      bearing: 0,
      projection: "globe" as any,
      antialias: true,
    });

    map.addControl(
      new mapboxgl.NavigationControl({ visualizePitch: true }),
      "bottom-right"
    );

    map.on("style.load", () => {
      (map as any).setFog({
        color: isDark ? "rgb(10, 14, 39)" : "rgb(220, 230, 240)",
        "high-color": isDark ? "rgb(20, 24, 60)" : "rgb(180, 200, 230)",
        "horizon-blend": 0.08,
        "space-color": isDark ? "rgb(10, 14, 39)" : "rgb(200, 210, 230)",
        "star-intensity": isDark ? 0.6 : 0,
      });
      addSourcesAndLayers(map);
      updateMapData();
    });

    // Route line clicks are handled via ship markers (lines are drawn on canvas overlay)
    // Click weather dot
    map.on("click", "weather-dots", handleWeatherClick);
    map.on("click", "weather-area", handleWeatherClick);
    function handleWeatherClick(e: mapboxgl.MapMouseEvent & { features?: mapboxgl.MapboxGeoJSONFeature[] }) {
      if (e.features?.[0]) {
        const p = e.features[0].properties;
        const coords = (e.features[0].geometry as any).coordinates;
        const alertsHtml = p?.alerts
          ? JSON.parse(p.alerts).map((a: string) => `<div style="color:#f87171;font-size:10px;margin-top:3px">\u26A0\uFE0F ${a}</div>`).join('')
          : '';
        new mapboxgl.Popup({
          closeButton: true,
          className: "dark-map-popup",
          maxWidth: "280px",
        })
          .setLngLat(coords)
          .setHTML(
            `<div style="color:#fff;background:#1e293b;padding:12px 16px;border-radius:10px;font-family:Inter,sans-serif;border:1px solid rgba(59,130,246,.3)">
              <div style="font-weight:600;color:#60a5fa;font-size:13px">\u{1F30A} ${p?.location || 'Weather'}</div>
              <div style="color:#94a3b8;font-size:11px;margin-top:4px">${p?.weather_description || ''}</div>
              <div style="color:#94a3b8;font-size:11px;margin-top:2px">Wind: ${p?.wind_speed_kmh || 0} km/h${(p?.wind_gusts_kmh || 0) > 50 ? ' (gusts ' + (p?.wind_gusts_kmh ?? '') + ')' : ''}</div>
              <div style="font-size:11px;margin-top:3px;color:${p?.risk_level === 'critical' ? '#ef4444' : p?.risk_level === 'high' ? '#f97316' : '#22c55e'}">Risk: ${(p?.risk_level || 'low').toUpperCase()}</div>
              ${alertsHtml}
            </div>`
          )
          .addTo(map);
      }
    }
    // Click news dot
    map.on("click", "news-dots", handleNewsClick);
    map.on("click", "news-area", handleNewsClick);
    function handleNewsClick(e: mapboxgl.MapMouseEvent & { features?: mapboxgl.MapboxGeoJSONFeature[] }) {
      if (e.features?.[0]) {
        const p = e.features[0].properties;
        const coords = (e.features[0].geometry as any).coordinates;
        const headlinesArr = p?.headlines ? JSON.parse(p.headlines) : [];
        const headlinesHtml = headlinesArr.slice(0, 3).map((h: string) => `<div style="color:#94a3b8;font-size:10px;margin-top:3px">\u2022 ${h}</div>`).join('');
        new mapboxgl.Popup({
          closeButton: true,
          className: "dark-map-popup",
          maxWidth: "280px",
        })
          .setLngLat(coords)
          .setHTML(
            `<div style="color:#fff;background:#1e293b;padding:12px 16px;border-radius:10px;font-family:Inter,sans-serif;border:1px solid rgba(239,68,68,.3)">
              <div style="font-weight:600;color:#ef4444;font-size:13px">\u{1F4F0} ${p?.region || 'News Alert'}</div>
              <div style="color:#f87171;font-size:11px;margin-top:4px">Risk: ${Math.round((p?.risk_score || 0) * 100)}% \u2022 ${p?.recent_articles || 0} articles</div>
              ${headlinesHtml}
            </div>`
          )
          .addTo(map);
      }
    }
    // Click disruption
    map.on("click", "disruption-dots", (e) => {
      if (e.features?.[0]) {
        const did = e.features[0].properties?.id;
        const found = useSupplyChainStore
          .getState()
          .disruptions.find((d) => d.id === did);
        if (found) {
          setSelectedDisruption(found);
          new mapboxgl.Popup({
            closeButton: true,
            className: "dark-map-popup",
            maxWidth: "280px",
          })
            .setLngLat([found.lng, found.lat])
            .setHTML(
              '<div style="color:#fff;background:#1e293b;padding:12px 16px;border-radius:10px;font-family:Inter,sans-serif;border:1px solid rgba(239,68,68,.3)"><div style="font-weight:600;color:#ef4444;font-size:13px">\u26A0\uFE0F ' +
                found.title +
                '</div><div style="color:#94a3b8;font-size:11px;margin-top:4px">' +
                found.description +
                '</div><div style="color:#f87171;font-size:11px;margin-top:4px">Severity: ' +
                Math.round(found.severity * 100) +
                "%</div></div>"
            )
            .addTo(map);
        }
      }
    });

    // Cursors
    const ptrIn = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const ptrOut = () => {
      map.getCanvas().style.cursor = "";
    };
    for (const layer of [
      "route-lines",
      "risky-route-lines",
      "disruption-dots",
      "alt-route-lines",
      "weather-dots",
      "weather-area",
      "news-dots",
      "news-area",
    ]) {
      map.on("mouseenter", layer, ptrIn);
      map.on("mouseleave", layer, ptrOut);
    }

    mapRef.current = map;
    return () => {
      clearShipMarkers();
      clearFacilityMarkers();
      map.remove();
      mapRef.current = null;
      sourcesAddedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Style switch (day/night)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const newStyle = isDark
      ? "mapbox://styles/mapbox/dark-v11"
      : "mapbox://styles/mapbox/light-v11";
    // Style change removes all sources/layers/markers – reset flags
    clearShipMarkers();
    clearFacilityMarkers();
    sourcesAddedRef.current = false;
    map.setStyle(newStyle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapStyle]);

  useEffect(() => {
    if (sourcesAddedRef.current) updateMapData();
  }, [updateMapData]);

  // When selectedOrg changes, clear all markers so they get recreated for the new org
  useEffect(() => {
    clearShipMarkers();
    clearFacilityMarkers();
    if (sourcesAddedRef.current) updateMapData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOrg]);

  // Fetch weather & news data for map markers
  useEffect(() => {
    const fetchLiveData = async () => {
      try {
        const [w, g] = await Promise.all([
          api.getLiveWeather(),
          api.getLiveGeopolitical(),
        ]);
        if (w) setWeatherData(w);
        if (g) setGeoData(g);
      } catch { /* silent */ }
    };
    fetchLiveData();
    const interval = setInterval(fetchLiveData, 60_000);
    // Listen for WS pushes
    const unsubW = wsClient.on('live_weather_update', (msg: any) => {
      if (msg.data) setWeatherData(msg.data);
    });
    const unsubN = wsClient.on('live_news_update', (msg: any) => {
      if (msg.data?.geopolitical) setGeoData(msg.data.geopolitical);
    });
    return () => {
      clearInterval(interval);
      unsubW();
      unsubN();
    };
  }, []);

  useEffect(() => {
    if (mapRef.current && focusPoint) {
      mapRef.current.flyTo({
        center: [focusPoint.lng, focusPoint.lat],
        zoom: 3.5,
        pitch: 40,
        bearing: 0,
        duration: 1800,
        essential: true,
      });
    }
  }, [focusPoint]);

  useEffect(() => {
    if (!selectedShipment) {
      setRoutePanel(null);
      setAltRoutes([]);
      setShowComparison(false);
      setClickedAltRoute(null);
    }
  }, [selectedShipment]);

  const panelShipment = routePanel;
  const isBlocked = panelShipment
    ? blockedShipmentIds.has(panelShipment.id)
    : false;
  const isAccepted = panelShipment
    ? acceptedShipmentIds.has(panelShipment.id)
    : false;
  const isRiskySelected = panelShipment
    ? riskyShipmentIds.current.has(panelShipment.id)
    : false;

  // Agent data relevant to selected shipment
  const relevantAgents = panelShipment
    ? agentResponses.filter(
        (a: AgentResponse) =>
          (a.affected_shipments?.length &&
            a.affected_shipments.includes(panelShipment.id)) ||
          (!a.affected_shipments?.length && a.risk_score >= 50)
      )
    : [];

  const riskyCount = riskyShipmentIds.current.size;
  const blockedCount = blockedShipmentIds.size;

  const modeEmoji: Record<string, string> = {
    sea: "\u{1F6A2} ",
    air: "\u2708\uFE0F ",
    rail: "\u{1F683} ",
    truck: "\u{1F69B} ",
  };

  return (
    <>
      <style>{`
        .dark-map-popup .mapboxgl-popup-content { background:transparent!important;padding:0!important;box-shadow:none!important;border:none!important; }
        .dark-map-popup .mapboxgl-popup-tip { border-top-color:transparent!important; }
        .dark-map-popup .mapboxgl-popup-close-button { color:#94a3b8;font-size:18px;right:6px;top:6px; }
        .mapboxgl-ctrl-group { background:${
          isDark ? "rgba(10,14,39,.85)" : "rgba(255,255,255,.9)"
        }!important;border:1px solid ${
          isDark ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.1)"
        }!important;border-radius:10px!important;overflow:hidden; }
        .mapboxgl-ctrl-group button { border-color:${
          isDark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.08)"
        }!important; }
        .mapboxgl-ctrl-group button span { filter:${
          isDark ? "invert(1)" : "none"
        }; }
        @keyframes pulse-risk { 0%,100%{box-shadow:0 0 8px #f59e0b66} 50%{box-shadow:0 0 20px #ef444488} }
      `}</style>

      <div className="relative w-full h-full">
        <div ref={containerRef} className="w-full h-full" />
        {/* Canvas overlay for route lines — drawn externally, not via Mapbox layers */}
        <canvas
          ref={canvasOverlayRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ zIndex: 5 }}
        />

        {/* Top-left controls */}
        <div className="absolute top-20 left-6 z-[1000] flex flex-col gap-2">
          <button
            onClick={() => setViewMode("globe")}
            className="glass-panel px-4 py-2.5 flex items-center gap-2 text-xs text-slate-300 hover:text-white hover:border-cyan-500/30 transition-all cursor-pointer"
          >
            <span>{"\u{1F30D}"}</span>
            <span>Back to Globe</span>
          </button>
          <button
            onClick={toggleMapStyle}
            className="glass-panel px-4 py-2.5 flex items-center gap-2 text-xs text-slate-300 hover:border-cyan-500/30 transition-all cursor-pointer"
          >
            <span>{isDark ? "\u{1F319}" : "\u2600\uFE0F"}</span>
            <span>{isDark ? "Night Mode" : "Day Mode"}</span>
          </button>
        </div>



        {/* Legend */}
        <div className="absolute left-6 bottom-[calc(50%+10px)] z-[999] glass-panel p-3 text-xs text-slate-400 space-y-1.5">
          <div className="text-slate-200 font-semibold mb-1">Map Legend</div>
          {Object.entries(TRANSPORT_COLORS).map(([mode, color]) => (
            <div key={mode} className="flex items-center gap-2">
              <div
                className="w-6 h-0.5 rounded"
                style={{
                  backgroundImage: `repeating-linear-gradient(90deg,${color} 0px,${color} 4px,transparent 4px,transparent 7px)`,
                }}
              />
              <span className="capitalize">{mode} route</span>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-0.5 rounded"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(90deg,#ef4444 0px,#ef4444 3px,transparent 3px,transparent 6px)",
              }}
            />
            <span className="text-red-400">Risky route</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-0.5 rounded"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(90deg,#22c55e 0px,#22c55e 5px,transparent 5px,transparent 9px)",
              }}
            />
            <span className="text-emerald-400">AI suggested route</span>
          </div>
          <div className="flex items-center gap-2 pt-1 border-t border-white/10 mt-1">
            <span className="text-sm">{"\u{1F4E6}"}</span>
            <span>Inventory / Warehouse</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">{"\u{1F6A2}"}</span>
            <span>Ship (sea route)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500 opacity-70" />
            <span>Active disruption</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-blue-500 opacity-90" style={{ boxShadow: '0 0 6px #3b82f688' }} />
            <span className="text-blue-400">Weather info</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500 opacity-90" style={{ boxShadow: '0 0 6px #ef444488' }} />
            <span className="text-red-400">News alert</span>
          </div>
        </div>

        {/* Inventory Panel */}
        {inventoryPanel && (
          <div className="absolute top-20 right-6 z-[1000] glass-panel p-4 w-[340px] max-h-[70vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-white">
                {inventoryPanel.facility.name}
              </h3>
              <button
                onClick={() => setInventoryPanel(null)}
                className="text-slate-500 hover:text-white text-lg leading-none cursor-pointer"
              >
                {"\u00D7"}
              </button>
            </div>
            <div className="text-xs text-slate-500 mb-3">
              {inventoryPanel.facility.city},{" "}
              {inventoryPanel.facility.country} {"\u2022"}{" "}
              {inventoryPanel.facility.facility_type.replace(/_/g, " ")}
            </div>
            <div className="mb-3">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-500">Capacity</span>
                <span className="text-white">
                  {Math.round(
                    inventoryPanel.facility.current_utilization * 100
                  )}
                  %
                </span>
              </div>
              <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width:
                      inventoryPanel.facility.current_utilization * 100 + "%",
                    background:
                      inventoryPanel.facility.current_utilization > 0.8
                        ? "#ef4444"
                        : "#22c55e",
                  }}
                />
              </div>
            </div>
            <div className="text-xs font-semibold text-white mb-2">
              {"\u{1F4E6}"} Inventory Stock
            </div>
            {inventoryPanel.items.length === 0 ? (
              <div className="text-xs text-slate-500">
                No inventory data available
              </div>
            ) : (
              <div className="space-y-2">
                {inventoryPanel.items.map((item: InventoryItem) => {
                  const pct =
                    item.max_capacity > 0
                      ? item.quantity / item.max_capacity
                      : 0;
                  const isLow = item.quantity <= item.reorder_point;
                  return (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg border bg-slate-800/50 border-white/5"
                    >
                      <div className="flex justify-between items-start mb-1">
                        <div className="text-xs font-medium text-white">
                          {item.product_name}
                        </div>
                        <div
                          className={
                            "text-[10px] px-1.5 py-0.5 rounded " +
                            (isLow
                              ? "bg-red-500/15 text-red-400"
                              : "bg-emerald-500/15 text-emerald-400")
                          }
                        >
                          {isLow ? "LOW" : "OK"}
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-500 mb-1">
                        {item.product_category}
                      </div>
                      <div className="flex justify-between text-[10px] mb-1">
                        <span className="text-slate-400">
                          {item.quantity.toLocaleString()} /{" "}
                          {item.max_capacity.toLocaleString()}
                        </span>
                        <span className="text-cyan-400">
                          ${item.unit_value_usd.toLocaleString()}/unit
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: pct * 100 + "%",
                            background: isLow
                              ? "#ef4444"
                              : pct > 0.8
                              ? "#f59e0b"
                              : "#22c55e",
                          }}
                        />
                      </div>
                      {isLow && (
                        <div className="text-[10px] text-red-400 mt-1">
                          {"\u26A0\uFE0F"} Below reorder point (
                          {item.reorder_point.toLocaleString()})
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Route Explanation Panel — opens when any dotted route line is clicked */}
        {panelShipment && !inventoryPanel && (
          <div className="absolute top-20 right-6 z-[1000] glass-panel p-4 w-[380px] max-h-[85vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-white truncate">
                {modeEmoji[panelShipment.transport_mode] ?? ""}
                {panelShipment.cargo_description || panelShipment.cargo_type}
              </h3>
              <button
                onClick={() => {
                  setSelectedShipment(null);
                  setRoutePanel(null);
                  setClickedAltRoute(null);
                }}
                className="text-slate-500 hover:text-white text-lg leading-none cursor-pointer"
              >
                {"\u00D7"}
              </button>
            </div>

            {/* Route summary */}
            <div className="text-xs text-slate-400 space-y-1.5 mb-4">
              <div className="flex items-center gap-2 text-slate-300">
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span>{panelShipment.origin_name}</span>
                <span className="text-slate-600">{"\u2500\u2500\u2500"}</span>
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span>{panelShipment.dest_name}</span>
              </div>
              <div className="flex gap-4">
                <div>
                  <span className="text-slate-500">Mode</span>
                  <div className="text-slate-200 font-medium">{panelShipment.transport_mode.toUpperCase()}</div>
                </div>
                <div>
                  <span className="text-slate-500">Value</span>
                  <div className="text-cyan-400 font-medium">${(panelShipment.value_usd / 1_000_000).toFixed(2)}M</div>
                </div>
                <div>
                  <span className="text-slate-500">Progress</span>
                  <div className="text-slate-200 font-medium">{Math.round(panelShipment.progress * 100)}%</div>
                </div>
              </div>
              <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: panelShipment.progress * 100 + "%",
                    background: TRANSPORT_COLORS[panelShipment.transport_mode],
                  }}
                />
              </div>
              {panelShipment.delay_hours > 0 && (
                <div className="text-red-400 text-xs">{"\u26A0\uFE0F"} Delayed by {panelShipment.delay_hours}h</div>
              )}
            </div>

            {/* ── CURRENT ROUTE CARD ── */}
            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-2">
              {isRiskySelected ? "\u26A0\uFE0F Current Route (Risky)" : "\u{1F4CD} Current Route"}
            </div>
            <div
              className={
                "p-3 rounded-xl border mb-3 " +
                (isRiskySelected
                  ? "border-red-500/30 bg-red-500/5"
                  : isAccepted
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-white/10 bg-slate-800/50")
              }
            >
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-1.5">
                  <div
                    className="w-6 h-0.5 rounded"
                    style={{
                      backgroundImage: isRiskySelected
                        ? "repeating-linear-gradient(90deg,#ef4444 0px,#ef4444 3px,transparent 3px,transparent 6px)"
                        : `repeating-linear-gradient(90deg,${TRANSPORT_COLORS[panelShipment.transport_mode]} 0px,${TRANSPORT_COLORS[panelShipment.transport_mode]} 4px,transparent 4px,transparent 7px)`,
                    }}
                  />
                  <span className="text-xs font-semibold text-white">
                    {isRiskySelected ? "Current (At Risk)" : "Current Route"}
                  </span>
                </div>
                <span
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                  style={{
                    color: RISK_COLOR(panelShipment.risk_score),
                    background: RISK_COLOR(panelShipment.risk_score) + "22",
                  }}
                >
                  Risk: {riskPct(panelShipment.risk_score)}
                </span>
              </div>

              {/* AI explanation for this route */}
              <div className="text-[11px] text-slate-400 leading-relaxed mb-2">
                {isRiskySelected ? (
                  <>
                    <span className="text-red-400 font-medium">AI Analysis: </span>
                    This route passes through an active disruption zone.
                    {moderatorVerdict && (
                      <span className="block mt-1 text-slate-500">{moderatorVerdict.verdict}</span>
                    )}
                    {!moderatorVerdict && " High risk of delays and cargo damage. Consider alternative routes below."}
                  </>
                ) : (
                  <>
                    <span className="text-emerald-400 font-medium">AI Analysis: </span>
                    Route is operating normally. No disruptions detected along this path. Estimated on-time delivery.
                  </>
                )}
              </div>

              {/* Agent breakdown for risky routes */}
              {isRiskySelected && relevantAgents.length > 0 && (
                <div className="space-y-1.5 mb-2">
                  {relevantAgents.slice(0, 3).map((a: AgentResponse) => (
                    <div key={a.agent_name} className="flex items-start gap-1.5 text-[10px]">
                      <span>{a.agent_icon}</span>
                      <div className="flex-1">
                        <span className="text-white font-medium">{a.agent_name}:</span>{" "}
                        <span className="text-slate-400">{a.assessment}</span>
                      </div>
                      <span
                        className="font-mono px-1 rounded shrink-0"
                        style={{ color: RISK_COLOR(a.risk_score / 100), background: RISK_COLOR(a.risk_score / 100) + "22" }}
                      >
                        {a.risk_score}%
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Accept / Status buttons */}
              <div className="flex gap-2 mt-2">
                {isBlocked ? (
                  <>
                    <div className="flex items-center gap-1 text-[10px] text-red-400 bg-red-500/10 px-2 py-1.5 rounded-lg">
                      {"\u{1F6AB}"} Blocked
                    </div>
                    <button
                      onClick={() => clearRouteDecision(panelShipment.id)}
                      className="text-[10px] text-slate-500 hover:text-slate-300 cursor-pointer"
                    >
                      Undo
                    </button>
                  </>
                ) : isAccepted ? (
                  <>
                    <div className="flex items-center gap-1 text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-1.5 rounded-lg">
                      {"\u2705"} Route Accepted
                    </div>
                    <button
                      onClick={() => clearRouteDecision(panelShipment.id)}
                      className="text-[10px] text-slate-500 hover:text-slate-300 cursor-pointer"
                    >
                      Undo
                    </button>
                  </>
                ) : (
                  <>
                    {!isRiskySelected && (
                      <button
                        onClick={() => acceptRoute(panelShipment.id)}
                        className="flex-1 px-3 py-2 rounded-lg text-[11px] font-medium bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30 transition-colors cursor-pointer"
                      >
                        {"\u2705"} Accept This Route
                      </button>
                    )}
                    {isRiskySelected && (
                      <>
                        <button
                          onClick={() => blockRoute(panelShipment.id)}
                          className="flex-1 px-3 py-2 rounded-lg text-[11px] font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30 transition-colors cursor-pointer"
                        >
                          {"\u{1F6AB}"} Block Route
                        </button>
                        <button
                          onClick={() => acceptRoute(panelShipment.id)}
                          className="flex-1 px-3 py-2 rounded-lg text-[11px] font-medium bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/30 transition-colors cursor-pointer"
                        >
                          Accept Anyway
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* ── AI SUGGESTED ALTERNATIVE ROUTES ── (only shown for risky shipments) */}
            {isRiskySelected && (
              <>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-2 mt-4">
                  {"\u{1F916}"} AI Suggested Alternative Routes
                </div>

                {/* Auto-generated detour routes */}
                {autoAltRoutes
                  .filter((a) => a.for_shipment_id === panelShipment.id)
                  .map((alt, idx) => (
                    <div
                      key={`auto-${idx}`}
                      className={
                        "p-3 rounded-xl border mb-2 cursor-pointer transition-all " +
                        (clickedAltRoute === alt
                          ? "border-emerald-400/50 bg-emerald-500/10 ring-1 ring-emerald-500/20"
                          : "border-white/10 bg-slate-800/50 hover:border-emerald-500/30 hover:bg-emerald-500/5")
                      }
                      onClick={() => setClickedAltRoute(clickedAltRoute === alt ? null : alt)}
                    >
                      <div className="flex justify-between items-center mb-2">
                        <div className="flex items-center gap-1.5">
                          <div
                            className="w-6 h-0.5 rounded"
                            style={{ backgroundImage: "repeating-linear-gradient(90deg,#22c55e 0px,#22c55e 5px,transparent 5px,transparent 9px)" }}
                          />
                          <span className="text-xs font-semibold text-white">
                            AI Route {idx + 1}{" "}
                            <span className="text-emerald-400 font-normal">(Recommended)</span>
                          </span>
                        </div>
                        <span
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                          style={{ color: RISK_COLOR(alt.avg_risk), background: RISK_COLOR(alt.avg_risk) + "22" }}
                        >
                          Risk: {Math.round(alt.avg_risk * 100)}%
                        </span>
                      </div>

                      <div className="text-[10px] text-slate-500 mb-2">
                        {alt.route_nodes.map((n) => n.name).join(" \u2192 ")}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[10px] mb-2">
                        <div>
                          <div className="text-slate-500">Distance</div>
                          <div className="text-white">{alt.total_distance.toLocaleString()} km</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Est. Time</div>
                          <div className="text-white">{alt.total_hours}h</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Cost/kg</div>
                          <div className="text-cyan-400">${alt.cost_per_kg.toFixed(2)}</div>
                        </div>
                      </div>

                      {/* Expanded explanation when this alt is clicked */}
                      {clickedAltRoute === alt && (
                        <div className="mt-2 pt-2 border-t border-emerald-500/20 space-y-2">
                          <div className="text-[11px] text-emerald-400 leading-relaxed">
                            <span className="font-medium">AI Explanation: </span>
                            This route avoids known disruption zones. Estimated risk reduction of{" "}
                            <strong>{Math.round((1 - alt.avg_risk / Math.max(normalizeRisk(panelShipment.risk_score), 0.01)) * 100)}%</strong>{" "}
                            compared to current route.
                            {alt.cost_per_kg > 1 && (
                              <span className="text-slate-500"> Cost premium of ~{Math.round((alt.cost_per_kg - 0.85) / 0.85 * 100)}% for safer passage.</span>
                            )}
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              acceptRoute(panelShipment.id);
                              setClickedAltRoute(null);
                            }}
                            className="w-full px-3 py-2 rounded-lg text-[11px] font-medium bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30 transition-colors cursor-pointer"
                          >
                            {"\u2705"} Accept This Route
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                {/* API-fetched alt routes */}
                {altRoutes.map((alt: AltRoute, idx: number) => (
                  <div
                    key={`api-${idx}`}
                    className="p-3 rounded-xl border border-white/10 bg-slate-800/50 hover:border-emerald-500/30 hover:bg-emerald-500/5 mb-2 cursor-pointer transition-all"
                    onClick={() => setClickedAltRoute(clickedAltRoute === alt ? null : alt)}
                  >
                    <div className="flex justify-between items-center mb-2">
                      <div className="flex items-center gap-1.5">
                        <div
                          className="w-6 h-0.5 rounded"
                          style={{ backgroundImage: "repeating-linear-gradient(90deg,#22c55e 0px,#22c55e 5px,transparent 5px,transparent 9px)" }}
                        />
                        <span className="text-xs font-semibold text-white">
                          Alternative {idx + 1 + autoAltRoutes.filter(a => a.for_shipment_id === panelShipment.id).length}
                        </span>
                      </div>
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                        style={{ color: RISK_COLOR(alt.avg_risk), background: RISK_COLOR(alt.avg_risk) + "22" }}
                      >
                        Risk: {Math.round(alt.avg_risk * 100)}%
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 mb-2">
                      {alt.route_nodes.map((n) => n.name).join(" \u2192 ")}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px]">
                      <div>
                        <div className="text-slate-500">Distance</div>
                        <div className="text-white">{Math.round(alt.total_distance).toLocaleString()} km</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Time</div>
                        <div className="text-white">{Math.round(alt.total_hours)}h</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Cost/kg</div>
                        <div className="text-cyan-400">${alt.cost_per_kg.toFixed(2)}</div>
                      </div>
                    </div>

                    {clickedAltRoute === alt && (
                      <div className="mt-2 pt-2 border-t border-emerald-500/20 space-y-2">
                        <div className="text-[11px] text-emerald-400 leading-relaxed">
                          <span className="font-medium">AI Explanation: </span>
                          This alternative path uses different waypoints to bypass the disruption area. Lower risk with an estimated{" "}
                          <strong>{Math.round(alt.total_hours)}h</strong> transit time.
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            acceptRoute(panelShipment.id);
                            setClickedAltRoute(null);
                          }}
                          className="w-full px-3 py-2 rounded-lg text-[11px] font-medium bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30 transition-colors cursor-pointer"
                        >
                          {"\u2705"} Accept This Route
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {autoAltRoutes.filter(a => a.for_shipment_id === panelShipment.id).length === 0 && altRoutes.length === 0 && !loadingAlts && (
                  <div className="text-[10px] text-slate-500 text-center py-3 border border-dashed border-white/10 rounded-xl">
                    No alternative routes generated
                  </div>
                )}
                {loadingAlts && (
                  <div className="text-[10px] text-slate-500 text-center py-3 animate-pulse">
                    Loading alternatives...
                  </div>
                )}
              </>
            )}

            {/* Moderator summary (if available and route is risky) */}
            {isRiskySelected && moderatorVerdict && (
              <div className="mt-3 p-3 rounded-xl border-l-2 border-cyan-500 bg-cyan-500/5">
                <div className="text-[11px] font-semibold text-white mb-1">
                  {"\u{1F9D1}\u200D\u2696\uFE0F"} Moderator Summary
                </div>
                <div className="text-[10px] text-slate-400 leading-relaxed">
                  {moderatorVerdict.explanation}
                </div>
                {moderatorVerdict.action_plan?.length > 0 && (
                  <div className="mt-2 space-y-0.5">
                    {moderatorVerdict.action_plan.slice(0, 3).map((plan: string, i: number) => (
                      <div key={i} className="text-[10px] text-emerald-400">{"\u2022"} {plan}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
