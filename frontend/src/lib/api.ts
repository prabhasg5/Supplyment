import type { GlobeData, AgentResponse, ModeratorVerdict } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000';

// --- REST API ---

async function fetchJSON<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

export const api = {
  // Data
  getGlobeData: () => fetchJSON<GlobeData>('/api/data/globe'),
  getOverview: () => fetchJSON<any>('/api/data/overview'),
  getOrganizations: () => fetchJSON<any[]>('/api/data/organizations'),
  getFacilities: (orgId?: string) =>
    fetchJSON<any[]>(`/api/data/facilities${orgId ? `?org_id=${orgId}` : ''}`),
  getInventory: (facilityId?: string) =>
    fetchJSON<any[]>(`/api/data/inventory${facilityId ? `?facility_id=${facilityId}` : ''}`),

  // Shipments
  getShipments: (orgId?: string) =>
    fetchJSON<any[]>(`/api/shipments${orgId ? `?org_id=${orgId}` : ''}`),
  getShipment: (id: string) => fetchJSON<any>(`/api/shipments/${id}`),

  // Routes
  getRoutes: () => fetchJSON<any[]>('/api/routes'),
  getShortestRoute: (from: string, to: string) =>
    fetchJSON<any[]>(`/api/routes/shortest/${from}/${to}`),
  getAlternativeRoutes: (from: string, to: string, k = 3) =>
    fetchJSON<any[]>(`/api/routes/alternatives/${from}/${to}?k=${k}`),

  // Disruptions
  getDisruptions: (activeOnly = true) =>
    fetchJSON<any[]>(`/api/disruptions?active_only=${activeOnly}`),

  // Agents
  triggerAnalysis: (disruptionId: string, orgId?: string) =>
    fetchJSON<any>(`/api/agents/analyze/${disruptionId}${orgId ? `?org_id=${orgId}` : ''}`, { method: 'POST' }),
  analyzeCustom: (scenario: any) =>
    fetchJSON<any>('/api/agents/analyze', {
      method: 'POST',
      body: JSON.stringify(scenario),
    }),
  getActiveDisruptionsForAnalysis: () =>
    fetchJSON<any>('/api/agents/disruptions/active'),

  // What-If
  getWhatIfPresets: () => fetchJSON<any>('/api/whatif/presets'),
  simulatePreset: (scenarioId: string) =>
    fetchJSON<any>(`/api/whatif/simulate/${scenarioId}`, { method: 'POST' }),
  simulateScenario: (scenario: any) =>
    fetchJSON<any>('/api/whatif/simulate', {
      method: 'POST',
      body: JSON.stringify(scenario),
    }),

  // Simulation control
  startSimulation: () =>
    fetchJSON<any>('/simulation/start', { method: 'POST' }),
  stopSimulation: () =>
    fetchJSON<any>('/simulation/stop', { method: 'POST' }),
  getSimulationStatus: () => fetchJSON<any>('/simulation/status'),

  // Health
  health: () => fetchJSON<{ status: string }>('/health'),

  // Live Data Feeds
  getLiveWeather: () => fetchJSON<any>('/api/live/weather'),
  getLiveNews: () => fetchJSON<any>('/api/live/news'),
  getLiveGeopolitical: () => fetchJSON<any[]>('/api/live/geopolitical'),
  getLiveAll: () => fetchJSON<any>('/api/live/all'),
};

// --- WebSocket ---

export class WSClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private handlers: Map<string, ((data: any) => void)[]> = new Map();

  connect() {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    this.ws = new WebSocket(`${WS_BASE}/ws/updates`);

    this.ws.onopen = () => {
      console.log('[WS] Connected');
      this.startPing();
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const type = data.type;
        const typeHandlers = this.handlers.get(type) || [];
        typeHandlers.forEach((handler) => handler(data));
        // Also emit to wildcard handlers
        const allHandlers = this.handlers.get('*') || [];
        allHandlers.forEach((handler) => handler(data));
      } catch {
        // Ignore malformed messages
      }
    };

    this.ws.onclose = () => {
      console.log('[WS] Disconnected, reconnecting in 3s...');
      this.reconnectTimer = setTimeout(() => this.connect(), 3000);
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  on(type: string, handler: (data: any) => void) {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, []);
    }
    this.handlers.get(type)!.push(handler);
    return () => {
      const handlers = this.handlers.get(type) || [];
      this.handlers.set(
        type,
        handlers.filter((h) => h !== handler)
      );
    };
  }

  send(data: any) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  private startPing() {
    setInterval(() => {
      this.send({ type: 'ping' });
    }, 30000);
  }

  disconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }
}

export const wsClient = new WSClient();
