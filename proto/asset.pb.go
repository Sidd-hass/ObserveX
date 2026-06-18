package proto

import (
	"context"

	"google.golang.org/grpc"
)

// Hand-rolled pb definitions matching proto/asset.proto for instant compilation without protoc install

type AssetPayload struct {
	Id           string            `json:"id,omitempty"`
	TenantId     string            `json:"tenant_id,omitempty"`
	ExternalId   string            `json:"external_id,omitempty"`
	SourceSystem string            `json:"source_system,omitempty"`
	Type         string            `json:"type,omitempty"`
	Labels       map[string]string `json:"labels,omitempty"`
	HealthStatus string            `json:"health_status,omitempty"`
	HealthScore  int32             `json:"health_score,omitempty"`
	Dependencies []string          `json:"dependencies,omitempty"`
}

type BulkUpsertRequest struct {
	Assets []*AssetPayload `json:"assets,omitempty"`
}

type BulkUpsertResponse struct {
	Count   int64  `json:"count,omitempty"`
	Success bool   `json:"success,omitempty"`
	Message string `json:"message,omitempty"`
}

// AssetServiceClient is the client API for AssetService service.
type AssetServiceClient interface {
	BulkUpsertAssets(ctx context.Context, opts ...grpc.CallOption) (AssetService_BulkUpsertAssetsClient, error)
}

type assetServiceClient struct {
	cc grpc.ClientConnInterface
}

func NewAssetServiceClient(cc grpc.ClientConnInterface) AssetServiceClient {
	return &assetServiceClient{cc}
}

type AssetService_BulkUpsertAssetsClient interface {
	Send(*BulkUpsertRequest) error
	CloseAndRecv() (*BulkUpsertResponse, error)
	grpc.ClientStream
}

type assetServiceBulkUpsertAssetsClient struct {
	grpc.ClientStream
}

func (x *assetServiceBulkUpsertAssetsClient) Send(m *BulkUpsertRequest) error {
	return x.ClientStream.SendMsg(m)
}

func (x *assetServiceBulkUpsertAssetsClient) CloseAndRecv() (*BulkUpsertResponse, error) {
	if err := x.ClientStream.CloseSend(); err != nil {
		return nil, err
	}
	m := new(BulkUpsertResponse)
	if err := x.ClientStream.RecvMsg(m); err != nil {
		return nil, err
	}
	return m, nil
}

func (c *assetServiceClient) BulkUpsertAssets(ctx context.Context, opts ...grpc.CallOption) (AssetService_BulkUpsertAssetsClient, error) {
	stream, err := c.cc.NewStream(ctx, &AssetService_ServiceDesc.Streams[0], "/proto.AssetService/BulkUpsertAssets", opts...)
	if err != nil {
		return nil, err
	}
	x := &assetServiceBulkUpsertAssetsClient{stream}
	return x, nil
}

// AssetServiceServer is the server API for AssetService service.
type AssetServiceServer interface {
	BulkUpsertAssets(AssetService_BulkUpsertAssetsServer) error
}

type AssetService_BulkUpsertAssetsServer interface {
	SendAndClose(*BulkUpsertResponse) error
	Recv() (*BulkUpsertRequest, error)
	grpc.ServerStream
}

type assetServiceBulkUpsertAssetsServer struct {
	grpc.ServerStream
}

func (x *assetServiceBulkUpsertAssetsServer) SendAndClose(m *BulkUpsertResponse) error {
	return x.ServerStream.SendMsg(m)
}

func (x *assetServiceBulkUpsertAssetsServer) Recv() (*BulkUpsertRequest, error) {
	m := new(BulkUpsertRequest)
	if err := x.ServerStream.RecvMsg(m); err != nil {
		return nil, err
	}
	return m, nil
}

func _AssetService_BulkUpsertAssets_Handler(srv interface{}, stream grpc.ServerStream) error {
	return srv.(AssetServiceServer).BulkUpsertAssets(&assetServiceBulkUpsertAssetsServer{stream})
}

var AssetService_ServiceDesc = grpc.ServiceDesc{
	ServiceName: "proto.AssetService",
	HandlerType: (*AssetServiceServer)(nil),
	Methods:     []grpc.MethodDesc{},
	Streams: []grpc.StreamDesc{
		{
			StreamName:    "BulkUpsertAssets",
			Handler:       _AssetService_BulkUpsertAssets_Handler,
			ClientStreams: true,
		},
	},
	Metadata: "proto/asset.proto",
}
