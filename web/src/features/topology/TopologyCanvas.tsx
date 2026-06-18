import React, { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { useWebSocket } from '../../context/WebSocketContext';
import type { AssetData } from '../../context/WebSocketContext';

interface TopologyCanvasProps {
  onSelectAsset: (asset: AssetData) => void;
}

export const TopologyCanvas: React.FC<TopologyCanvasProps> = ({ onSelectAsset }) => {
  const { assets } = useWebSocket();

  // Map assets into nodes and edges for Apache ECharts Force-directed graph
  const chartOption = useMemo(() => {
    // Select top 15 assets to present a clean, digestible topology layout
    const primaryAssets = assets.slice(0, 18);

    const nodes = primaryAssets.map((asset) => {
      let color = '#00D4B4'; // Teal - healthy
      if (asset.health_status === 'critical') {
        color = '#EF4444'; // Red
      } else if (asset.health_status === 'warning') {
        color = '#F59E0B'; // Amber
      }

      let symbolSize = 18;
      if (asset.type === 'database') symbolSize = 25;
      else if (asset.type === 'microservice') symbolSize = 22;

      return {
        id: asset.id,
        name: asset.external_id,
        symbolSize: symbolSize,
        value: asset.health_score,
        itemStyle: {
          color: color,
          borderColor: '#1E2535',
          borderWidth: 1.5,
          shadowColor: color,
          shadowBlur: 8,
        },
        label: {
          show: true,
          position: 'right',
          color: '#E2E8F0',
          fontSize: 10,
          fontFamily: 'JetBrains Mono',
        },
      };
    });

    // Define structural dependency edges (parent -> child links)
    const links: { source: string; target: string; lineStyle?: any }[] = [];

    // Seed relationship logic
    primaryAssets.forEach((asset, idx) => {
      // Connect gateway to auth-service and kafka
      if (asset.external_id === 'gateway-api') {
        links.push({ source: '1', target: '2' }); // gateway -> auth
        links.push({ source: '1', target: '4' }); // gateway -> kafka
      }
      // Connect auth to database
      if (asset.external_id === 'auth-service') {
        links.push({ source: '2', target: '3' }); // auth -> database
      }

      // Chain other generated nodes for a realistic graph structure
      if (idx >= 4) {
        const targetParent = String((idx % 3) + 1); // Connect to gateway, auth, or database
        links.push({
          source: targetParent,
          target: asset.id,
          lineStyle: {
            type: idx % 2 === 0 ? 'solid' : 'dashed',
          },
        });
      }
    });

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: '#161B27',
        borderColor: '#1E2535',
        textStyle: {
          color: '#E2E8F0',
          fontSize: 11,
          fontFamily: 'Outfit',
        },
        formatter: (params: any) => {
          if (params.dataType === 'node') {
            return `
              <div style="padding: 4px;">
                <strong style="color: #F8FAFC">${params.name}</strong><br/>
                <span style="font-size: 10px; color: #94A3B8">Health Score: <strong>${params.value}%</strong></span>
              </div>
            `;
          }
          return `Link: ${params.data.source} &rarr; ${params.data.target}`;
        },
      },
      series: [
        {
          type: 'graph',
          layout: 'force',
          data: nodes,
          links: links,
          roam: true, // Enable zooming/panning
          label: {
            show: true,
            position: 'bottom',
          },
          force: {
            repulsion: 180,
            edgeLength: 120,
            gravity: 0.08,
          },
          lineStyle: {
            color: '#1E2535',
            width: 1.5,
            curveness: 0.1,
          },
          emphasis: {
            focus: 'adjacency',
            lineStyle: {
              width: 3,
              color: '#00D4B4',
            },
          },
        },
      ],
    };
  }, [assets]);

  const onChartClick = (params: any) => {
    if (params.dataType === 'node') {
      const selectedId = params.data.id;
      const asset = assets.find((a) => a.id === selectedId);
      if (asset) {
        onSelectAsset(asset);
      }
    }
  };

  return (
    <div className="w-full h-full relative">
      {/* Legend Map */}
      <div className="absolute top-4 left-4 z-10 dense-panel p-2.5 bg-[#161B27]/80 flex flex-col gap-1.5 text-[10px] text-[#94A3B8]">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#00D4B4]"></span>
          <span>Healthy (Score 80-100)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]"></span>
          <span>Warning (Score 50-79)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] animate-pulse"></span>
          <span>Critical Failure (&lt; 50)</span>
        </div>
      </div>

      <ReactECharts
        option={chartOption}
        style={{ width: '100%', height: '100%' }}
        onEvents={{ click: onChartClick }}
      />
    </div>
  );
};
