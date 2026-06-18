-- +goose Up
-- SQL in this section is executed when the migration is applied.

CREATE TABLE IF NOT EXISTS assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    external_id VARCHAR(255) NOT NULL,
    source_system VARCHAR(100) NOT NULL CHECK (source_system IN ('kubernetes', 'docker', 'agent', 'aws')),
    type VARCHAR(100) NOT NULL CHECK (type IN ('server', 'k8s_pod', 'microservice', 'database')),
    labels JSONB NOT NULL DEFAULT '{}'::jsonb,
    health_status VARCHAR(50) NOT NULL DEFAULT 'healthy' CHECK (health_status IN ('healthy', 'warning', 'critical')),
    health_score INT NOT NULL DEFAULT 100 CHECK (health_score >= 0 AND health_score <= 100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_tenant_source_external UNIQUE(tenant_id, source_system, external_id)
);

CREATE INDEX IF NOT EXISTS idx_assets_labels ON assets USING gin (labels);
CREATE INDEX IF NOT EXISTS idx_assets_tenant_id ON assets(tenant_id);

CREATE TABLE IF NOT EXISTS asset_dependencies (
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    parent_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    child_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    dependency_type VARCHAR(100) DEFAULT 'calls',
    PRIMARY KEY (tenant_id, parent_id, child_id),
    CHECK (parent_id <> child_id)
);

CREATE INDEX IF NOT EXISTS idx_asset_dependencies_parent ON asset_dependencies(parent_id);
CREATE INDEX IF NOT EXISTS idx_asset_dependencies_child ON asset_dependencies(child_id);

-- +goose Down
-- SQL in this section is executed when the migration is rolled back.
DROP TABLE IF EXISTS asset_dependencies;
DROP INDEX IF EXISTS idx_assets_labels;
DROP INDEX IF EXISTS idx_assets_tenant_id;
DROP TABLE IF EXISTS assets;
