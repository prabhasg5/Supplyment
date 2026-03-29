'use client';

import { useEffect, useRef, useCallback, useMemo } from 'react';
import { useSupplyChainStore } from '@/store/supplyChainStore';
import type { Shipment } from '@/lib/types';

// Globe.gl needs to be imported dynamically for SSR safety
let GlobeModule: any = null;

const ORG_COLORS: Record<string, string> = {
  apple: '#3b82f6',
  walmart: '#22c55e',
  pfizer: '#a855f7',
};

function getOrgColor(orgId: string): string {
  for (const [key, color] of Object.entries(ORG_COLORS)) {
    if (orgId.toLowerCase().includes(key)) return color;
  }
  return '#3b82f6';
}

export default function GlobeView() {
  const globeRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    facilities,
    shipments,
    disruptions,
    organizations,
    dataLoaded,
    setViewMode,
    setFocusPoint,
    setSelectedShipment,
    toggleSidebar,
  } = useSupplyChainStore();

  // Data is loaded by page.tsx — no need to fetch here

  // Initialize globe
  useEffect(() => {
    if (!containerRef.current) return;

    import('globe.gl').then((mod) => {
      GlobeModule = mod.default;

      if (globeRef.current) return; // Already initialized

      const W = containerRef.current!.offsetWidth || window.innerWidth;
      const H = containerRef.current!.offsetHeight || window.innerHeight;

      const globe = GlobeModule()(containerRef.current!)
        .globeImageUrl('//unpkg.com/three-globe/example/img/earth-night.jpg')
        .bumpImageUrl('//unpkg.com/three-globe/example/img/earth-topology.png')
        .backgroundImageUrl('//unpkg.com/three-globe/example/img/night-sky.png')
        .backgroundColor('#0a0e27')
        .showAtmosphere(true)
        .atmosphereColor('#00f0ff')
        .atmosphereAltitude(0.2)
        .width(W)
        .height(H);

      // Auto-rotate
      globe.controls().autoRotate = true;
      globe.controls().autoRotateSpeed = 0.3;
      globe.controls().enableZoom = true;

      // Stop auto-rotate on interaction
      globe.controls().addEventListener('start', () => {
        globe.controls().autoRotate = false;
      });

      // Click on globe surface → transition to map
      globe.onGlobeClick(({ lat, lng }: { lat: number; lng: number }) => {
        globe.pointOfView({ lat, lng, altitude: 1.0 }, 800);
        setTimeout(() => {
          setFocusPoint({ lat, lng });
          setViewMode('map');
        }, 900);
      });

      globeRef.current = globe;
    });

    const handleResize = () => {
      if (globeRef.current && containerRef.current) {
        globeRef.current
          .width(containerRef.current.offsetWidth)
          .height(containerRef.current.offsetHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Update globe data when store changes
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe || !dataLoaded) return;

    // Find org color map
    const orgColorMap: Record<string, string> = {};
    organizations.forEach((org) => {
      orgColorMap[org.id] = org.color;
    });

    // --- Facility Points ---
    const facilityTypeColors: Record<string, string> = {
      factory: '#f97316',
      warehouse: '#06b6d4',
      port: '#ffffff',
      distribution_center: '#22c55e',
      cold_storage: '#a855f7',
    };

    globe
      .pointsData(facilities)
      .pointLat('lat')
      .pointLng('lng')
      .pointAltitude(0.04)
      .pointRadius(0.35)
      .pointColor((d: any) => facilityTypeColors[d.facility_type] || '#ffffff')
      .pointLabel(
        (d: any) =>
          `<div style="background:rgba(10,14,39,0.9);padding:8px 12px;border-radius:8px;border:1px solid rgba(0,240,255,0.2);font-family:Inter,sans-serif">
            <div style="font-weight:600;color:white;font-size:12px">${d.name}</div>
            <div style="color:#94a3b8;font-size:10px;margin-top:2px">${d.city}, ${d.country}</div>
            <div style="color:${facilityTypeColors[d.facility_type]};font-size:10px;text-transform:uppercase;margin-top:4px">${d.facility_type.replace('_', ' ')}</div>
            <div style="color:#64748b;font-size:10px;margin-top:2px">Utilization: ${Math.round(d.current_utilization * 100)}%</div>
          </div>`
      );

    // --- Shipment Arcs ---
    globe
      .arcsData(shipments.filter((s) => s.status !== 'delivered'))
      .arcStartLat((d: Shipment) => d.origin_lat)
      .arcStartLng((d: Shipment) => d.origin_lng)
      .arcEndLat((d: Shipment) => d.dest_lat)
      .arcEndLng((d: Shipment) => d.dest_lng)
      .arcColor((d: Shipment) => {
        const color = orgColorMap[d.org_id] || '#3b82f6';
        return d.status === 'delayed' ? ['#ef4444', '#f97316'] : [color, color];
      })
      .arcDashLength(0.6)
      .arcDashGap(0.3)
      .arcDashAnimateTime((d: Shipment) => (d.transport_mode === 'air' ? 1500 : 3000))
      .arcStroke((d: Shipment) => {
        const baseStroke = d.transport_mode === 'air' ? 0.3 : 0.5;
        return d.value_usd > 1000000 ? baseStroke * 1.5 : baseStroke;
      })
      .arcLabel(
        (d: Shipment) =>
          `<div style="background:rgba(10,14,39,0.95);padding:10px 14px;border-radius:10px;border:1px solid rgba(0,240,255,0.2);font-family:Inter,sans-serif;min-width:200px">
            <div style="font-weight:600;color:white;font-size:12px">${d.cargo_description || d.cargo_type}</div>
            <div style="color:#64748b;font-size:10px;margin-top:4px">${d.origin_name} → ${d.dest_name}</div>
            <div style="display:flex;gap:12px;margin-top:8px">
              <div><span style="color:#94a3b8;font-size:10px">Mode</span><br/><span style="color:white;font-size:11px;text-transform:uppercase">${d.transport_mode}</span></div>
              <div><span style="color:#94a3b8;font-size:10px">Value</span><br/><span style="color:#00f0ff;font-size:11px">$${(d.value_usd / 1000).toFixed(0)}K</span></div>
              <div><span style="color:#94a3b8;font-size:10px">Status</span><br/><span style="color:${d.status === 'delayed' ? '#ef4444' : '#22c55e'};font-size:11px;text-transform:uppercase">${d.status}</span></div>
            </div>
            ${d.delay_hours > 0 ? `<div style="color:#ef4444;font-size:10px;margin-top:6px">⚠️ Delayed by ${d.delay_hours}h</div>` : ''}
          </div>`
      )
      .onArcClick((d: Shipment) => {
        setSelectedShipment(d);
        // Zoom into the midpoint of the arc, then transition to map
        const midLat = (d.origin_lat + d.dest_lat) / 2;
        const midLng = (d.origin_lng + d.dest_lng) / 2;
        globe.pointOfView({ lat: midLat, lng: midLng, altitude: 1.0 }, 1000);
        setTimeout(() => {
          setFocusPoint({ lat: midLat, lng: midLng });
          setViewMode('map');
        }, 1200);
      });

    // --- Disruption Rings ---
    globe
      .ringsData(disruptions.filter((d) => d.is_active))
      .ringLat('lat')
      .ringLng('lng')
      .ringAltitude(0.002)
      .ringColor(() => (t: number) => `rgba(239, 68, 68, ${1 - t})`)
      .ringMaxRadius((d: any) => Math.min(d.radius_km / 100, 5))
      .ringPropagationSpeed(2)
      .ringRepeatPeriod(800);

    // --- Labels for major disruptions ---
    globe
      .labelsData(disruptions.filter((d) => d.is_active && d.severity >= 7))
      .labelLat('lat')
      .labelLng('lng')
      .labelText('title')
      .labelSize(0.6)
      .labelColor(() => '#ef4444')
      .labelDotRadius(0.4)
      .labelAltitude(0.01);
  }, [dataLoaded, facilities, shipments, disruptions, organizations, setViewMode, setFocusPoint, setSelectedShipment]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        background: '#0a0e27',
        overflow: 'hidden',
        clipPath: 'inset(0)',
      }}
    />
  );
}
