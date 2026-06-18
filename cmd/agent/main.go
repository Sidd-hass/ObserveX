package main

import (
	"context"
	"io"
	"log"
	"os"
	"time"

	"atlas-monitoring/proto"

	"github.com/shirou/gopsutil/v3/cpu"
	"github.com/shirou/gopsutil/v3/disk"
	"github.com/shirou/gopsutil/v3/mem"
	"github.com/shirou/gopsutil/v3/net"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

func main() {
	log.Println("[Agent] Starting Atlas Discovery Agent Daemon...")

	masterAddr := os.Getenv("ATLAS_MASTER_ADDR")
	if masterAddr == "" {
		masterAddr = "localhost:50051"
	}

	tenantID := os.Getenv("ATLAS_TENANT_ID")
	if tenantID == "" {
		tenantID = "00000000-0000-0000-0000-000000000000" // Default system tenant
	}

	hostname, _ := os.Hostname()
	if hostname == "" {
		hostname = "host-agent-daemon"
	}

	// Wait and connect to master gRPC coordinator
	var conn *grpc.ClientConn
	var err error
	for i := 0; i < 5; i++ {
		conn, err = grpc.Dial(masterAddr, grpc.WithTransportCredentials(insecure.NewCredentials()))
		if err == nil {
			break
		}
		log.Printf("[Agent] Coordinator offline (attempt %d/5), retrying in 3s...", i+1)
		time.Sleep(3 * time.Second)
	}

	if err != nil {
		log.Fatalf("[Agent] Failed to connect to coordinator: %v", err)
	}
	defer conn.Close()

	client := proto.NewAssetServiceClient(conn)
	stream, err := client.BulkUpsertAssets(context.Background())
	if err != nil {
		log.Fatalf("[Agent] Failed to open bi-directional stream: %v", err)
	}

	// Scraper loop
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()

	go func() {
		for {
			_, err := stream.Recv()
			if err == io.EOF {
				log.Println("[Agent] Stream closed by coordinator.")
				return
			}
			if err != nil {
				log.Printf("[Agent] Stream receive error: %v", err)
				return
			}
		}
	}()

	for range ticker.C {
		// 1. Scrape system parameters
		vMem, _ := mem.VirtualMemory()
		cpuPct, _ := cpu.Percent(time.Second, false)
		dUsage, _ := disk.Usage("/")
		nIOCounters, _ := net.IOCounters(false)

		var cpuVal float64
		if len(cpuPct) > 0 {
			cpuVal = cpuPct[0]
		}

		var memVal float64
		if vMem != nil {
			memVal = vMem.UsedPercent
		}

		var diskVal float64
		if dUsage != nil {
			diskVal = dUsage.UsedPercent
		}

		var rxBytes, txBytes int64
		if len(nIOCounters) > 0 {
			rxBytes = int64(nIOCounters[0].BytesRecv)
			txBytes = int64(nIOCounters[0].BytesSent)
		}

		// 2. Call OS-specific network dependencies
		deps, _ := GetNetworkDependencies()

		// 3. Construct asset representation
		healthScore := int32(100 - (cpuVal+memVal)/2.0)
		if healthScore < 0 {
			healthScore = 0
		}
		healthStatus := "healthy"
		if healthScore < 50 {
			healthStatus = "critical"
		} else if healthScore < 80 {
			healthStatus = "warning"
		}

		labels := map[string]string{
			"hostname":    hostname,
			"os":          os.Getenv("OS"),
			"cpu_usage":   time.Duration(cpuVal).String(),
			"memory_used": time.Duration(memVal).String(),
			"disk_used":   time.Duration(diskVal).String(),
			"net_rx":      time.Duration(rxBytes).String(),
			"net_tx":      time.Duration(txBytes).String(),
		}

		payload := &proto.AssetPayload{
			Id:           "agent-id-" + hostname,
			TenantId:     tenantID,
			ExternalId:   "agent-external-" + hostname,
			SourceSystem: "agent",
			Type:         "server",
			Labels:       labels,
			HealthStatus: healthStatus,
			HealthScore:  healthScore,
			Dependencies: deps,
		}

		log.Printf("[Agent] Streaming state update for %s (Health: %d%% - %s)", hostname, healthScore, healthStatus)

		err = stream.Send(&proto.BulkUpsertRequest{
			Assets: []*proto.AssetPayload{payload},
		})
		if err != nil {
			log.Printf("[Agent] Failed to send state update: %v", err)
		}
	}
}
