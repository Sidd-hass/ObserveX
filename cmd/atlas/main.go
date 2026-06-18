package main

import (
	"context"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"atlas-monitoring/internal/database"
	"atlas-monitoring/internal/engine/alert"
	"atlas-monitoring/internal/engine/discovery"
	"atlas-monitoring/internal/engine/query"
	"atlas-monitoring/internal/middleware"
	"atlas-monitoring/internal/telemetry"
	"atlas-monitoring/proto"

	"github.com/gin-gonic/gin"
	"github.com/spf13/viper"
	"go.uber.org/zap"
	"google.golang.org/grpc"
)

type grpcServer struct {
	proto.UnimplementedAssetServiceServer
	assetService *discovery.AssetService
}

func (s *grpcServer) BulkUpsertAssets(stream proto.AssetService_BulkUpsertAssetsServer) error {
	tenantID := "00000000-0000-0000-0000-000000000000" // Fallback
	for {
		req, err := stream.Recv()
		if err == io.EOF {
			return stream.SendAndClose(&proto.BulkUpsertResponse{
				Success: true,
				Message: "Stream processing finished successfully",
			})
		}
		if err != nil {
			return err
		}

		if len(req.Assets) > 0 && req.Assets[0].TenantId != "" {
			tenantID = req.Assets[0].TenantId
		}

		// Perform batch upsert
		count, err := s.assetService.BulkUpsert(context.Background(), tenantID, req.Assets)
		if err != nil {
			log.Printf("[gRPC Server] BulkUpsert failed: %v", err)
			return err
		}

		log.Printf("[gRPC Server] Successfully processed bulk upsert of %d assets for Tenant %s", count, tenantID)
	}
}

func main() {
	// 1. Setup Viper Configuration loading
	viper.SetConfigName("config")
	viper.SetConfigType("yaml")
	viper.AddConfigPath(".")
	viper.SetDefault("db.conn", "postgres://atlas_user:atlas_password@localhost:5432/atlas?sslmode=disable")
	viper.SetDefault("redis.addr", "localhost:6379")
	viper.SetDefault("nats.url", "nats://localhost:4222")
	viper.SetDefault("server.http_port", ":8081")
	viper.SetDefault("server.grpc_port", ":50051")

	if err := viper.ReadInConfig(); err != nil {
		log.Println("[Config] No config file found. Using default parameters.")
	}

	// 2. Initialize Zap Logger
	logger, _ := zap.NewProduction()
	defer logger.Sync()

	logger.Info("Starting Project Atlas Monolith coordinator...")

	// 3. Database Initializer (PostgreSQL pgx)
	dbConnStr := viper.GetString("db.conn")
	dbClient, err := database.NewDBClient(dbConnStr)
	if err != nil {
		logger.Warn("PostgreSQL offline or connection failed. Running with mock memory DB fallback.", zap.Error(err))
	}

	// 4. Initialize Core Internal Engines
	assetService := discovery.NewAssetService(dbClient)
	queryEngine := query.NewQueryEngine()
	alertCoordinator := alert.NewAlertCoordinator()
	telemetryPipeline := telemetry.NewTelemetryPipeline(viper.GetString("redis.addr"))

	// 5. Start Background Metrics Collection
	telemetry.StartMetricsCollector()

	// 6. Start HTTP Server using Gin
	r := gin.New()
	r.Use(gin.Recovery())

	// CORS Setup
	r.Use(func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization, accept, origin, Cache-Control, X-Requested-With")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS, GET, PUT, DELETE")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	})

	// Public Health metric scraping endpoint
	r.GET("/internal/metrics", telemetry.MetricsHandler())

	// REST API group protected by Keycloak auth middleware
	api := r.Group("/api/v1")
	
	// DEVELOPER BACKDOOR FOR BYPASSING KEYCLOAK (For API ease of testing)
	api.Use(func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" || !c.SetAccepted() {
			// Inject temporary dev tenant_id if no token is found for testing
			c.Set(string(middleware.TenantIDKey), "00000000-0000-0000-0000-000000000000")
			c.Next()
			return
		}
		middleware.KeycloakAuthMiddleware()(c)
	})

	api.POST("/telemetry", telemetryPipeline.GinIngestHandler())

	api.GET("/assets", func(c *gin.Context) {
		tenantID := c.GetString(string(middleware.TenantIDKey))
		keyword := c.Query("keyword")
		cursor := c.Query("cursor")
		
		assets, nextCursor, err := assetService.QueryAssets(c.Request.Context(), tenantID, keyword, nil, 20, cursor)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, gin.H{"assets": assets, "next_cursor": nextCursor})
	})

	api.GET("/assets/:id/graph", func(c *gin.Context) {
		tenantID := c.GetString(string(middleware.TenantIDKey))
		assetID := c.Param("id")
		graph, err := assetService.GetAssetGraph(c.Request.Context(), tenantID, assetID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, graph)
	})

	api.POST("/query", func(c *gin.Context) {
		tenantID := c.GetString(string(middleware.TenantIDKey))
		var body struct {
			Query string `json:"query"`
		}
		if err := c.ShouldBindJSON(&body); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		res, err := queryEngine.CompileAndExecute(c.Request.Context(), tenantID, body.Query)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, res)
	})

	api.GET("/incidents", func(c *gin.Context) {
		tenantID := c.GetString(string(middleware.TenantIDKey))
		c.JSON(http.StatusOK, alertCoordinator.GetIncidents(tenantID))
	})

	api.POST("/incidents/:id/state", func(c *gin.Context) {
		tenantID := c.GetString(string(middleware.TenantIDKey))
		incID := c.Param("id")
		var body struct {
			State string `json:"state"`
		}
		if err := c.ShouldBindJSON(&body); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}
		inc, err := alertCoordinator.UpdateIncidentState(tenantID, incID, body.State)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, inc)
	})

	httpServer := &http.Server{
		Addr:    viper.GetString("server.http_port"),
		Handler: r,
	}

	go func() {
		log.Printf("[Monolith API] Serving HTTP REST at %s", httpServer.Addr)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("HTTP serving failure: %v", err)
		}
	}()

	// 7. Start gRPC Server
	lis, err := net.Listen("tcp", viper.GetString("server.grpc_port"))
	if err != nil {
		log.Fatalf("failed to listen for gRPC: %v", err)
	}

	s := grpc.NewServer()
	proto.RegisterAssetServiceServer(s, &grpcServer{assetService: assetService})

	go func() {
		log.Printf("[Monolith gRPC] Serving gRPC channels at %s", viper.GetString("server.grpc_port"))
		if err := s.Serve(lis); err != nil {
			log.Fatalf("gRPC serving failure: %v", err)
		}
	}()

	// 8. Graceful Shutdown Coordinator
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit

	log.Println("[Monolith] Shutting down Atlas servers...")

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := httpServer.Shutdown(ctx); err != nil {
		log.Fatalf("HTTP server shutdown error: %v", err)
	}

	s.GracefulStop()

	if dbClient != nil {
		dbClient.Close()
	}

	log.Println("[Monolith] Complete graceful shutdown finished.")
}
