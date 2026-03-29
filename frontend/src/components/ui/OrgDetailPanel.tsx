'use client';

import { useMemo } from 'react';
import { useSupplyChainStore } from '@/store/supplyChainStore';

const STATUS_COLORS: Record<string, string> = {
  in_transit: 'text-cyan-400',
  delayed: 'text-amber-400',
  delivered: 'text-green-400',
  rerouted: 'text-orange-400',
  pending: 'text-slate-400',
};

const STATUS_DOT: Record<string, string> = {
  in_transit: 'bg-cyan-400',
  delayed: 'bg-amber-400',
  delivered: 'bg-green-400',
  rerouted: 'bg-orange-400',
  pending: 'bg-slate-500',
};

const FACILITY_ICONS: Record<string, string> = {
  factory: '🏭',
  warehouse: '📦',
  port: '⚓',
  distribution_center: '🚚',
  cold_storage: '❄️',
};

export function OrgDetailPanel() {
  const {
    selectedOrg,
    setSelectedOrg,
    shipments,
    facilities,
    disruptions,
    simulationTick,
  } = useSupplyChainStore();

  const org = selectedOrg;

  const orgShipments = useMemo(
    () => (org ? shipments.filter((s) => s.org_id === org.id) : []),
    [org, shipments, simulationTick],
  );

  const orgFacilities = useMemo(
    () => (org ? facilities.filter((f) => f.org_id === org.id) : []),
    [org, facilities],
  );

  const stats = useMemo(() => {
    if (!orgShipments.length) return null;
    const inTransit = orgShipments.filter((s) => s.status === 'in_transit').length;
    const delayed = orgShipments.filter((s) => s.status === 'delayed').length;
    const delivered = orgShipments.filter((s) => s.status === 'delivered').length;
    const totalValue = orgShipments.reduce((sum, s) => sum + (s.value_usd || 0), 0);
    const avgProgress = orgShipments.reduce((sum, s) => sum + (s.progress || 0), 0) / orgShipments.length;
    const avgRisk = orgShipments.reduce((sum, s) => sum + (s.risk_score || 0), 0) / orgShipments.length;
    const totalDelay = orgShipments.reduce((sum, s) => sum + (s.delay_hours || 0), 0);
    return { inTransit, delayed, delivered, totalValue, avgProgress, avgRisk, totalDelay };
  }, [orgShipments]);

  // Disruptions near org facilities
  const relevantDisruptions = useMemo(() => {
    if (!org) return [];
    return disruptions.filter((d) => d.is_active);
  }, [org, disruptions]);

  if (!org) return null;

  return (
    <div className="absolute inset-y-0 left-0 z-40 w-[380px] flex flex-col glass-panel-dark m-2 rounded-2xl overflow-hidden">
      {/* Header */}
      <div
        className="px-5 py-4 border-b border-white/5 flex items-center justify-between flex-shrink-0"
        style={{ borderTopColor: org.color, borderTopWidth: 3 }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-sm"
            style={{ background: org.color }}
          >
            {org.name.charAt(0)}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">{org.name}</h2>
            <p className="text-[10px] text-slate-500">{org.industry} &middot; {org.description?.slice(0, 50)}...</p>
          </div>
        </div>
        <button
          onClick={() => setSelectedOrg(null)}
          className="text-slate-500 hover:text-white text-lg cursor-pointer w-7 h-7 flex items-center justify-center rounded hover:bg-white/5"
        >
          &times;
        </button>
      </div>

      {/* Stats row */}
      {stats && (
        <div className="grid grid-cols-4 gap-1 px-3 py-3 border-b border-white/5 flex-shrink-0">
          <div className="text-center">
            <div className="text-lg font-bold font-mono text-cyan-400">{stats.inTransit}</div>
            <div className="text-[9px] text-slate-500 uppercase">In Transit</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold font-mono text-amber-400">{stats.delayed}</div>
            <div className="text-[9px] text-slate-500 uppercase">Delayed</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold font-mono text-green-400">{stats.delivered}</div>
            <div className="text-[9px] text-slate-500 uppercase">Delivered</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold font-mono text-slate-300">{orgFacilities.length}</div>
            <div className="text-[9px] text-slate-500 uppercase">Facilities</div>
          </div>
        </div>
      )}

      {/* Value & Risk bar */}
      {stats && (
        <div className="px-4 py-2 border-b border-white/5 flex items-center justify-between text-[11px] flex-shrink-0">
          <span className="text-slate-400">
            Cargo Value: <span className="text-white font-mono">${(stats.totalValue / 1e6).toFixed(1)}M</span>
          </span>
          <span className="text-slate-400">
            Avg Risk: <span className={`font-mono ${stats.avgRisk > 0.6 ? 'text-red-400' : stats.avgRisk > 0.3 ? 'text-amber-400' : 'text-green-400'}`}>
              {(stats.avgRisk * 100).toFixed(0)}%
            </span>
          </span>
          {stats.totalDelay > 0 && (
            <span className="text-amber-400 font-mono">+{stats.totalDelay.toFixed(0)}h delay</span>
          )}
        </div>
      )}

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {/* Shipments */}
        <div className="px-3 pt-3 pb-1">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">
            Shipments ({orgShipments.length})
          </div>
          <div className="space-y-1.5">
            {orgShipments.map((s) => (
              <div
                key={s.id}
                className="bg-white/[0.03] rounded-lg px-3 py-2 hover:bg-white/[0.06] transition"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[s.status] || 'bg-slate-500'}`} />
                    <span className="text-[11px] text-white font-medium truncate max-w-[160px]">
                      {s.cargo_description || s.cargo_type}
                    </span>
                  </div>
                  <span className={`text-[10px] font-mono ${STATUS_COLORS[s.status] || 'text-slate-400'}`}>
                    {s.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                  <span className="truncate max-w-[140px]">{s.origin_name} → {s.dest_name}</span>
                  <span className="font-mono">{(s.progress * 100).toFixed(0)}%</span>
                </div>
                {/* Progress bar */}
                <div className="mt-1 h-1 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-1000"
                    style={{
                      width: `${Math.min(s.progress * 100, 100)}%`,
                      background: s.status === 'delayed' ? '#f59e0b' : org.color,
                    }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[9px] text-slate-600">
                  <span>{s.transport_mode === 'sea' ? '🚢' : s.transport_mode === 'air' ? '✈️' : '🚛'} {s.transport_mode}</span>
                  <span>${(s.value_usd / 1e6).toFixed(1)}M</span>
                  {s.risk_score > 0.3 && (
                    <span className={s.risk_score > 0.6 ? 'text-red-400' : 'text-amber-400'}>
                      ⚠ {(s.risk_score * 100).toFixed(0)}% risk
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Facilities */}
        <div className="px-3 pt-3 pb-1">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">
            Facilities ({orgFacilities.length})
          </div>
          <div className="space-y-1">
            {orgFacilities.map((f) => (
              <div
                key={f.id}
                className="bg-white/[0.03] rounded-lg px-3 py-2 flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm">{FACILITY_ICONS[f.facility_type] || '📍'}</span>
                  <div>
                    <div className="text-[11px] text-white">{f.name}</div>
                    <div className="text-[9px] text-slate-500">{f.city}, {f.country}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-mono text-slate-300">
                    {((f.current_utilization / f.capacity) * 100).toFixed(0)}%
                  </div>
                  <div className="w-12 h-1 rounded-full bg-white/5 mt-0.5">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min((f.current_utilization / f.capacity) * 100, 100)}%`,
                        background: (f.current_utilization / f.capacity) > 0.85 ? '#ef4444' : org.color,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active disruptions */}
        {relevantDisruptions.length > 0 && (
          <div className="px-3 pt-3 pb-3">
            <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">
              Active Disruptions ({relevantDisruptions.length})
            </div>
            <div className="space-y-1">
              {relevantDisruptions.map((d) => (
                <div
                  key={d.id}
                  className="bg-red-500/5 border border-red-500/10 rounded-lg px-3 py-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-red-300 font-medium">{d.title}</span>
                    <span className="text-[9px] font-mono text-red-400">
                      sev {(d.severity * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-[9px] text-slate-500 mt-0.5">{d.description?.slice(0, 80)}...</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
