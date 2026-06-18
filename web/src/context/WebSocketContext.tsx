import React, { createContext, useContext, useEffect, useState } from 'react';

export interface AssetData {
  id: string;
  external_id: string;
  source_system: 'kubernetes' | 'docker' | 'agent' | 'aws';
  type: 'server' | 'k8s_pod' | 'microservice' | 'database';
  labels: Record<string, string>;
  health_status: 'healthy' | 'warning' | 'critical';
  health_score: number;
  dependencies?: string[];
}

export interface IncidentData {
  id: string;
  title: string;
  state: 'Open' | 'Investigating' | 'Mitigated' | 'Resolved';
  severity: 'warning' | 'critical';
  created_at: string;
  related_logs: string[];
  recent_deployments: string[];
}

interface WebSocketContextType {
  assets: AssetData[];
  incidents: IncidentData[];
  setAssets: React.Dispatch<React.SetStateAction<AssetData[]>>;
  setIncidents: React.Dispatch<React.SetStateAction<IncidentData[]>>;
  activeLens: 'DevOps' | 'SRE' | 'Security';
  setActiveLens: (lens: 'DevOps' | 'SRE' | 'Security') => void;
  triggerMockAlert: () => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (!context) throw new Error('useWebSocket must be used within a WebSocketProvider');
  return context;
};

export const WebSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeLens, setActiveLens] = useState<'DevOps' | 'SRE' | 'Security'>('DevOps');
  const [assets, setAssets] = useState<AssetData[]>([]);
  const [incidents, setIncidents] = useState<IncidentData[]>([]);

  // Initialize with massive mock set for 60fps virtualization testing (1,000 items)
  useEffect(() => {
    const initialAssets: AssetData[] = [];
    // Key infrastructure nodes
    const coreNodes = [
      { id: '1', external_id: 'gateway-api', source_system: 'kubernetes', type: 'microservice', health_status: 'healthy', health_score: 98, labels: { app: 'gateway', env: 'production', tier: 'frontend' } },
      { id: '2', external_id: 'auth-service', source_system: 'kubernetes', type: 'microservice', health_status: 'healthy', health_score: 95, labels: { app: 'auth', env: 'production', tier: 'backend' } },
      { id: '3', external_id: 'billing-db', source_system: 'agent', type: 'database', health_status: 'healthy', health_score: 99, labels: { db: 'postgresql', env: 'production', tier: 'data' } },
      { id: '4', external_id: 'kafka-broker', source_system: 'aws', type: 'server', health_status: 'healthy', health_score: 92, labels: { msg: 'kafka', env: 'production', tier: 'infra' } },
    ] as AssetData[];

    initialAssets.push(...coreNodes);

    // Generate remaining 996 records to demonstrate high-density virtualized listing performance
    for (let i = 5; i <= 1000; i++) {
      const isCritical = i % 150 === 0;
      const isWarning = i % 70 === 0;
      let health_status: 'healthy' | 'warning' | 'critical' = 'healthy';
      let health_score = 90 + (i % 10);
      if (isCritical) {
        health_status = 'critical';
        health_score = 25 + (i % 15);
      } else if (isWarning) {
        health_status = 'warning';
        health_score = 65 + (i % 10);
      }

      const types: ('server' | 'k8s_pod' | 'microservice' | 'database')[] = ['server', 'k8s_pod', 'microservice', 'database'];
      const systems: ('kubernetes' | 'docker' | 'agent' | 'aws')[] = ['kubernetes', 'docker', 'agent', 'aws'];
      const appName = `srv-node-${i}`;

      initialAssets.push({
        id: String(i),
        external_id: appName,
        source_system: systems[i % 4],
        type: types[i % 4],
        health_status,
        health_score,
        labels: {
          app: appName,
          env: i % 3 === 0 ? 'production' : 'staging',
          tier: i % 2 === 0 ? 'backend' : 'worker',
          region: i % 5 === 0 ? 'us-west-2' : 'us-east-1',
        },
      });
    }

    setAssets(initialAssets);

    // Initial Incidents
    setIncidents([
      {
        id: 'inc-101',
        title: 'High CPU load on auth-service-pod',
        state: 'Investigating',
        severity: 'critical',
        created_at: new Date(Date.now() - 30 * 60000).toISOString(),
        related_logs: [
          'DBConnectionError: connection limit exceeded',
          'WARN: Response latency spiked to 4.2s for /login'
        ],
        recent_deployments: [
          'ArgoCD Sync: Commit sha e52bbfa (Deploy auth-service v1.4.2)'
        ]
      },
      {
        id: 'inc-102',
        title: 'Billing database disk queue threshold breached',
        state: 'Open',
        severity: 'warning',
        created_at: new Date(Date.now() - 5 * 60000).toISOString(),
        related_logs: [
          'I/O bottleneck detected on block dev sdb'
        ],
        recent_deployments: []
      }
    ]);
  }, []);

  // Simulating live network telemetry arrivals changing scores/health statuses over WS context
  useEffect(() => {
    const interval = setInterval(() => {
      setAssets((prev) =>
        prev.map((asset) => {
          // Alter scores of a few random assets slightly
          if (Math.random() > 0.85) {
            const shift = Math.floor(Math.random() * 5) - 2;
            let nextScore = Math.max(0, Math.min(100, asset.health_score + shift));
            
            // Boundary health conversion
            let nextStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
            if (nextScore < 50) nextStatus = 'critical';
            else if (nextScore < 80) nextStatus = 'warning';

            return { ...asset, health_score: nextScore, health_status: nextStatus };
          }
          return asset;
        })
      );
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  const triggerMockAlert = () => {
    // Generate new critical fire
    const id = `inc-${Date.now()}`;
    const newInc: IncidentData = {
      id,
      title: 'CRITICAL: Memory leak detected in gateway-api',
      state: 'Open',
      severity: 'critical',
      created_at: new Date().toISOString(),
      related_logs: [
        'FATAL: OOM killed process 1812',
        'Heap growth rate > 120MB/min'
      ],
      recent_deployments: [
        'ArgoCD Sync: Commit sha bbb415 (Deploy gateway v2.1.0)'
      ]
    };
    setIncidents((prev) => [newInc, ...prev]);

    // Force gateway-api asset status to Critical
    setAssets((prev) =>
      prev.map((a) => (a.external_id === 'gateway-api' ? { ...a, health_status: 'critical', health_score: 18 } : a))
    );
  };

  return (
    <WebSocketContext.Provider value={{ assets, incidents, setAssets, setIncidents, activeLens, setActiveLens, triggerMockAlert }}>
      {children}
    </WebSocketContext.Provider>
  );
};
