package discovery

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"atlas-monitoring/internal/database"
	"atlas-monitoring/proto"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Asset struct {
	ID           string            `json:"id"`
	TenantID     string            `json:"tenant_id"`
	ExternalID   string            `json:"external_id"`
	SourceSystem string            `json:"source_system"`
	Type         string            `json:"type"`
	Labels       map[string]string `json:"labels"`
	HealthStatus string            `json:"health_status"`
	HealthScore  int               `json:"health_score"`
	CreatedAt    time.Time         `json:"created_at"`
	UpdatedAt    time.Time         `json:"updated_at"`
}

type DependencyGraph struct {
	Asset        *Asset   `json:"asset"`
	Dependencies []*Asset `json:"dependencies"` // What this asset depends on
	DependedOnBy []*Asset `json:"depended_on_by"` // What depends on this asset
}

type AssetService struct {
	db *database.DBClient
}

func NewAssetService(db *database.DBClient) *AssetService {
	return &AssetService{db: db}
}

// BulkUpsert resolves batch insertion idempotently with pgx batches
func (s *AssetService) BulkUpsert(ctx context.Context, tenantID string, payloads []*proto.AssetPayload) (int64, error) {
	if len(payloads) == 0 {
		return 0, nil
	}

	tx, err := s.db.Pool.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	batch := &pgx.Batch{}

	// Step 1: Upsert all assets
	for _, p := range payloads {
		id := p.Id
		if id == "" {
			id = uuid.New().String()
		}

		labelsJSON, err := json.Marshal(p.Labels)
		if err != nil {
			labelsJSON = []byte("{}")
		}

		query := `
			INSERT INTO assets (id, tenant_id, external_id, source_system, type, labels, health_status, health_score, updated_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
			ON CONFLICT (tenant_id, source_system, external_id) DO UPDATE SET
				labels = EXCLUDED.labels,
				health_status = EXCLUDED.health_status,
				health_score = EXCLUDED.health_score,
				updated_at = NOW()
			RETURNING id
		`
		batch.Queue(query, id, tenantID, p.ExternalId, p.SourceSystem, p.Type, labelsJSON, p.HealthStatus, p.HealthScore)
	}

	results := tx.SendBatch(ctx, batch)
	var upsertedIDs []string
	for i := 0; i < len(payloads); i++ {
		var id string
		if err := results.QueryRow().Scan(&id); err != nil {
			results.Close()
			return 0, fmt.Errorf("failed to execute batch upsert row %d: %w", i, err)
		}
		upsertedIDs = append(upsertedIDs, id)
	}
	results.Close()

	// Step 2: Write dependencies
	depBatch := &pgx.Batch{}
	for i, p := range payloads {
		parentID := upsertedIDs[i]
		if len(p.Dependencies) > 0 {
			// Clear old dependencies
			depBatch.Queue("DELETE FROM asset_dependencies WHERE tenant_id = $1 AND parent_id = $2", tenantID, parentID)
			
			for _, depExtID := range p.Dependencies {
				// We map dependent assets by external_id
				depBatch.Queue(`
					INSERT INTO asset_dependencies (tenant_id, parent_id, child_id, dependency_type)
					SELECT $1, $2, id, 'calls' FROM assets 
					WHERE tenant_id = $1 AND external_id = $3
					ON CONFLICT DO NOTHING
				`, tenantID, parentID, depExtID)
			}
		}
	}

	if depBatch.Len() > 0 {
		depResults := tx.SendBatch(ctx, depBatch)
		if err := depResults.Close(); err != nil {
			return 0, fmt.Errorf("failed to write dependencies batch: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return 0, fmt.Errorf("failed to commit txn: %w", err)
	}

	return int64(len(payloads)), nil
}

// GetAssetGraph performs recursive CTE dependency routing maps
func (s *AssetService) GetAssetGraph(ctx context.Context, tenantID string, assetID string) (*DependencyGraph, error) {
	// First fetch the asset itself
	var asset Asset
	var labelsBytes []byte
	err := s.db.Pool.QueryRow(ctx, `
		SELECT id, tenant_id, external_id, source_system, type, labels, health_status, health_score, created_at, updated_at
		FROM assets WHERE tenant_id = $1 AND id = $2
	`, tenantID, assetID).Scan(
		&asset.ID, &asset.TenantID, &asset.ExternalID, &asset.SourceSystem, &asset.Type, &labelsBytes,
		&asset.HealthStatus, &asset.HealthScore, &asset.CreatedAt, &asset.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("asset not found: %w", err)
	}
	json.Unmarshal(labelsBytes, &asset.Labels)

	// Fetch dependencies (downstream) recursively using CTE
	// We want dependencies, meaning assets that THIS asset depends on (where it is parent)
	depQuery := `
		WITH RECURSIVE downstream AS (
			SELECT child_id, parent_id, 1 as depth
			FROM asset_dependencies
			WHERE tenant_id = $1 AND parent_id = $2
			UNION ALL
			SELECT ad.child_id, ad.parent_id, ds.depth + 1
			FROM asset_dependencies ad
			INNER JOIN downstream ds ON ad.parent_id = ds.child_id
			WHERE ad.tenant_id = $1 AND ds.depth < 5
		)
		SELECT DISTINCT a.id, a.tenant_id, a.external_id, a.source_system, a.type, a.labels, a.health_status, a.health_score, a.created_at, a.updated_at
		FROM assets a
		INNER JOIN downstream d ON a.id = d.child_id
		WHERE a.tenant_id = $1
	`
	rows, err := s.db.Pool.Query(ctx, depQuery, tenantID, assetID)
	if err != nil {
		return nil, fmt.Errorf("failed to query downstream dependencies: %w", err)
	}
	defer rows.Close()

	var dependencies []*Asset
	for rows.Next() {
		var a Asset
		var lbls []byte
		if err := rows.Scan(&a.ID, &a.TenantID, &a.ExternalID, &a.SourceSystem, &a.Type, &lbls, &a.HealthStatus, &a.HealthScore, &a.CreatedAt, &a.UpdatedAt); err == nil {
			json.Unmarshal(lbls, &a.Labels)
			dependencies = append(dependencies, &a)
		}
	}

	// Fetch depended_on_by (upstream) recursively using CTE
	depByQuery := `
		WITH RECURSIVE upstream AS (
			SELECT parent_id, child_id, 1 as depth
			FROM asset_dependencies
			WHERE tenant_id = $1 AND child_id = $2
			UNION ALL
			SELECT ad.parent_id, ad.child_id, us.depth + 1
			FROM asset_dependencies ad
			INNER JOIN upstream us ON ad.child_id = us.parent_id
			WHERE ad.tenant_id = $1 AND us.depth < 5
		)
		SELECT DISTINCT a.id, a.tenant_id, a.external_id, a.source_system, a.type, a.labels, a.health_status, a.health_score, a.created_at, a.updated_at
		FROM assets a
		INNER JOIN upstream u ON a.id = u.parent_id
		WHERE a.tenant_id = $1
	`
	rowsBy, err := s.db.Pool.Query(ctx, depByQuery, tenantID, assetID)
	if err != nil {
		return nil, fmt.Errorf("failed to query upstream dependencies: %w", err)
	}
	defer rowsBy.Close()

	var dependedOnBy []*Asset
	for rowsBy.Next() {
		var a Asset
		var lbls []byte
		if err := rowsBy.Scan(&a.ID, &a.TenantID, &a.ExternalID, &a.SourceSystem, &a.Type, &lbls, &a.HealthStatus, &a.HealthScore, &a.CreatedAt, &a.UpdatedAt); err == nil {
			json.Unmarshal(lbls, &a.Labels)
			dependedOnBy = append(dependedOnBy, &a)
		}
	}

	return &DependencyGraph{
		Asset:        &asset,
		Dependencies: dependencies,
		DependedOnBy: dependedOnBy,
	}, nil
}

// QueryAssets handles server-side filtering, keyword matching, and JSONB queries
func (s *AssetService) QueryAssets(ctx context.Context, tenantID string, keyword string, labels map[string]string, limit int, cursor string) ([]*Asset, string, error) {
	var rows pgx.Rows
	var err error

	labelsJSON, _ := json.Marshal(labels)

	baseQuery := `
		SELECT id, tenant_id, external_id, source_system, type, labels, health_status, health_score, created_at, updated_at
		FROM assets
		WHERE tenant_id = $1
	`
	params := []interface{}{tenantID}
	paramCounter := 2

	if keyword != "" {
		baseQuery += fmt.Sprintf(" AND (external_id ILIKE $%d OR source_system ILIKE $%d OR type ILIKE $%d)", paramCounter, paramCounter, paramCounter)
		params = append(params, "%"+keyword+"%")
		paramCounter++
	}

	if len(labels) > 0 {
		baseQuery += fmt.Sprintf(" AND labels @> $%d", paramCounter)
		params = append(params, labelsJSON)
		paramCounter++
	}

	if cursor != "" {
		baseQuery += fmt.Sprintf(" AND id > $%d", paramCounter)
		params = append(params, cursor)
		paramCounter++
	}

	baseQuery += fmt.Sprintf(" ORDER BY id LIMIT $%d", paramCounter)
	params = append(params, limit)

	rows, err = s.db.Pool.Query(ctx, baseQuery, params...)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()

	var assets []*Asset
	var lastID string
	for rows.Next() {
		var a Asset
		var lbls []byte
		if err := rows.Scan(&a.ID, &a.TenantID, &a.ExternalID, &a.SourceSystem, &a.Type, &lbls, &a.HealthStatus, &a.HealthScore, &a.CreatedAt, &a.UpdatedAt); err != nil {
			return nil, "", err
		}
		json.Unmarshal(lbls, &a.Labels)
		assets = append(assets, &a)
		lastID = a.ID
	}

	nextCursor := ""
	if len(assets) == limit {
		nextCursor = lastID
	}

	return assets, nextCursor, nil
}
