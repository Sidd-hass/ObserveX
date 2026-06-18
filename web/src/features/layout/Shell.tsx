import React, { useState, useEffect, useRef } from 'react';
import { useWebSocket } from '../../context/WebSocketContext';
import { 
  Terminal, ShieldAlert, Cpu, Search, HardDrive, 
  Workflow, Network, AlertOctagon, Activity, Settings, HelpCircle, Power
} from 'lucide-react';

interface ShellProps {
  children: React.ReactNode;
  onSearchSelect: (assetId: string) => void;
}

export const Shell: React.FC<ShellProps> = ({ children, onSearchSelect }) => {
  const { activeLens, setActiveLens, assets, incidents, triggerMockAlert } = useWebSocket();
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Command palette key listeners (Ctrl+K or Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setCmdPaletteOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setCmdPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (cmdPaletteOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [cmdPaletteOpen]);

  // Filter items in command palette
  const filteredAssets = searchQuery.trim() === '' 
    ? assets.slice(0, 5) 
    : assets.filter(a => a.external_id.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 7);

  // Generate sparkline values for search insight
  const getSparklinePath = (id: string) => {
    const seed = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const points = [];
    for (let i = 0; i < 6; i++) {
      const x = i * 8;
      const y = 14 - ((seed + i * 3) % 12);
      points.push(`${x},${y}`);
    }
    return `M ${points.join(' L ')}`;
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0F1117] text-[#E2E8F0]">
      {/* Sidebar surface */}
      <aside className="w-64 border-r border-[#1E2535] bg-[#161B27] flex flex-col justify-between shrink-0">
        <div>
          {/* Header Logo */}
          <div className="p-4 flex items-center gap-3 border-b border-[#1E2535]">
            <div className="w-8 h-8 rounded bg-gradient-to-tr from-[#00D4B4] to-[#1E2535] flex items-center justify-center font-bold text-[#0F1117] text-lg">
              A
            </div>
            <div>
              <div className="font-bold text-sm leading-tight text-[#F8FAFC]">PROJECT ATLAS</div>
              <div className="text-[10px] text-[#94A3B8] uppercase tracking-wider mono">Master Monolith</div>
            </div>
          </div>

          {/* Triple-Lens Switcher Workspace Workspace Selector */}
          <div className="p-3">
            <div className="text-[10px] text-[#94A3B8] font-semibold tracking-wider uppercase mb-2">Workspace Lens</div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0F1117] border border-[#1E2535] rounded-md">
              {(['DevOps', 'SRE', 'Security'] as const).map((lens) => (
                <button
                  key={lens}
                  onClick={() => setActiveLens(lens)}
                  className={`py-1 text-xs font-semibold rounded transition-all duration-150 ${
                    activeLens === lens 
                      ? 'bg-[#161B27] text-[#00D4B4] border border-[#1E2535] shadow-sm'
                      : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  {lens}
                </button>
              ))}
            </div>
          </div>

          {/* Navigation Links based on active lens */}
          <nav className="px-3 py-2 space-y-1">
            <div className="text-[10px] text-[#94A3B8] font-semibold tracking-wider uppercase px-2 mb-1">
              Views ({activeLens})
            </div>

            {activeLens === 'DevOps' && (
              <>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-md bg-[#1E2535] text-[#F8FAFC]">
                  <Workflow className="w-4 h-4 text-[#00D4B4]" /> Infrastructure Maps
                </div>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-[#1E2535]/50 rounded-md cursor-pointer">
                  <Cpu className="w-4 h-4" /> K8s Discoveries
                </div>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-[#1E2535]/50 rounded-md cursor-pointer">
                  <HardDrive className="w-4 h-4" /> System scrapers
                </div>
              </>
            )}

            {activeLens === 'SRE' && (
              <>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-md bg-[#1E2535] text-[#F8FAFC]">
                  <Activity className="w-4 h-4 text-[#00D4B4]" /> Telemetry Timelines
                </div>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-[#1E2535]/50 rounded-md cursor-pointer">
                  <Terminal className="w-4 h-4" /> AQL Query compiler
                </div>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-[#1E2535]/50 rounded-md cursor-pointer">
                  <ShieldAlert className="w-4 h-4" /> Live Incidents ({incidents.length})
                </div>
              </>
            )}

            {activeLens === 'Security' && (
              <>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-md bg-[#1E2535] text-[#F8FAFC]">
                  <AlertOctagon className="w-4 h-4 text-[#00D4B4]" /> Threat Matrices
                </div>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-[#1E2535]/50 rounded-md cursor-pointer">
                  <Network className="w-4 h-4" /> Audit log streams
                </div>
                <div className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#E2E8F0] hover:bg-[#1E2535]/50 rounded-md cursor-pointer">
                  <Settings className="w-4 h-4" /> Keycloak bounds
                </div>
              </>
            )}
          </nav>
        </div>

        {/* Bottom Panel controls */}
        <div className="p-4 border-t border-[#1E2535] space-y-3">
          <button 
            onClick={triggerMockAlert}
            className="w-full py-1.5 px-3 bg-red-950/40 hover:bg-red-900/40 border border-red-800/60 rounded text-[11px] font-bold text-red-400 tracking-wide transition-all"
          >
            Trigger simulated Alert
          </button>
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#00D4B4] animate-pulse"></span>
              Live Sync
            </span>
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 hover:text-[#E2E8F0] cursor-pointer" />
              <Power className="w-4 h-4 hover:text-[#E2E8F0] cursor-pointer" />
            </div>
          </div>
        </div>
      </aside>

      {/* Main viewport */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header toolbar */}
        <header className="h-14 border-b border-[#1E2535] bg-[#161B27] px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#0F1117] text-[#00D4B4] border border-[#1E2535] mono">
              v1.0.0
            </span>
            <h1 className="text-sm font-semibold text-[#F8FAFC]">
              Operational Console &mdash; <span className="text-[#00D4B4]">{activeLens} Lens</span>
            </h1>
          </div>

          {/* Search Trigger */}
          <button 
            onClick={() => setCmdPaletteOpen(true)}
            className="flex items-center gap-3 px-3 py-1.5 bg-[#0F1117] border border-[#1E2535] hover:border-[#00D4B4]/50 rounded-md text-xs text-[#94A3B8] transition-all cursor-pointer w-72"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="flex-1 text-left">Search resources...</span>
            <kbd className="px-1.5 py-0.5 bg-[#161B27] border border-[#1E2535] rounded text-[10px] mono">Ctrl+K</kbd>
          </button>
        </header>

        {/* View content */}
        <section className="flex-1 relative overflow-hidden bg-[#0F1117]">
          {children}
        </section>
      </main>

      {/* Global Command Palette Dropdown Modal */}
      {cmdPaletteOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex justify-center pt-24 animate-fade-in">
          <div className="dense-panel w-[550px] h-[380px] flex flex-col overflow-hidden border-[#00D4B4]/40">
            {/* Search Input */}
            <div className="p-3 border-b border-[#1E2535] flex items-center gap-3">
              <Search className="w-4 h-4 text-[#94A3B8]" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Search assets, logs, alert nodes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 bg-transparent border-0 outline-none text-sm text-[#F8FAFC]"
              />
              <button onClick={() => setCmdPaletteOpen(false)} className="text-xs text-[#94A3B8] hover:text-[#E2E8F0]">
                Esc
              </button>
            </div>

            {/* Query recommendations */}
            <div className="p-2 bg-[#0F1117]/80 text-[10px] text-[#94A3B8] border-b border-[#1E2535] px-4">
              Try AQL: <code className="mono text-[#00D4B4]">FROM asset("auth-service") FETCH metrics(cpu)</code>
            </div>

            {/* Results listing */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              <div className="text-[10px] text-[#94A3B8] font-bold uppercase px-3 py-1">Matched Assets</div>
              {filteredAssets.length === 0 ? (
                <div className="text-xs text-[#94A3B8] px-3 py-2 italic">No resources found</div>
              ) : (
                filteredAssets.map((asset) => (
                  <div
                    key={asset.id}
                    onClick={() => {
                      onSearchSelect(asset.id);
                      setCmdPaletteOpen(false);
                    }}
                    className="flex items-center justify-between p-2 hover:bg-[#1E2535] rounded-md cursor-pointer transition-all border border-transparent hover:border-[#1E2535]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-2 h-2 rounded-full ${
                        asset.health_status === 'critical' ? 'bg-[#EF4444]' :
                        asset.health_status === 'warning' ? 'bg-[#F59E0B]' : 'bg-[#00D4B4]'
                      }`}></span>
                      <div>
                        <div className="text-xs font-semibold text-[#F8FAFC]">{asset.external_id}</div>
                        <div className="text-[10px] text-[#94A3B8] mono">{asset.source_system} &bull; {asset.type}</div>
                      </div>
                    </div>
                    {/* Live Sparkline Metric Insight */}
                    <div className="flex items-center gap-3">
                      <svg className="w-12 h-4 overflow-visible" viewBox="0 0 40 15">
                        <path className="sparkline-svg" d={getSparklinePath(asset.id)} />
                      </svg>
                      <span className="text-xs font-bold mono text-[#E2E8F0]">{asset.health_score}%</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
