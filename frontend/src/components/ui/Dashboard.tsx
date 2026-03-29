'use client';

import { useMemo } from 'react';
import { useSupplyChainStore } from '@/store/supplyChainStore';

export function Dashboard() {
  const { shipments, facilities, disruptions, organizations, dataLoaded, setSelectedOrg, selectedOrg, companyDetails } = useSupplyChainStore();

  // Filter data to selected org
  const orgShipments = useMemo(
    () => selectedOrg ? shipments.filter((s) => s.org_id === selectedOrg.id) : shipments,
    [selectedOrg, shipments]
  );
  const orgFacilities = useMemo(
    () => selectedOrg ? facilities.filter((f) => f.org_id === selectedOrg.id) : facilities,
    [selectedOrg, facilities]
  );

  // Get company detail for selected org
  const detail = useMemo(
    () => selectedOrg ? companyDetails.find((d) => d.company.toLowerCase() === selectedOrg.id) : null,
    [selectedOrg, companyDetails]
  );

  if (!dataLoaded) return null;

  const activeShipments = orgShipments.filter((s) => s.status === 'in_transit').length;
  const delayedShipments = orgShipments.filter((s) => s.status === 'delayed').length;
  const totalInventory = detail?.overview?.aggregates?.total_inventory_units ?? orgFacilities.length;
  const totalDemand = detail?.overview?.aggregates?.total_demand_units ?? 0;
  const totalCost = detail?.overview?.aggregates?.total_cost_usd ?? 0;

  const stats = [
    { label: 'Routes', value: orgShipments.length, color: 'text-cyan-400' },
    { label: 'In Transit', value: activeShipments, color: 'text-emerald-400' },
    { label: 'Delayed', value: delayedShipments, color: delayedShipments > 0 ? 'text-amber-400' : 'text-slate-500' },
    { label: 'Warehouses', value: orgFacilities.length, color: 'text-blue-400' },
    { label: 'Inventory', value: totalInventory.toLocaleString(), color: 'text-slate-300' },
    ...(totalCost > 0 ? [{ label: 'Cost', value: '$' + (totalCost / 1000).toFixed(0) + 'k', color: 'text-purple-400' }] : []),
  ];

  return (
    <div className="absolute bottom-4 left-4 z-20 flex flex-col gap-2">
      {/* Org selector tabs */}
      <div className="flex gap-1">
        {organizations.map((org) => (
          <button
            key={org.id}
            onClick={() => setSelectedOrg(org)}
            className={`flex items-center gap-2 text-xs cursor-pointer transition rounded-lg px-3 py-2 ${
              selectedOrg?.id === org.id
                ? 'glass-panel text-white border-[1px]'
                : 'bg-black/30 text-slate-400 hover:text-white hover:bg-black/50'
            }`}
            style={selectedOrg?.id === org.id ? { borderColor: org.color + '80' } : {}}
          >
            <div
              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{ backgroundColor: org.color }}
            />
            <span>{org.name}</span>
          </button>
        ))}
      </div>

      {/* Stats row */}
      <div className="flex gap-2">
        {stats.map((stat) => (
          <div key={stat.label} className="glass-panel px-4 py-3 min-w-[100px]">
            <div className={`text-2xl font-bold font-mono ${stat.color}`}>
              {stat.value}
            </div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">
              {stat.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
