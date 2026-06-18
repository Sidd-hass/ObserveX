import React, { useState } from 'react';
import { WebSocketProvider, useWebSocket } from './context/WebSocketContext';
import type { AssetData } from './context/WebSocketContext';
import { Shell } from './features/layout/Shell';
import { AssetInventory } from './features/asset-explorer/AssetInventory';
import { DetailDrawer } from './features/asset-explorer/DetailDrawer';
import { TopologyCanvas } from './features/topology/TopologyCanvas';
import { 
  Play, Terminal, AlertTriangle, CheckCircle, ShieldAlert,
  ShieldCheck, ShieldAlert as Lock, KeyRound 
} from 'lucide-react';

interface TelemetryEvent {
  timestamp: string;
  type: string;
  name: string;
  value?: number;
  message?: string;
  labels: Record<string, string>;
}

const DashboardContent: React.FC = () => {
  const { activeLens, assets, incidents, setIncidents } = useWebSocket();
  const [selectedAsset, setSelectedAsset] = useState<AssetData | null>(null);
  
  // AQL Query compiler states
  const [aqlQuery, setAqlQuery] = useState('FROM asset("auth-service") FETCH metrics(cpu), logs(severity="error") WITHIN 1h');
  const [compiledResult, setCompiledResult] = useState<{
    promql_query: string;
    clickhouse_sql: string;
    telemetry_data: TelemetryEvent[];
  } | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);

  const handleAssetSelect = (asset: AssetData) => {
    setSelectedAsset(asset);
  };

  const handleSelectAssetById = (id: string) => {
    const asset = assets.find(a => a.id === id);
    if (asset) setSelectedAsset(asset);
  };

  // Run AQL compiler through backend API endpoint
  const runAQLCompiler = async () => {
    setIsCompiling(true);
    try {
      const apiBase = (window as any).env?.VITE_API_URL || 'http://localhost:8081';
      const res = await fetch(`${apiBase}/api/v1/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: aqlQuery })
      });
      const data = await res.json();
      setCompiledResult(data);
    } catch (err) {
      // Offline fallback simulation
      setTimeout(() => {
        const mockResponse: {
          promql_query: string;
          clickhouse_sql: string;
          telemetry_data: TelemetryEvent[];
        } = {
          promql_query: `avg_over_time(cpu_usage{tenant_id="00000000-0000-0000", asset_id="auth-service"}[5m])`,
          clickhouse_sql: `SELECT timestamp, severity, message FROM logs WHERE tenant_id = '00000000-0000-0000' AND asset_id = 'auth-service' ORDER BY timestamp DESC`,
          telemetry_data: [
            { timestamp: new Date(Date.now() - 3 * 60000).toISOString(), type: 'log', name: 'auth-service', message: 'User login successful for user_id=9402', labels: { severity: 'info' } },
            { timestamp: new Date(Date.now() - 8 * 60000).toISOString(), type: 'metric', name: 'cpu_usage', value: 42.1, labels: {} },
            { timestamp: new Date(Date.now() - 15 * 60000).toISOString(), type: 'log', name: 'auth-service', message: 'Database pool latency peaked above 250ms', labels: { severity: 'warning' } },
            { timestamp: new Date(Date.now() - 25 * 60000).toISOString(), type: 'metric', name: 'cpu_usage', value: 58.5, labels: {} },
            { timestamp: new Date(Date.now() - 40 * 60000).toISOString(), type: 'log', name: 'auth-service', message: 'CRITICAL: db connection pool exhausted', labels: { severity: 'error' } }
          ]
        };
        setCompiledResult(mockResponse);
      }, 500);
    } finally {
      setIsCompiling(false);
    }
  };

  const handleResolveIncident = (id: string) => {
    setIncidents(prev => prev.map(inc => inc.id === id ? { ...inc, state: 'Resolved' } : inc));
  };

  return (
    <Shell onSearchSelect={handleSelectAssetById}>
      <div className="h-full w-full flex overflow-hidden">
        
        {/* VIEWPORTS ROUTER */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto">
          
          {/* DEVOPS LENS VIEWPORT */}
          {activeLens === 'DevOps' && (
            <div className="h-full w-full flex flex-col overflow-hidden">
              {/* Force Directed Network topology row */}
              <div className="h-[45%] border-b border-[#1E2535] relative">
                <div className="absolute top-4 right-4 z-10 text-[10px] text-[#94A3B8] uppercase tracking-wider mono bg-[#161B27]/80 p-2 border border-[#1E2535] rounded">
                  2D Network Topology Canvas
                </div>
                <TopologyCanvas onSelectAsset={handleAssetSelect} />
              </div>
              {/* Virtualized high-density grid row */}
              <div className="flex-1 min-h-0 relative">
                <AssetInventory onSelectAsset={handleAssetSelect} />
              </div>
            </div>
          )}

          {/* SRE LENS VIEWPORT */}
          {activeLens === 'SRE' && (
            <div className="h-full w-full p-6 space-y-6 overflow-y-auto">
              
              {/* AQL Compiler Panel */}
              <div className="dense-panel p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold text-[#F8FAFC] uppercase tracking-wider flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-[#00D4B4]" /> Unified Atlas Query Language (AQL)
                  </h2>
                  <button 
                    onClick={runAQLCompiler}
                    disabled={isCompiling}
                    className="py-1 px-3 bg-[#00D4B4] hover:bg-[#00D4B4]/90 disabled:opacity-50 rounded text-xs font-bold text-[#0F1117] flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" /> {isCompiling ? 'Compiling...' : 'Run Query'}
                  </button>
                </div>
                
                <textarea
                  value={aqlQuery}
                  onChange={(e) => setAqlQuery(e.target.value)}
                  className="w-full h-16 bg-[#0F1117] border border-[#1E2535] rounded p-3 text-xs text-[#E2E8F0] mono outline-none focus:border-[#00D4B4]"
                />

                {/* Compilation outputs */}
                {compiledResult && (
                  <div className="grid grid-cols-2 gap-4 animate-fade-in">
                    <div className="bg-[#0F1117] border border-[#1E2535] rounded p-3 space-y-1.5">
                      <div className="text-[9px] font-bold text-[#94A3B8] uppercase tracking-wider">Compiled PromQL (VictoriaMetrics)</div>
                      <div className="text-xs text-teal-400 mono select-all break-all">{compiledResult.promql_query}</div>
                    </div>
                    <div className="bg-[#0F1117] border border-[#1E2535] rounded p-3 space-y-1.5">
                      <div className="text-[9px] font-bold text-[#94A3B8] uppercase tracking-wider">Compiled SQL (ClickHouse Logs)</div>
                      <div className="text-xs text-blue-400 mono select-all break-all">{compiledResult.clickhouse_sql}</div>
                    </div>
                  </div>
                )}

                {/* Unified chronological telemetry timelines stream */}
                {compiledResult && (
                  <div className="space-y-2.5 animate-fade-in">
                    <h3 className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">Synchronized chronological telemetry stream</h3>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto border border-[#1E2535]/80 rounded p-2 bg-[#0F1117]/35">
                      {compiledResult.telemetry_data.map((row, idx) => (
                        <div key={idx} className="flex items-start justify-between text-xs p-2 hover:bg-[#1E2535]/20 border-b border-[#1E2535]/30 last:border-0">
                          <div className="flex items-start gap-3">
                            <span className="mono text-[10px] text-[#94A3B8] pt-0.5">{new Date(row.timestamp).toLocaleTimeString()}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              row.type === 'metric' ? 'bg-[#00D4B4]/10 text-[#00D4B4] border border-[#00D4B4]/20' : 'bg-blue-950/40 text-blue-400 border border-blue-900/40'
                            }`}>
                              {row.type}
                            </span>
                            <div>
                              <span className="font-semibold text-slate-200">{row.name}</span>
                              {row.type === 'log' ? (
                                <p className="text-[11px] text-[#94A3B8] mt-0.5">{row.message}</p>
                              ) : (
                                <span className="mono font-bold text-[#F8FAFC] ml-2">{row.value}%</span>
                              )}
                            </div>
                          </div>
                          {row.labels.severity && (
                            <span className={`text-[9px] font-bold px-1 rounded uppercase ${
                              row.labels.severity === 'error' ? 'text-red-400 bg-red-950/20' : 'text-amber-400 bg-amber-950/20'
                            }`}>
                              {row.labels.severity}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Incidents management center */}
              <div className="dense-panel p-5 space-y-4">
                <h2 className="text-xs font-extrabold text-[#F8FAFC] uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-500" /> Active Incidents &amp; Root Cause Analysis (RCA)
                </h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {incidents.map((inc) => (
                    <div key={inc.id} className="dense-panel p-4 flex flex-col justify-between border-red-900/40 bg-red-950/5 relative overflow-hidden">
                      <div className="space-y-3">
                        <div className="flex justify-between items-start">
                          <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded uppercase ${
                            inc.severity === 'critical' ? 'bg-red-950 text-red-400 border border-red-800' : 'bg-amber-950 text-amber-400 border border-amber-800'
                          }`}>
                            {inc.severity}
                          </span>
                          <span className="text-[10px] text-[#94A3B8] mono">{new Date(inc.created_at).toLocaleTimeString()}</span>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold text-[#F8FAFC]">{inc.title}</h4>
                          <div className="text-[10px] text-[#94A3B8] mt-1">Status: <strong className="text-red-400">{inc.state}</strong></div>
                        </div>

                        {/* Aggregated RCA logs */}
                        {inc.related_logs.length > 0 && (
                          <div className="bg-[#0F1117] p-2 rounded border border-[#1E2535] space-y-1">
                            <div className="text-[8px] font-bold text-[#94A3B8] uppercase tracking-wider">Aggregated RCA Logs</div>
                            {inc.related_logs.map((log, i) => (
                              <div key={i} className="text-[10px] text-red-400/90 mono truncate">{log}</div>
                            ))}
                          </div>
                        )}

                        {/* Aggregated RCA ArgoCD deploys */}
                        {inc.recent_deployments.length > 0 && (
                          <div className="bg-[#0F1117] p-2 rounded border border-[#1E2535] space-y-1">
                            <div className="text-[8px] font-bold text-[#94A3B8] uppercase tracking-wider">Recent GitOps Events</div>
                            {inc.recent_deployments.map((dep, i) => (
                              <div key={i} className="text-[10px] text-teal-400/90 mono truncate">{dep}</div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 pt-3 border-t border-[#1E2535] flex justify-between items-center">
                        <span className="text-[10px] text-[#94A3B8] italic">War Room ID: {inc.id}</span>
                        {inc.state !== 'Resolved' ? (
                          <button 
                            onClick={() => handleResolveIncident(inc.id)}
                            className="py-1 px-2.5 bg-green-900/50 border border-green-800 hover:bg-green-800 rounded text-[10px] font-semibold text-green-300 transition-all cursor-pointer"
                          >
                            Resolve Alert
                          </button>
                        ) : (
                          <span className="text-green-400 font-bold flex items-center gap-1 text-[10px]">
                            <CheckCircle className="w-3.5 h-3.5" /> Resolved
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECURITY LENS VIEWPORT */}
          {activeLens === 'Security' && (
            <div className="h-full w-full p-6 space-y-6 overflow-y-auto">
              
              {/* Keycloak configuration validation bounds */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                <div className="dense-panel p-4 flex items-center gap-4 bg-[#161B27]">
                  <div className="w-10 h-10 rounded bg-[#00D4B4]/10 flex items-center justify-center border border-[#00D4B4]/20">
                    <KeyRound className="w-5 h-5 text-[#00D4B4]" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-300 uppercase">Keycloak Realm Connection</h3>
                    <p className="text-xl font-bold text-[#F8FAFC] mt-0.5">Active</p>
                    <span className="text-[9px] text-[#94A3B8] mono">realm: atlas-client</span>
                  </div>
                </div>

                <div className="dense-panel p-4 flex items-center gap-4 bg-[#161B27]">
                  <div className="w-10 h-10 rounded bg-green-500/10 flex items-center justify-center border border-green-500/20">
                    <ShieldCheck className="w-5 h-5 text-green-400" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-300 uppercase">JWT Signature Engine</h3>
                    <p className="text-xl font-bold text-[#F8FAFC] mt-0.5">RS256 Verified</p>
                    <span className="text-[9px] text-[#94A3B8] mono">Auditing boundary checks</span>
                  </div>
                </div>

                <div className="dense-panel p-4 flex items-center gap-4 bg-[#161B27]">
                  <div className="w-10 h-10 rounded bg-red-500/10 flex items-center justify-center border border-red-500/20">
                    <Lock className="w-5 h-5 text-red-400" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-300 uppercase">Security Vulnerabilities</h3>
                    <p className="text-xl font-bold text-[#F8FAFC] mt-0.5">2 Open CVEs</p>
                    <span className="text-[9px] text-red-400 mono">Requires patch update</span>
                  </div>
                </div>

              </div>

              {/* Audit Log Stream */}
              <div className="dense-panel p-5 space-y-4">
                <h2 className="text-xs font-extrabold text-[#F8FAFC] uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-[#00D4B4]" /> Real-Time Platform Access Security Logs
                </h2>
                <div className="bg-[#0F1117] rounded border border-[#1E2535] p-3 space-y-2 max-h-80 overflow-y-auto">
                  <div className="text-xs text-[#94A3B8] font-semibold flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400"></span>
                    <span>17:16:04 - Keycloak token OIDC signature validated successfully for atlas_admin</span>
                  </div>
                  <div className="text-xs text-[#94A3B8] font-semibold flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                    <span>17:16:04 - [Audit Alert] High-cardinality label key 'session_id' dropped on auth-service</span>
                  </div>
                  <div className="text-xs text-[#94A3B8] font-semibold flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400"></span>
                    <span>17:16:04 - HTTP Middleware terminated request with 401 Unauthorized for client 192.168.1.15</span>
                  </div>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* DETAILS DRAWER COLUMN */}
        <DetailDrawer asset={selectedAsset} onClose={() => setSelectedAsset(null)} />

      </div>
    </Shell>
  );
};

export default function App() {
  return (
    <WebSocketProvider>
      <DashboardContent />
    </WebSocketProvider>
  );
}
