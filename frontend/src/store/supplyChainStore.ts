import { create } from 'zustand';
import type {
  ViewMode,
  GlobeData,
  Organization,
  Facility,
  Shipment,
  Disruption,
  AgentResponse,
  ModeratorVerdict,
  WhatIfScenario,
  RouteRecommendation,
} from '@/lib/types';
import type { CompanyDetail } from '@/lib/supplyChainApi';

interface SupplyChainState {
  // View state
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  isDigitalTwin: boolean;
  toggleDigitalTwin: () => void;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  mapStyle: 'dark' | 'light';
  toggleMapStyle: () => void;

  // Data
  organizations: Organization[];
  facilities: Facility[];
  shipments: Shipment[];
  disruptions: Disruption[];
  companyDetails: CompanyDetail[];
  setGlobeData: (data: GlobeData) => void;
  setCompanyDetails: (details: CompanyDetail[]) => void;
  updateShipments: (shipments: Shipment[]) => void;
  addDisruption: (disruption: Disruption) => void;

  // Agent state
  agentResponses: AgentResponse[];
  moderatorVerdict: ModeratorVerdict | null;
  isAnalyzing: boolean;
  setAgentResponses: (responses: AgentResponse[]) => void;
  addAgentResponse: (response: AgentResponse) => void;
  setModeratorVerdict: (verdict: ModeratorVerdict) => void;
  setIsAnalyzing: (analyzing: boolean) => void;
  clearAgentState: () => void;

  // Map interaction
  selectedShipment: Shipment | null;
  selectedFacility: Facility | null;
  selectedDisruption: Disruption | null;
  selectedOrg: Organization | null;
  focusPoint: { lat: number; lng: number; altitude?: number } | null;
  setSelectedShipment: (s: Shipment | null) => void;
  setSelectedFacility: (f: Facility | null) => void;
  setSelectedDisruption: (d: Disruption | null) => void;
  setSelectedOrg: (o: Organization | null) => void;
  setFocusPoint: (p: { lat: number; lng: number; altitude?: number } | null) => void;

  // What-if
  activeScenario: WhatIfScenario | null;
  setActiveScenario: (s: WhatIfScenario | null) => void;

  // Route decisions
  blockedShipmentIds: Set<string>;
  acceptedShipmentIds: Set<string>;
  blockRoute: (shipmentId: string) => void;
  acceptRoute: (shipmentId: string) => void;
  clearRouteDecision: (shipmentId: string) => void;

  // Simulation
  simulationRunning: boolean;
  simulationTick: number;
  setSimulationRunning: (running: boolean) => void;
  incrementTick: () => void;

  // Data loaded flag
  dataLoaded: boolean;
  setDataLoaded: (loaded: boolean) => void;
}

export const useSupplyChainStore = create<SupplyChainState>((set) => ({
  // View
  viewMode: 'globe',
  setViewMode: (mode) => set({ viewMode: mode }),
  isDigitalTwin: false,
  toggleDigitalTwin: () => set((s) => ({ isDigitalTwin: !s.isDigitalTwin })),
  sidebarOpen: false,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  mapStyle: 'dark',
  toggleMapStyle: () => set((s) => ({ mapStyle: s.mapStyle === 'dark' ? 'light' : 'dark' })),

  // Data
  organizations: [],
  facilities: [],
  shipments: [],
  disruptions: [],
  companyDetails: [],
  setGlobeData: (data) =>
    set({
      organizations: data.organizations,
      facilities: data.facilities,
      shipments: data.shipments,
      disruptions: data.disruptions,
      dataLoaded: true,
    }),
  setCompanyDetails: (details) => set({ companyDetails: details }),
  updateShipments: (shipments) => set({ shipments }),
  addDisruption: (disruption) =>
    set((s) => {
      // Deduplicate by id
      if (s.disruptions.some((d) => d.id === disruption.id)) return s;
      return { disruptions: [...s.disruptions, disruption] };
    }),

  // Agents
  agentResponses: [],
  moderatorVerdict: null,
  isAnalyzing: false,
  setAgentResponses: (responses) => set({ agentResponses: responses }),
  addAgentResponse: (response) =>
    set((s) => {
      // Replace existing response from the same agent, or append
      const existing = s.agentResponses.findIndex(
        (r) => r.agent_name === response.agent_name
      );
      if (existing >= 0) {
        const updated = [...s.agentResponses];
        updated[existing] = response;
        return { agentResponses: updated };
      }
      return { agentResponses: [...s.agentResponses, response] };
    }),
  setModeratorVerdict: (verdict) => set({ moderatorVerdict: verdict }),
  setIsAnalyzing: (analyzing) => set({ isAnalyzing: analyzing }),
  clearAgentState: () =>
    set({ agentResponses: [], moderatorVerdict: null, isAnalyzing: false }),

  // Map interaction
  selectedShipment: null,
  selectedFacility: null,
  selectedDisruption: null,
  selectedOrg: null,
  focusPoint: null,
  setSelectedShipment: (s) => set({ selectedShipment: s }),
  setSelectedFacility: (f) => set({ selectedFacility: f }),
  setSelectedDisruption: (d) => set({ selectedDisruption: d }),
  setSelectedOrg: (o) => set({ selectedOrg: o }),
  setFocusPoint: (p) => set({ focusPoint: p }),

  // What-if
  activeScenario: null,
  setActiveScenario: (s) => set({ activeScenario: s }),

  // Route decisions
  blockedShipmentIds: new Set<string>(),
  acceptedShipmentIds: new Set<string>(),
  blockRoute: (shipmentId) =>
    set((s) => {
      const blocked = new Set(s.blockedShipmentIds);
      blocked.add(shipmentId);
      const accepted = new Set(s.acceptedShipmentIds);
      accepted.delete(shipmentId);
      return { blockedShipmentIds: blocked, acceptedShipmentIds: accepted };
    }),
  acceptRoute: (shipmentId) =>
    set((s) => {
      const accepted = new Set(s.acceptedShipmentIds);
      accepted.add(shipmentId);
      const blocked = new Set(s.blockedShipmentIds);
      blocked.delete(shipmentId);
      return { acceptedShipmentIds: accepted, blockedShipmentIds: blocked };
    }),
  clearRouteDecision: (shipmentId) =>
    set((s) => {
      const blocked = new Set(s.blockedShipmentIds);
      blocked.delete(shipmentId);
      const accepted = new Set(s.acceptedShipmentIds);
      accepted.delete(shipmentId);
      return { blockedShipmentIds: blocked, acceptedShipmentIds: accepted };
    }),

  // Simulation
  simulationRunning: false,
  simulationTick: 0,
  setSimulationRunning: (running) => set({ simulationRunning: running }),
  incrementTick: () => set((s) => ({ simulationTick: s.simulationTick + 1 })),

  // Data loaded
  dataLoaded: false,
  setDataLoaded: (loaded) => set({ dataLoaded: loaded }),
}));
