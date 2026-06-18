import React from 'react';
import type { AssetData } from '../../context/WebSocketContext';
import { X, ShieldAlert, Cpu, Network, ListCollapse } from 'lucide-react';

interface DetailDrawerProps {
  asset: AssetData | null;
  onClose: () => void;
}

export const DetailDrawer: React.FC<DetailDrawerProps> = ({ asset, onClose }) => {
  if (!asset) return null;

  // Mock static telemetry values to display in the details view
  const cves = [
    { id: 'CVE-2244-1052', severity: 'High', desc: 'Denial of service via HTTP/2 stream overload' },
    { id: 'CVE-2244-4820', severity: 'Medium', desc: 'Information disclosure in authentication pipeline' },
  ];

  return (
    <div className="fixed inset-y-0 right-0 w-[45%] bg-[#161B27] border-l border-[#1E2535] shadow-2xl z-40 flex flex-col animate-fade-in">
      {/* Header */}
      <div className="p-4 border-b border-[#1E2535] flex items-center justify-between bg-[#0F1117]/50">
        <div className="flex items-center gap-2.5">
          <span className={`w-3 h-3 rounded-full ${
            asset.health_status === 'critical' ? 'bg-[#EF4444] animate-pulse' :
            asset.health_status === 'warning' ? 'bg-[#F59E0B]' : 'bg-[#00D4B4]'
          }`}></span>
          <div>
            <h2 className="text-sm font-bold text-[#F8FAFC]">{asset.external_id}</h2>
            <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mono">{asset.source_system} &bull; {asset.type}</p>
          </div>
        </div>
        <button onClick={onClose} className="p-1 hover:bg-[#1E2535] rounded-md transition-colors text-[#94A3B8] hover:text-[#E2E8F0]">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Drawer Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        
        {/* Status Score Widget */}
        <div className="dense-panel p-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] text-[#94A3B8] uppercase font-bold tracking-wider">Health Index Score</div>
            <div className="text-3xl font-extrabold text-[#F8FAFC] mt-0.5">{asset.health_score}%</div>
          </div>
          <div className="flex flex-col items-end">
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
              asset.health_status === 'critical' ? 'bg-red-950/50 text-red-400 border border-red-800' :
              asset.health_status === 'warning' ? 'bg-amber-950/50 text-amber-400 border border-amber-800' : 
              'bg-[#00D4B4]/10 text-[#00D4B4] border border-[#00D4B4]/30'
            }`}>
              {asset.health_status}
            </span>
            <span className="text-[10px] text-[#94A3B8] mt-1.5">Checked 1.2s ago</span>
          </div>
        </div>

        {/* Live Metrics Timeline Chart */}
        <div>
          <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wide mb-3 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-[#00D4B4]" /> System Metrics Timeline
          </h3>
          <div className="h-32 border border-[#1E2535] rounded bg-[#0F1117] p-3 flex flex-col justify-between relative">
            {/* Mock Chart Layout */}
            <div className="absolute inset-x-3 bottom-8 top-4 flex items-end justify-between">
              {[45, 62, 58, 70, 65, 80, 75, asset.health_score].map((val, idx) => (
                <div key={idx} className="flex-1 flex flex-col items-center gap-1 group">
                  <div 
                    className="w-[70%] bg-gradient-to-t from-[#1E2535] to-[#00D4B4] rounded-t transition-all duration-300"
                    style={{ height: `${val}%` }}
                  ></div>
                  <span className="text-[9px] text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity absolute -top-1">{val}%</span>
                </div>
              ))}
            </div>
            <div className="w-full flex justify-between border-t border-[#1E2535] pt-1 text-[8px] text-[#94A3B8] mt-auto">
              <span>-15m</span>
              <span>-10m</span>
              <span>-5m</span>
              <span>Now</span>
            </div>
          </div>
        </div>

        {/* Trace Waterfall Paths */}
        <div>
          <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wide mb-3 flex items-center gap-1.5">
            <Network className="w-3.5 h-3.5 text-[#00D4B4]" /> Trace Waterfall (Tempo OTLP)
          </h3>
          <div className="space-y-1.5">
            <div className="dense-panel p-2.5 text-xs flex flex-col gap-1.5 bg-[#0F1117]/30">
              <div className="flex justify-between font-semibold">
                <span className="mono">HTTP GET /api/v1/auth</span>
                <span className="text-[#00D4B4] mono">142ms</span>
              </div>
              <div className="w-full bg-[#1E2535] h-2.5 rounded overflow-hidden flex">
                <div className="bg-[#00D4B4] h-full" style={{ width: '45%' }}></div>
                <div className="bg-teal-600 h-full" style={{ width: '30%', marginLeft: '2px' }}></div>
                <div className="bg-amber-600 h-full" style={{ width: '23%', marginLeft: '2px' }}></div>
              </div>
              <div className="flex justify-between text-[9px] text-[#94A3B8]">
                <span>auth-service (64ms)</span>
                <span>billing-db (42ms)</span>
                <span>redis-cache (32ms)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Open Security CVE Data */}
        <div>
          <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wide mb-3 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" /> Active Security Vulnerabilities
          </h3>
          <div className="space-y-2">
            {cves.map((cve) => (
              <div key={cve.id} className="dense-panel p-3 flex items-start gap-2.5 bg-amber-950/10 border-amber-900/40">
                <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-950 text-amber-400 border border-amber-800 uppercase">
                  {cve.severity}
                </span>
                <div>
                  <div className="text-xs font-bold text-[#F8FAFC] mono">{cve.id}</div>
                  <div className="text-[10px] text-[#94A3B8] mt-0.5">{cve.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active On-Call Runbooks */}
        <div>
          <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wide mb-3 flex items-center gap-1.5">
            <ListCollapse className="w-3.5 h-3.5 text-[#00D4B4]" /> On-Call Recovery Runbook
          </h3>
          <div className="dense-panel p-3.5 space-y-2.5 bg-slate-900/20 text-xs">
            <div className="font-semibold text-slate-300">Escalation path: Tier-1 SRE &rarr; Platform Eng</div>
            <ol className="list-decimal list-inside space-y-1.5 text-[#94A3B8] pl-1">
              <li>Check telemetry logs using query compiler</li>
              <li>Verify PostgreSQL connections count in dashboard</li>
              <li>If CPU &gt; 90%, execute redeployment sync via GitOps</li>
            </ol>
          </div>
        </div>

      </div>
    </div>
  );
};
