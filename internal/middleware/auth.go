package middleware

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

type contextKey string

const TenantIDKey contextKey = "tenant_id"

// TokenClaims represents JWT claims expected from Keycloak
type TokenClaims struct {
	Sub      string `json:"sub"`
	Name     string `json:"name"`
	Email    string `json:"email"`
	TenantID string `json:"tenant_id"`
}

// GetTenantID retrieves the tenant_id from context
func GetTenantID(ctx context.Context) string {
	if val := ctx.Value(TenantIDKey); val != nil {
		if id, ok := val.(string); ok {
			return id
		}
	}
	return ""
}

// SetTenantID injects the tenant_id into context
func SetTenantID(ctx context.Context, tenantID string) context.Context {
	return context.WithValue(ctx, TenantIDKey, tenantID)
}

// KeycloakAuthMiddleware intercepts JWTs, decodes them, and forces multi-tenant bounds
func KeycloakAuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Authorization header is required"})
			return
		}

		parts := strings.Split(authHeader, " ")
		if len(parts) != 2 || strings.ToLower(parts[0]) != "bearer" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Authorization header must be Bearer <token>"})
			return
		}

		tokenStr := parts[1]
		claims, err := parseJWTWithoutVerify(tokenStr)
		if err != nil || claims.TenantID == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Invalid token or missing tenant_id"})
			return
		}

		// Inject tenant_id into both Gin context and standard Context
		c.Set(string(TenantIDKey), claims.TenantID)
		
		// Wrap request context
		reqCtx := SetTenantID(c.Request.Context(), claims.TenantID)
		c.Request = c.Request.WithContext(reqCtx)

		c.Next()
	}
}

// parseJWTWithoutVerify decodes the JWT claims payload without external signature checks (for demo/mock purposes)
// In a full production build, this would check signature against Keycloak JWKS public key.
func parseJWTWithoutVerify(token string) (*TokenClaims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, json.Unmarshal([]byte{}, &TokenClaims{})
	}

	payloadSegment := parts[1]
	// Fix base64 padding
	if l := len(payloadSegment) % 4; l > 0 {
		payloadSegment += strings.Repeat("=", 4-l)
	}

	payloadBytes, err := base64.URLEncoding.DecodeString(payloadSegment)
	if err != nil {
		return nil, err
	}

	var claims TokenClaims
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return nil, err
	}

	return &claims, nil
}
