'use client';

import { useState } from 'react';
import { useSupplyChainStore } from '@/store/supplyChainStore';
import { api } from '@/lib/api';

const ORG_COLORS: Record<string, string> = {
  apple: '#0071e3',
  walmart: '#22c55e',
  pfizer: '#a855f7',
};

function resolveOrgColor(orgId: string): string {
  const key = Object.keys(ORG_COLORS).find((k) => orgId.toLowerCase().includes(k));
  return key ? ORG_COLORS[key] : '#00f0ff';
}

type Step = 'select-org' | 'analyzing' | 'results';

export function AgentDebateSidebar() {
  const {
    sidebarOpen,
    toggleSidebar,
    agentResponses,
    moderatorVerdict,
    isAnalyzing,
    disruptions,
    organizations,
    clearAgentState,
    setIsAnalyzing,
  } = useSupplyChainStore();
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(agentResponses.length > 0 ? 'results' : 'select-org');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);

  const handleSelectOrg = async (orgId: string) => {
    const active = disruptions.filter((d) => d.is_active);
    if (!active.length) {
      setAnalyzeError('No active disruptions to analyze');
      setTimeout(() => setAnalyzeError(null), 3000);
      return;
    }
    setSelectedOrgId(orgId);
    setStep('analyzing');
    clearAgentState();
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const target = active.sort((a, b) => (b.severity ?? 0) - (a.severity ?? 0))[0];
      await api.triggerAnalysis(target.id, orgId);
      setStep('results');
    } catch (e: any) {
      setAnalyzeError(e.message || 'Analysis failed');
      setIsAnalyzing(false);
      setStep('select-org');
    }
  };

  const handleReset = () => {
    clearAgentState();
    setSelectedOrgId(null);
    setStep('select-org');
  };

  // Sync step with external state (e.g. auto-analysis from page.tsx)
  if (agentResponses.length > 0 && step === 'select-org') {
    setStep('results');
  }
  if (isAnalyzing && step === 'select-org') {
    setStep('analyzing');
  }

  const selectedOrgName = organizations.find((o) => o.id === selectedOrgId)?.name;

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={toggleSidebar}
        className="absolute top-1/2 -translate-y-1/2 right-0 z-30 w-8 h-20 bg-navy-800/80 border border-white/10 border-r-0 rounded-l-lg flex items-center justify-center text-slate-400 hover:text-cyan-400 transition-colors cursor-pointer"
      >
        <span className="text-sm">{sidebarOpen ? '›' : '‹'}</span>
      </button>

      {/* Sidebar panel */}
      <div
        className={`
          absolute top-0 right-0 h-full w-[420px] z-20
          transform transition-transform duration-500 ease-out
          ${sidebarOpen ? 'translate-x-0' : 'translate-x-full'}
        `}
      >
        <div className="h-full glass-panel-dark m-2 ml-0 rounded-l-2xl overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">AI Agent Analysis</h2>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {step === 'select-org'
                  ? 'Select an organization to analyze'
                  : step === 'analyzing'
                    ? `Analyzing ${selectedOrgName || 'organization'}...`
                    : `${agentResponses.length} agents reported${selectedOrgName ? ` for ${selectedOrgName}` : ''}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {step === 'analyzing' ? (
                <div className="w-5 h-5 border-2 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin" />
              ) : step === 'results' ? (
                <button
                  onClick={handleReset}
                  className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider bg-slate-500/20 text-slate-300 rounded hover:bg-slate-500/30 transition cursor-pointer border border-slate-500/20"
                >
                  ↺ New Analysis
                </button>
              ) : null}
            </div>
          </div>

          {analyzeError && (
            <div className="mx-4 mt-2 px-3 py-1.5 text-[10px] bg-red-500/10 text-red-400 rounded border border-red-500/20">
              {analyzeError}
            </div>
          )}

          {/* Content */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">

            {/* Step 1: Organization Selection */}
            {step === 'select-org' && (
              <div className="space-y-4 mt-4">
                <div className="text-center">
                  <div className="text-3xl mb-3">🏢</div>
                  <p className="text-sm text-white font-medium">Which organization would you like to analyze?</p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Select an organization to run AI agent disruption analysis on its supply chain
                  </p>
                </div>
                <div className="space-y-2 mt-4">
                  {organizations.map((org) => (
                    <button
                      key={org.id}
                      onClick={() => handleSelectOrg(org.id)}
                      className="w-full p-3 rounded-xl border border-white/10 bg-slate-800/50 hover:bg-slate-700/50 hover:border-cyan-500/30 transition-all cursor-pointer group text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-3 h-3 rounded-full ring-2 ring-offset-1 ring-offset-transparent"
                          style={{ background: resolveOrgColor(org.id), boxShadow: `0 0 0 2px ${resolveOrgColor(org.id)}44` }}
                        />
                        <div className="flex-1">
                          <div className="text-xs font-semibold text-white group-hover:text-cyan-300 transition-colors">
                            {org.name}
                          </div>
                          <div className="text-[10px] text-slate-500">{org.industry}</div>
                        </div>
                        <span className="text-[10px] text-slate-600 group-hover:text-cyan-400 transition-colors">
                          Analyze →
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
                {organizations.length === 0 && (
                  <div className="text-center text-slate-600 text-xs mt-10">
                    <div className="text-3xl mb-3">⏳</div>
                    <p>Loading organizations...</p>
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Analyzing spinner */}
            {step === 'analyzing' && agentResponses.length === 0 && (
              <div className="text-center text-slate-500 text-xs mt-20">
                <div className="w-10 h-10 border-2 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin mx-auto mb-4" />
                <p className="text-white text-sm mb-1">Analyzing {selectedOrgName}...</p>
                <p className="text-slate-600 text-[10px]">
                  AI agents are evaluating disruption impact on this organization&apos;s supply chain
                </p>
              </div>
            )}

            {/* Agent responses (shown during analysis streaming and in results) */}
            {agentResponses.map((response, i) => (
              <div
                key={i}
                className="glass-panel p-3 space-y-2 animate-in"
                style={{ animationDelay: `${i * 150}ms` }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{response.agent_icon}</span>
                    <span className="text-xs font-semibold text-white">
                      {response.agent_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-mono px-1.5 py-0.5 rounded ${
                        response.risk_score > 70
                          ? 'bg-red-500/20 text-red-400'
                          : response.risk_score > 40
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-green-500/20 text-green-400'
                      }`}
                    >
                      Risk: {response.risk_score}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-300">{response.assessment}</p>

                {/* Evidence */}
                {response.evidence?.length > 0 && (
                  <div className="space-y-0.5">
                    {response.evidence.slice(0, 3).map((ev, j) => (
                      <div key={j} className="text-[10px] text-slate-400 pl-2 border-l border-cyan-500/20">
                        {ev}
                      </div>
                    ))}
                  </div>
                )}

                {/* Recommendation */}
                {response.recommendation && (
                  <div className="text-[10px] text-cyan-300/80 bg-cyan-500/5 rounded px-2 py-1">
                    💡 {response.recommendation}
                  </div>
                )}

                {/* Confidence bar */}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-500">Confidence</span>
                  <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full transition-all duration-1000"
                      style={{ width: `${response.confidence}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-cyan-400 font-mono">
                    {response.confidence}%
                  </span>
                </div>
              </div>
            ))}

            {/* Moderator Verdict */}
            {moderatorVerdict && (
              <div className="glass-panel glow-border p-4 space-y-3 mt-4">
                <div className="flex items-center gap-2">
                  <span className="text-lg">⚖️</span>
                  <span className="text-sm font-bold text-white">Moderator Verdict</span>
                </div>
                <p className="text-xs text-slate-300">{moderatorVerdict.verdict}</p>
                <div className="flex gap-3">
                  <div className="text-center">
                    <div className="text-lg font-bold text-red-400 font-mono">
                      {moderatorVerdict.overall_risk}
                    </div>
                    <div className="text-[9px] text-slate-500 uppercase">Risk</div>
                  </div>
                  <div className="text-center">
                    <div className="text-lg font-bold text-cyan-400 font-mono">
                      {moderatorVerdict.confidence}%
                    </div>
                    <div className="text-[9px] text-slate-500 uppercase">Confidence</div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400 bg-navy-900/60 rounded-lg p-3">
                  <strong className="text-slate-300">Why: </strong>
                  {moderatorVerdict.explanation}
                </div>
                {moderatorVerdict.action_plan?.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider">Action Plan</div>
                    {moderatorVerdict.action_plan.map((action, i) => (
                      <div key={i} className="text-[11px] text-slate-300 flex items-start gap-1.5">
                        <span className="text-cyan-400 mt-0.5">→</span>
                        <span>{action}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
