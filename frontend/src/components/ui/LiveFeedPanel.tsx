'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { api, wsClient } from '@/lib/api';

interface WeatherPoint {
  location: string;
  weather_description: string;
  wind_speed_kmh: number;
  wind_gusts_kmh: number;
  risk_level: string;
  alerts: string[];
}

interface GeoRisk {
  region: string;
  risk_score: number;
  recent_articles: number;
  headlines: string[];
}

interface NewsItem {
  title: string;
  source: string;
  date: string;
}

export function LiveFeedPanel() {
  const [activeTab, setActiveTab] = useState<'weather' | 'news' | 'geo'>('weather');
  const [weather, setWeather] = useState<Record<string, WeatherPoint>>({});
  const [news, setNews] = useState<{ supply_chain: NewsItem[]; maritime: NewsItem[] }>({
    supply_chain: [],
    maritime: [],
  });
  const [geo, setGeo] = useState<GeoRisk[]>([]);
  const [lastUpdate, setLastUpdate] = useState<string>('');
  const [expanded, setExpanded] = useState(true);
  const [newWeather, setNewWeather] = useState(false);
  const [newNews, setNewNews] = useState(false);
  const [newGeo, setNewGeo] = useState(false);
  const [freshItems, setFreshItems] = useState<Set<string>>(new Set());
  const freshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markFresh = useCallback((keys: string[]) => {
    setFreshItems(new Set(keys));
    if (freshTimerRef.current) clearTimeout(freshTimerRef.current);
    freshTimerRef.current = setTimeout(() => setFreshItems(new Set()), 8000);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [w, n, g] = await Promise.all([
        api.getLiveWeather(),
        api.getLiveNews(),
        api.getLiveGeopolitical(),
      ]);
      setWeather(w);
      setNews(n);
      setGeo(g);
      setLastUpdate(new Date().toLocaleTimeString());
    } catch {
      // silent
    }
  }, []);

  // Initial fetch + polling fallback
  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 60_000);
    return () => clearInterval(interval);
  }, [refresh]);

  // WebSocket push handlers
  useEffect(() => {
    const unsubWeather = wsClient.on('live_weather_update', (msg: any) => {
      if (msg.data) {
        setWeather(msg.data);
        setLastUpdate(new Date().toLocaleTimeString());
        setNewWeather(true);
        const keys = Object.values(msg.data as Record<string, WeatherPoint>)
          .filter((w) => w.risk_level === 'high' || w.risk_level === 'critical')
          .map((w) => `weather-${w.location}`);
        if (keys.length) markFresh(keys);
        setTimeout(() => setNewWeather(false), 5000);
      }
    });

    const unsubNews = wsClient.on('live_news_update', (msg: any) => {
      if (msg.data) {
        setNews({
          supply_chain: msg.data.supply_chain || [],
          maritime: msg.data.maritime || [],
        });
        if (msg.data.geopolitical) {
          setGeo(msg.data.geopolitical);
          setNewGeo(true);
          setTimeout(() => setNewGeo(false), 5000);
        }
        setLastUpdate(new Date().toLocaleTimeString());
        setNewNews(true);
        const keys = (msg.data.supply_chain || []).slice(0, 3).map((_: any, i: number) => `news-sc-${i}`);
        markFresh(keys);
        setTimeout(() => setNewNews(false), 5000);
      }
    });

    return () => {
      unsubWeather();
      unsubNews();
    };
  }, [markFresh]);

  const riskIcon = (level: string) =>
    ({ low: '🟢', moderate: '🟡', high: '🟠', critical: '🔴' })[level] ?? '⚪';

  const riskColor = (score: number) => {
    if (score >= 0.7) return '#ef4444';
    if (score >= 0.5) return '#f59e0b';
    if (score >= 0.3) return '#fb923c';
    return '#22c55e';
  };

  const weatherEntries = Object.values(weather).filter((w) => !('error' in w));
  const hasAlerts = weatherEntries.some((w) => w.alerts?.length > 0);

  return (
    <div
      className={`absolute bottom-20 right-20 z-30 transition-all duration-300 ${
        expanded ? 'w-[340px]' : 'w-[48px]'
      }`}
      style={{ maxHeight: 'calc(100vh - 5rem)' }}
    >
      {/* Collapsed toggle */}
      {!expanded && (
        <button
          onClick={() => setExpanded(true)}
          className="w-12 h-12 glass-panel flex items-center justify-center text-lg cursor-pointer hover:border-cyan-500/30 transition"
          title="Live intelligence feeds"
        >
          📡
        </button>
      )}

      {expanded && (
        <div className="glass-panel overflow-hidden">
          {/* Header */}
          <div className="px-3 py-2 border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs">📡</span>
              <span className="text-xs font-semibold text-white">Live Intelligence</span>
              {hasAlerts && (
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[9px] text-slate-600">{lastUpdate}</span>
              <button
                onClick={() => setExpanded(false)}
                className="text-slate-500 hover:text-white text-sm cursor-pointer"
              >
                ×
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-white/5">
            {(['weather', 'news', 'geo'] as const).map((tab) => {
              const isNew = tab === 'weather' ? newWeather : tab === 'news' ? newNews : newGeo;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 py-1.5 text-[10px] uppercase tracking-wider cursor-pointer transition relative ${
                    activeTab === tab
                      ? 'text-cyan-400 border-b border-cyan-400'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {tab === 'weather' ? '🌊 Weather' : tab === 'news' ? '📰 News' : '🌐 Geo'}
                  {isNew && activeTab !== tab && (
                    <span className="absolute -top-0.5 right-1 w-1.5 h-1.5 bg-cyan-400 rounded-full animate-pulse" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Content */}
          <div className="overflow-y-auto p-2 space-y-1.5" style={{ maxHeight: 'calc(100vh - 14rem)' }}>
            {/* Weather tab */}
            {activeTab === 'weather' && (
              <>
                {weatherEntries.map((w, i) => (
                  <div
                    key={i}
                    className={`px-2 py-1.5 rounded text-[11px] transition-all duration-500 ${
                      freshItems.has(`weather-${w.location}`) ? 'ring-1 ring-cyan-400/40 animate-pulse' : ''
                    } ${
                      w.risk_level === 'critical'
                        ? 'bg-red-500/10 border border-red-500/20'
                        : w.risk_level === 'high'
                          ? 'bg-orange-500/10 border border-orange-500/20'
                          : 'bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-slate-200 font-medium">{w.location}</span>
                      <span>{riskIcon(w.risk_level)}</span>
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      {w.weather_description} · Wind {w.wind_speed_kmh} km/h
                      {w.wind_gusts_kmh > 50 && (
                        <span className="text-orange-400"> (gusts {w.wind_gusts_kmh})</span>
                      )}
                    </div>
                    {w.alerts?.map((a, j) => (
                      <div key={j} className="text-red-400 mt-0.5 text-[10px]">
                        ⚠ {a}
                      </div>
                    ))}
                  </div>
                ))}
                {weatherEntries.length === 0 && (
                  <div className="text-slate-600 text-xs text-center py-6">Loading weather data...</div>
                )}
              </>
            )}

            {/* News tab */}
            {activeTab === 'news' && (
              <>
                {news.supply_chain?.length > 0 && (
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider px-1 mb-1">
                    Supply Chain News
                  </div>
                )}
                {news.supply_chain?.slice(0, 8).map((n, i) => (
                  <div key={`sc-${i}`} className={`px-2 py-1.5 bg-white/[0.02] rounded text-[11px] transition-all duration-500 ${
                    freshItems.has(`news-sc-${i}`) ? 'ring-1 ring-cyan-400/40 bg-cyan-500/5' : ''
                  }`}>
                    <div className="text-slate-200 leading-snug">{n.title}</div>
                    <div className="text-slate-500 mt-0.5 text-[10px]">
                      {n.source} · {n.date?.slice(0, 10)}
                    </div>
                  </div>
                ))}
                {news.maritime?.length > 0 && (
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider px-1 mt-2 mb-1">
                    Maritime News
                  </div>
                )}
                {news.maritime?.slice(0, 5).map((n, i) => (
                  <div key={`mt-${i}`} className="px-2 py-1.5 bg-white/[0.02] rounded text-[11px]">
                    <div className="text-slate-200 leading-snug">{n.title}</div>
                    <div className="text-slate-500 mt-0.5 text-[10px]">{n.source}</div>
                  </div>
                ))}
                {!news.supply_chain?.length && !news.maritime?.length && (
                  <div className="text-slate-600 text-xs text-center py-6">
                    Fetching news feeds...
                  </div>
                )}
              </>
            )}

            {/* Geopolitical tab */}
            {activeTab === 'geo' && (
              <>
                {geo.map((g, i) => (
                  <div
                    key={i}
                    className="px-2 py-1.5 bg-white/[0.02] rounded text-[11px] border-l-2"
                    style={{ borderLeftColor: riskColor(g.risk_score) }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-slate-200 font-medium">{g.region}</span>
                      <span
                        className="text-[10px] font-mono px-1.5 rounded"
                        style={{
                          color: riskColor(g.risk_score),
                          background: riskColor(g.risk_score) + '15',
                        }}
                      >
                        {Math.round(g.risk_score * 100)}%
                      </span>
                    </div>
                    {g.headlines?.slice(0, 2).map((h, j) => (
                      <div key={j} className="text-slate-400 mt-0.5 text-[10px] leading-snug">
                        → {h}
                      </div>
                    ))}
                    {!g.headlines?.length && (
                      <div className="text-slate-600 mt-0.5 text-[10px]">
                        {g.recent_articles} recent articles
                      </div>
                    )}
                  </div>
                ))}
                {!geo.length && (
                  <div className="text-slate-600 text-xs text-center py-6">
                    Analyzing geopolitical risks...
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
