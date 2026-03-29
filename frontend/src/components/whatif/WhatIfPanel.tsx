'use client';

import { useState, useEffect, useRef } from 'react';
import { useSupplyChainStore } from '@/store/supplyChainStore';
import { api } from '@/lib/api';

interface Preset {
  id: string;
  title: string;
  severity: number;
  type: string;
}

interface SimResult {
  agents: any[];
  moderator: any;
  scenario?: any;
}

const PLACEHOLDERS = [
  "A typhoon hits the South China Sea...",
  "Suez Canal blocked by grounded vessel...",
  "Port workers strike in Rotterdam for 2 weeks...",
  "US-China trade war escalates, 60% tariffs...",
  "Earthquake damages Port of Kobe, Japan...",
  "Piracy surge in Strait of Malacca...",
  "Pandemic lockdown shuts Shenzhen for 30 days...",
];

export function WhatIfPanel() {
  const {
    isDigitalTwin,
    setIsAnalyzing,
    setAgentResponses,
    setModeratorVerdict,
    clearAgentState,
    shipments,
    sidebarOpen,
    toggleSidebar,
  } = useSupplyChainStore();

  const [presets, setPresets] = useState<Record<string, Preset>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SimResult | null>(null);
  const [userInput, setUserInput] = useState('');
  const [tab, setTab] = useState<'custom' | 'presets'>('custom');
  const [placeholder] = useState(() => PLACEHOLDERS[Math.floor(Math.random() * PLACEHOLDERS.length)]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isDigitalTwin) {
      api.getWhatIfPresets().then(setPresets).catch(() => {});
    } else {
      setResult(null);
      setUserInput('');
    }
  }, [isDigitalTwin]);

  // Auto-focus textarea when switching to custom tab
  useEffect(() => {
    if (tab === 'custom' && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [tab, isDigitalTwin]);

  if (!isDigitalTwin) return null;

  const runAnalysis = async (scenario: Record<string, any>) => {
    setLoading(true);
    clearAgentState();
    setIsAnalyzing(true);
    setResult(null);
    try {
      const analysis = await api.simulateScenario(scenario);
      if (analysis.agents) setAgentResponses(analysis.agents);
      if (analysis.moderator) setModeratorVerdict(analysis.moderator);
      setResult(analysis);
      if (!sidebarOpen) toggleSidebar();
    } catch (err) {
      console.error('Digital Twin simulation failed:', err);
    } finally {
      setLoading(false);
      setIsAnalyzing(false);
    }
  };

  const handleCustomSubmit = () => {
    const text = userInput.trim();
    if (!text || loading) return;
    runAnalysis({
      title: text.length > 80 ? text.slice(0, 80) + '…' : text,
      description: text,
      disruption_type: 'custom',
      severity: 7,
      lat: 0,
      lng: 0,
      radius_km: 500,
      estimated_duration_hours: 168,
    });
  };

  const handlePreset = (scenarioId: string) => {
    if (loading) return;
    setLoading(true);
    clearAgentState();
    setIsAnalyzing(true);
    setResult(null);
    api.simulatePreset(scenarioId)
      .then((analysis) => {
        if (analysis.agents) setAgentResponses(analysis.agents);
        if (analysis.moderator) setModeratorVerdict(analysis.moderator);
        setResult(analysis);
        if (!sidebarOpen) toggleSidebar();
      })
      .catch((err) => console.error('Preset simulation failed:', err))
      .finally(() => {
        setLoading(false);
        setIsAnalyzing(false);
      });
  };

  // Gather affected shipment IDs from agent analysis
  const affectedIds = new Set<string>();
  result?.agents?.forEach((a: any) => {
    a.affected_shipments?.forEach((id: string) => affectedIds.add(id));
  });
  const affectedShipments = shipments.filter((s) => affectedIds.has(s.id));

  const severityColor = (s: number) => {
    if (s >= 9) return 'text-red-400 bg-red-500/10';
    if (s >= 7) return 'text-orange-400 bg-orange-500/10';
    if (s >= 5) return 'text-yellow-400 bg-yellow-500/10';
    return 'text-green-400 bg-green-500/10';
  };

  const typeIcon = (t: string) => {
    const icons: Record<string, string> = {
      infrastructure: '🏗️', conflict: '⚔️', pandemic: '🦠',
      trade_policy: '📜', weather: '🌀', custom: '🔮',
    };
    return icons[t] || '⚠️';
  };

  const riskColor = (r: number) => {
    const n = r > 1 ? r / 100 : r;
    if (n >= 0.7) return '#ef4444';
    if (n >= 0.4) return '#f59e0b';
    return '#22c55e';
  };

  return (
    <div className="absolute left-6 top-20 z-30 w-[340px] max-h-[calc(100vh-120px)] flex flex-col">
      <div className="glass-panel p-4 space-y-3 overflow-y-auto scrollbar-thin">
        {/* Header */}
        <div className="flex items-center gap-2 mb-1">
          <span className="text-purple-400 text-lg">🔮</span>
          <h2 className="text-sm font-semibold text-purple-300">Digital Twin</h2>
          {loading && (
            <div className="ml-auto w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-800/60 rounded-lg p-0.5">
          <button
            onClick={() => setTab('custom')}
            className={`flex-1 text-[11px] py-1.5 rounded-md transition-all cursor-pointer ${
              tab === 'custom'
                ? 'bg-purple-600/40 text-purple-200 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            ✏️ Custom Scenario
          </button>
          <button
            onClick={() => setTab('presets')}
            className={`flex-1 text-[11px] py-1.5 rounded-md transition-all cursor-pointer ${
              tab === 'presets'
                ? 'bg-purple-600/40 text-purple-200 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            📋 Presets
          </button>
        </div>

        {/* Custom scenario input */}
        {tab === 'custom' && (
          <div className="space-y-2">
            <p className="text-[10px] text-slate-500 leading-tight">
              Describe any scenario — the AI agents will analyze cascading effects on your live shipments.
            </p>
            <textarea
              ref={textareaRef}
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleCustomSubmit();
                }
              }}
              placeholder={placeholder}
              rows={3}
              disabled={loading}
              className="w-full bg-slate-800/70 border border-slate-700/50 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/20 resize-none transition-colors disabled:opacity-50"
            />
            <button
              onClick={handleCustomSubmit}
              disabled={!userInput.trim() || loading}
              className="w-full py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-purple-600/30 border border-purple-500/40 text-purple-200 hover:bg-purple-600/50 hover:border-purple-400/60"
            >
              {loading ? 'Analyzing…' : '⚡ Simulate Impact'}
            </button>
          </div>
        )}

        {/* Preset scenarios */}
        {tab === 'presets' && (
          <div className="space-y-2">
            <p className="text-[10px] text-slate-500 leading-tight">
              Select a pre-built scenario to simulate its impact.
            </p>
            {Object.entries(presets).map(([id, preset]) => (
              <button
                key={id}
                onClick={() => handlePreset(id)}
                disabled={loading}
                className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                  loading ? 'opacity-50' : ''
                } ${
                  result?.scenario?.title === preset.title
                    ? 'border-purple-500/60 bg-purple-500/5'
                    : 'border-slate-700/50 bg-slate-800/30 hover:border-purple-500/40'
                }`}
              >
                <div className="flex items-start gap-2">
                  <span className="text-base mt-0.5">{typeIcon(preset.type)}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-slate-200 leading-tight">{preset.title}</div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${severityColor(preset.severity)}`}>
                        SEV {preset.severity}/10
                      </span>
                      <span className="text-[10px] text-slate-500 capitalize">{preset.type.replace('_', ' ')}</span>
                    </div>
                  </div>
                </div>
              </button>
            ))}
            {Object.keys(presets).length === 0 && (
              <div className="text-xs text-slate-500 text-center py-4">Loading scenarios...</div>
            )}
          </div>
        )}

        {/* ── Simulation Results ── */}
        {result && !loading && (
          <div className="space-y-3 pt-2 border-t border-slate-700/50">
            {/* Moderator verdict summary */}
            {result.moderator && (
              <div className="p-3 rounded-lg border border-purple-500/30 bg-purple-500/5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-purple-300">🧑‍⚖️ Moderator Verdict</span>
                  <span
                    className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                    style={{ color: riskColor(result.moderator.overall_risk), background: riskColor(result.moderator.overall_risk) + '22' }}
                  >
                    Risk: {result.moderator.overall_risk}%
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 leading-relaxed mb-2">{result.moderator.verdict}</p>
                {result.moderator.action_plan?.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-slate-400">Action Plan:</div>
                    {result.moderator.action_plan.slice(0, 4).map((a: string, i: number) => (
                      <div key={i} className="text-[10px] text-emerald-400 leading-tight">• {a}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Affected shipments */}
            {affectedShipments.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold text-red-400 mb-2">
                  ⚠️ {affectedShipments.length} Shipment{affectedShipments.length > 1 ? 's' : ''} Affected
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-thin">
                  {affectedShipments.map((s) => (
                    <div
                      key={s.id}
                      className="p-2 rounded-lg border border-red-500/20 bg-red-500/5 cursor-pointer hover:border-red-400/40 transition-colors"
                      onClick={() => {
                        useSupplyChainStore.getState().setSelectedShipment(s);
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-slate-200 font-medium truncate mr-2">
                          {s.cargo_description.length > 40 ? s.cargo_description.slice(0, 40) + '…' : s.cargo_description}
                        </span>
                        <span
                          className="text-[9px] font-mono px-1 py-0.5 rounded shrink-0"
                          style={{ color: riskColor(s.risk_score), background: riskColor(s.risk_score) + '22' }}
                        >
                          {Math.round(s.risk_score > 1 ? s.risk_score : s.risk_score * 100)}%
                        </span>
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        {s.origin_name} → {s.dest_name} · {Math.round(s.progress * 100)}% complete
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Agent breakdown */}
            {result.agents?.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold text-slate-400 mb-2">Agent Analysis</div>
                <div className="space-y-1.5">
                  {result.agents.map((agent: any, i: number) => (
                    <div key={i} className="p-2 rounded-lg border border-slate-700/40 bg-slate-800/30">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-semibold text-slate-200">
                          {agent.agent_icon || '🤖'} {agent.agent_name}
                        </span>
                        <span
                          className="text-[9px] font-mono px-1 py-0.5 rounded"
                          style={{ color: riskColor(agent.risk_score), background: riskColor(agent.risk_score) + '22' }}
                        >
                          {agent.risk_score}%
                        </span>
                      </div>
                      <p className="text-[9px] text-slate-400 leading-tight">
                        {agent.recommendation || agent.assessment}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Clear button */}
            <button
              onClick={() => {
                setResult(null);
                setUserInput('');
                clearAgentState();
              }}
              className="w-full py-1.5 rounded-lg text-[10px] text-slate-400 hover:text-slate-200 border border-slate-700/40 hover:border-slate-600/60 transition-colors cursor-pointer"
            >
              Clear Results
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
