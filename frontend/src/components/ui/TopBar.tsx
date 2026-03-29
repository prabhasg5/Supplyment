'use client';

import Image from 'next/image';
import { useSupplyChainStore } from '@/store/supplyChainStore';

export function TopBar() {
  const { simulationRunning, simulationTick, isDigitalTwin } = useSupplyChainStore();

  return (
    <div className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-6 py-3">
      {/* Logo */}
      <div className="flex items-center gap-4">
        <Image src="/logo.png" alt="Supplyment" width={48} height={48} className="rounded-xl drop-shadow-lg" />
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Supplyment
          </h1>
          <p className="text-[11px] text-slate-400 -mt-0.5 tracking-[0.2em] uppercase">
            Predictive Supply Chain AI
          </p>
        </div>
      </div>

      {/* Status indicators */}
      <div className="flex items-center gap-4">
        {simulationRunning && (
          <div className="flex items-center gap-2 text-xs">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-green-400 font-mono">LIVE</span>
            <span className="text-slate-500">T+{simulationTick}h</span>
          </div>
        )}
        {isDigitalTwin && (
          <div className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 text-xs font-mono">
            TWIN
          </div>
        )}
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-cyan-400" />
          <span className="text-xs text-slate-400">3 Orgs Active</span>
        </div>
      </div>
    </div>
  );
}
