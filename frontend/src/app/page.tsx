'use client';

import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useSupplyChainStore } from '@/store/supplyChainStore';
import { AgentDebateSidebar } from '@/components/sidebar/AgentDebateSidebar';
import { Dashboard } from '@/components/ui/Dashboard';
import { ModeToggle } from '@/components/ui/ModeToggle';
import { TopBar } from '@/components/ui/TopBar';
import { api, wsClient, WSClient } from '@/lib/api';
import { WhatIfPanel } from '@/components/whatif/WhatIfPanel';
import { LiveFeedPanel } from '@/components/ui/LiveFeedPanel';

// Dynamic import for Globe (uses Three.js, needs client-only)
const GlobeView = dynamic(() => import('@/components/globe/GlobeView'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-navy-900">
      <div className="text-cyan-glow text-lg animate-pulse">Loading Globe...</div>
    </div>
  ),
});

// Dynamic import for Mapbox
const MapboxView = dynamic(() => import('@/components/map/MapboxView'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-navy-900">
      <div className="text-cyan-glow text-lg animate-pulse">Loading Map...</div>
    </div>
  ),
});

export default function Home() {
  const {
    viewMode,
    isDigitalTwin,
    setSimulationRunning,
    addAgentResponse,
    setModeratorVerdict,
    setIsAnalyzing,
    addDisruption,
    updateShipments,
    shipments,
  } = useSupplyChainStore();
  const wsRef = useRef<WSClient | null>(null);

  // Load initial data and auto-analyze most severe disruption
  useEffect(() => {
    api.getGlobeData()
      .then((data) => {
        useSupplyChainStore.getState().setGlobeData(data);
        // Auto-select first org
        if (data.organizations?.length && !useSupplyChainStore.getState().selectedOrg) {
          useSupplyChainStore.getState().setSelectedOrg(data.organizations[0]);
        }
        // Agent analysis is now manually triggered via sidebar org selection
      })
      .catch((e) => console.error('[Data] Failed to load globe data:', e));
  }, []);

  // Connect WebSocket and start simulation on mount
  useEffect(() => {
    const ws = wsClient;
    wsRef.current = ws;

    ws.on('simulation_tick', (msg: any) => {
      useSupplyChainStore.getState().incrementTick();
      // Update shipment positions from tick data
      if (msg.shipment_updates?.length) {
        const current = useSupplyChainStore.getState().shipments;
        const updateMap = new Map(msg.shipment_updates.map((u: any) => [u.id, u]));
        const updated = current.map((s) => {
          const upd = updateMap.get(s.id);
          if (upd) {
            return { ...s, ...upd };
          }
          return s;
        });
        updateShipments(updated);
      }
      // Add new disruptions
      if (msg.new_disruptions?.length) {
        for (const d of msg.new_disruptions) {
          addDisruption(d);
        }
      }
    });

    ws.on('agent_response', (msg: any) => {
      // If this is the first agent in a new batch, clear previous responses
      if (msg.agent_index === 0) {
        useSupplyChainStore.getState().clearAgentState();
      }
      setIsAnalyzing(true);
      addAgentResponse(msg.data);
    });

    ws.on('moderator_verdict', (msg: any) => {
      setModeratorVerdict(msg.data);
      setIsAnalyzing(false);
      // Auto-open sidebar when analysis completes
      const state = useSupplyChainStore.getState();
      if (!state.sidebarOpen) {
        state.toggleSidebar();
      }
    });

    ws.on('analysis_complete', (_msg: any) => {
      setIsAnalyzing(false);
    });

    ws.connect();

    // Start simulation (retry once if backend not ready)
    const startSim = () => {
      api.startSimulation().then(() => {
        setSimulationRunning(true);
      }).catch(() => {
        setTimeout(() => {
          api.startSimulation().then(() => setSimulationRunning(true)).catch(() => {});
        }, 3000);
      });
    };
    startSim();

    return () => {
      ws.disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="fixed inset-0 w-full h-full overflow-hidden bg-navy-900">
      {/* Top bar with logo and controls */}
      <TopBar />

      {/* Main visualization layer */}
      <div className="absolute inset-0 z-0">
        {viewMode === 'globe' ? <GlobeView /> : <MapboxView />}
      </div>

      {/* Digital Twin overlay tint */}
      {isDigitalTwin && (
        <div className="absolute inset-0 pointer-events-none bg-purple-900/10 border-2 border-purple-500/20 z-10">
          <div className="absolute top-20 left-1/2 -translate-x-1/2 px-4 py-1 bg-purple-600/30 rounded-full text-purple-300 text-xs font-mono tracking-widest uppercase">
            Digital Twin — Simulation Mode
          </div>
        </div>
      )}

      {/* Dashboard overlay (bottom-left stats) */}
      <Dashboard />

      {/* What-If Panel (shows in Digital Twin mode) */}
      <WhatIfPanel />

      {/* Live intelligence feeds (weather, news, geopolitical) */}
      <LiveFeedPanel />

      {/* Mode toggle (LIVE / DIGITAL TWIN) */}
      <ModeToggle />

      {/* Agent Debate Sidebar (right) */}
      <AgentDebateSidebar />
    </main>
  );
}
