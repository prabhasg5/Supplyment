'use client';

import { useSupplyChainStore } from '@/store/supplyChainStore';

export function ModeToggle() {
  const { isDigitalTwin, toggleDigitalTwin } = useSupplyChainStore();

  return (
    <div className="absolute bottom-6 right-20 z-20">
      <button
        onClick={toggleDigitalTwin}
        className={`
          relative flex items-center gap-2 px-4 py-2.5 rounded-full font-mono text-xs tracking-wider uppercase
          transition-all duration-500 cursor-pointer
          ${
            isDigitalTwin
              ? 'bg-purple-600/30 border border-purple-500/40 text-purple-300 shadow-lg shadow-purple-500/20'
              : 'bg-navy-800/60 border border-white/10 text-slate-400 hover:border-cyan-500/30 hover:text-cyan-300'
          }
        `}
      >
        {/* Toggle indicator */}
        <div
          className={`
            w-8 h-4 rounded-full relative transition-colors duration-300
            ${isDigitalTwin ? 'bg-purple-500/50' : 'bg-slate-700'}
          `}
        >
          <div
            className={`
              absolute top-0.5 w-3 h-3 rounded-full transition-all duration-300
              ${
                isDigitalTwin
                  ? 'left-4 bg-purple-400 shadow-md shadow-purple-400/50'
                  : 'left-0.5 bg-slate-400'
              }
            `}
          />
        </div>
        <span>{isDigitalTwin ? 'Digital Twin' : 'Live Mode'}</span>
      </button>
    </div>
  );
}
