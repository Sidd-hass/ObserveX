import React, { useMemo, useState, useRef } from 'react';
import { useWebSocket } from '../../context/WebSocketContext';
import type { AssetData } from '../../context/WebSocketContext';
import { useVirtualizer } from '@tanstack/react-virtual';
import { 
  useReactTable, 
  getCoreRowModel, 
  flexRender, 
  createColumnHelper 
} from '@tanstack/react-table';
import { Server, Filter } from 'lucide-react';

interface AssetInventoryProps {
  onSelectAsset: (asset: AssetData) => void;
}

export const AssetInventory: React.FC<AssetInventoryProps> = ({ onSelectAsset }) => {
  const { assets } = useWebSocket();
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterEnv, setFilterEnv] = useState<string>('all');
  const [searchLabel, setSearchLabel] = useState<string>('');

  // 1. Process local filters over the asset dataset
  const filteredData = useMemo(() => {
    return assets.filter(asset => {
      if (filterType !== 'all' && asset.type !== filterType) return false;
      if (filterStatus !== 'all' && asset.health_status !== filterStatus) return false;
      if (filterEnv !== 'all' && asset.labels.env !== filterEnv) return false;
      if (searchLabel.trim() !== '') {
        const parts = searchLabel.split('=');
        if (parts.length === 2) {
          const [k, v] = parts;
          if (asset.labels[k.trim()] !== v.trim()) return false;
        } else {
          // General match on labels keys or values
          const query = searchLabel.toLowerCase();
          const matches = Object.entries(asset.labels).some(
            ([k, val]) => k.toLowerCase().includes(query) || val.toLowerCase().includes(query)
          );
          if (!matches) return false;
        }
      }
      return true;
    });
  }, [assets, filterType, filterStatus, filterEnv, searchLabel]);

  // 2. Define columns via TanStack column helper
  const columnHelper = createColumnHelper<AssetData>();
  const columns = useMemo(() => [
    columnHelper.accessor('external_id', {
      header: 'Asset Identifier',
      cell: info => (
        <div className="flex items-center gap-2">
          <Server className="w-3.5 h-3.5 text-[#94A3B8]" />
          <span className="font-semibold text-slate-200">{info.getValue()}</span>
        </div>
      ),
      size: 200,
    }),
    columnHelper.accessor('source_system', {
      header: 'Source',
      cell: info => <span className="mono text-[11px] px-1.5 py-0.5 rounded bg-[#0F1117] text-[#94A3B8] border border-[#1E2535]">{info.getValue()}</span>,
      size: 100,
    }),
    columnHelper.accessor('type', {
      header: 'Type',
      cell: info => <span className="text-slate-300 capitalize text-xs">{info.getValue().replace('_', ' ')}</span>,
      size: 120,
    }),
    columnHelper.accessor('health_score', {
      header: 'Health Score',
      cell: info => {
        const val = info.getValue();
        return (
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-[#1E2535] h-1.5 rounded overflow-hidden max-w-[80px]">
              <div 
                className={`h-full ${
                  val < 50 ? 'bg-[#EF4444]' :
                  val < 80 ? 'bg-[#F59E0B]' : 'bg-[#00D4B4]'
                }`}
                style={{ width: `${val}%` }}
              ></div>
            </div>
            <span className="mono text-xs font-bold text-slate-300">{val}%</span>
          </div>
        );
      },
      size: 150,
    }),
    columnHelper.accessor('health_status', {
      header: 'Status',
      cell: info => {
        const status = info.getValue();
        return (
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase ${
            status === 'critical' ? 'text-[#EF4444]' :
            status === 'warning' ? 'text-[#F59E0B]' : 'text-[#00D4B4]'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              status === 'critical' ? 'bg-[#EF4444] animate-pulse' :
              status === 'warning' ? 'bg-[#F59E0B]' : 'bg-[#00D4B4]'
            }`}></span>
            {status}
          </span>
        );
      },
      size: 100,
    }),
    columnHelper.accessor('labels', {
      header: 'Tags & Metadata',
      cell: info => {
        const labels = info.getValue();
        return (
          <div className="flex flex-wrap gap-1 max-w-[400px] overflow-hidden truncate">
            {Object.entries(labels).slice(0, 3).map(([k, v]) => (
              <span key={k} className="text-[10px] bg-[#1E2535]/40 text-[#94A3B8] px-1.5 py-0.5 rounded border border-[#1E2535]">
                {k}:{v}
              </span>
            ))}
            {Object.keys(labels).length > 3 && (
              <span className="text-[9px] text-[#94A3B8] font-bold">+ {Object.keys(labels).length - 3}</span>
            )}
          </div>
        );
      },
    }),
  ], []);

  // 3. React Table instance
  const table = useReactTable({
    data: filteredData,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const { rows } = table.getRowModel();
  const parentRef = useRef<HTMLDivElement>(null);

  // 4. Virtualizer instance for 60fps virtualization
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 36, // Dense row height
    overscan: 10,
  });

  return (
    <div className="flex flex-col h-full w-full bg-[#0F1117] p-4 space-y-3">
      {/* Filtering Toolbar */}
      <div className="dense-panel p-3 flex flex-wrap items-center justify-between gap-3 bg-[#161B27]/80">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-[#94A3B8] flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-[#00D4B4]" /> FILTER BY:
          </span>

          {/* Environment Filter */}
          <select 
            value={filterEnv}
            onChange={(e) => setFilterEnv(e.target.value)}
            className="bg-[#0F1117] border border-[#1E2535] rounded px-2.5 py-1 text-xs text-slate-300 outline-none focus:border-[#00D4B4]"
          >
            <option value="all">Environment (All)</option>
            <option value="production">Production</option>
            <option value="staging">Staging</option>
          </select>

          {/* Asset Type Filter */}
          <select 
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="bg-[#0F1117] border border-[#1E2535] rounded px-2.5 py-1 text-xs text-slate-300 outline-none focus:border-[#00D4B4]"
          >
            <option value="all">Type (All)</option>
            <option value="microservice">Microservices</option>
            <option value="k8s_pod">K8s Pods</option>
            <option value="database">Databases</option>
            <option value="server">Servers</option>
          </select>

          {/* Health Status Filter */}
          <select 
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-[#0F1117] border border-[#1E2535] rounded px-2.5 py-1 text-xs text-slate-300 outline-none focus:border-[#00D4B4]"
          >
            <option value="all">Health (All)</option>
            <option value="healthy">Healthy</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>

          {/* Dynamic Label Tag Searcher */}
          <input
            type="text"
            placeholder="Search tags (e.g. tier=backend)..."
            value={searchLabel}
            onChange={(e) => setSearchLabel(e.target.value)}
            className="bg-[#0F1117] border border-[#1E2535] rounded px-3 py-1 text-xs text-slate-300 outline-none focus:border-[#00D4B4] w-56"
          />
        </div>

        {/* Counter */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] mono text-[#94A3B8]">
            Showing <strong className="text-[#00D4B4]">{filteredData.length}</strong> / {assets.length} Assets
          </span>
        </div>
      </div>

      {/* High-density Grid Virtualized Container */}
      <div className="dense-panel flex-1 overflow-hidden flex flex-col bg-[#161B27]/40">
        <div className="w-full overflow-x-auto">
          {/* Table Header */}
          <table className="w-full text-left border-collapse text-xs table-fixed">
            <thead>
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id} className="border-b border-[#1E2535] bg-[#161B27]">
                  {headerGroup.headers.map(header => (
                    <th 
                      key={header.id} 
                      className="p-3 text-[10px] uppercase tracking-wider font-semibold text-[#94A3B8]"
                      style={{ width: header.column.columnDef.size }}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
          </table>
        </div>

        {/* Scroll container */}
        <div ref={parentRef} className="flex-1 overflow-y-auto w-full">
          <div 
            className="w-full relative"
            style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
          >
            <table className="w-full text-left border-collapse text-xs table-fixed">
              <tbody>
                {rowVirtualizer.getVirtualItems().map(virtualRow => {
                  const row = rows[virtualRow.index];
                  const asset = row.original;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onSelectAsset(asset)}
                      className="absolute w-full border-b border-[#1E2535]/50 hover:bg-[#1E2535]/30 cursor-pointer transition-colors flex"
                      style={{
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      {row.getVisibleCells().map(cell => (
                        <td 
                          key={cell.id} 
                          className="p-2.5 overflow-hidden text-ellipsis whitespace-nowrap self-center"
                          style={{ width: cell.column.columnDef.size }}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
