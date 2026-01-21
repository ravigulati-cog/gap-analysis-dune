import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { NodeDefinition, Asset, Timeseries } from "@cognite/sdk";

interface NodeDetailsProps {
  node: NodeDefinition | Asset | Timeseries | null;
  connectedNodeIds: Set<string>;
}

export function NodeDetails({ node, connectedNodeIds }: NodeDetailsProps) {
  if (!node) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
          <CardDescription>Click on a node, asset, or time series to see details</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  // Check if it's a NodeDefinition
  if ('space' in node && 'externalId' in node && 'version' in node) {
    const nodeDef = node as NodeDefinition;
    const nodeId = `${nodeDef.space}:${nodeDef.externalId}`;
    const isConnected = connectedNodeIds.has(nodeId);

    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Node Details</span>
            <Badge variant={isConnected ? "default" : "destructive"}>
              {isConnected ? "Connected" : "Isolated"}
            </Badge>
          </CardTitle>
          <CardDescription>{nodeDef.externalId}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="text-sm font-medium text-muted-foreground">
              External ID
            </div>
            <div className="text-sm">{nodeDef.externalId}</div>
          </div>
          <div>
            <div className="text-sm font-medium text-muted-foreground">Space</div>
            <div className="text-sm">{nodeDef.space}</div>
          </div>
          {nodeDef.type && (
            <div>
              <div className="text-sm font-medium text-muted-foreground">Type</div>
              <div className="text-sm">
                {nodeDef.type.space}:{nodeDef.type.externalId}
              </div>
            </div>
          )}
          <div>
            <div className="text-sm font-medium text-muted-foreground">Version</div>
            <div className="text-sm">{nodeDef.version}</div>
          </div>
          {nodeDef.properties && Object.keys(nodeDef.properties).length > 0 && (
            <div>
              <div className="text-sm font-medium text-muted-foreground">
                Properties
              </div>
              <div className="mt-2 space-y-1">
                {Object.entries(nodeDef.properties).map(([key, value]) => (
                  <div key={key} className="text-xs">
                    <span className="font-medium">{key}:</span>{" "}
                    <span className="text-muted-foreground">
                      {JSON.stringify(value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // Check if it's an Asset
  if ('id' in node && 'name' in node) {
    const asset = node as Asset;
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Asset Details</span>
            <Badge variant="default" className="bg-blue-100 text-blue-800">
              Asset
            </Badge>
          </CardTitle>
          <CardDescription>{asset.name || asset.externalId || `Asset ${asset.id}`}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="text-sm font-medium text-muted-foreground">ID</div>
            <div className="text-sm">{asset.id}</div>
          </div>
          {asset.externalId && (
            <div>
              <div className="text-sm font-medium text-muted-foreground">External ID</div>
              <div className="text-sm">{asset.externalId}</div>
            </div>
          )}
          {asset.name && (
            <div>
              <div className="text-sm font-medium text-muted-foreground">Name</div>
              <div className="text-sm">{asset.name}</div>
            </div>
          )}
          {asset.description && (
            <div>
              <div className="text-sm font-medium text-muted-foreground">Description</div>
              <div className="text-sm">{asset.description}</div>
            </div>
          )}
          {asset.parentId && (
            <div>
              <div className="text-sm font-medium text-muted-foreground">Parent ID</div>
              <div className="text-sm">{asset.parentId}</div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // It's a Timeseries
  const timeseries = node as Timeseries;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Time Series Details</span>
          <Badge variant="default" className="bg-orange-100 text-orange-800">
            Time Series
          </Badge>
        </CardTitle>
        <CardDescription>{timeseries.name || timeseries.externalId || `TS ${timeseries.id}`}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="text-sm font-medium text-muted-foreground">ID</div>
          <div className="text-sm">{timeseries.id}</div>
        </div>
        {timeseries.externalId && (
          <div>
            <div className="text-sm font-medium text-muted-foreground">External ID</div>
            <div className="text-sm">{timeseries.externalId}</div>
          </div>
        )}
        {timeseries.name && (
          <div>
            <div className="text-sm font-medium text-muted-foreground">Name</div>
            <div className="text-sm">{timeseries.name}</div>
          </div>
        )}
        {timeseries.description && (
          <div>
            <div className="text-sm font-medium text-muted-foreground">Description</div>
            <div className="text-sm">{timeseries.description}</div>
          </div>
        )}
        {timeseries.assetId && (
          <div>
            <div className="text-sm font-medium text-muted-foreground">Asset ID</div>
            <div className="text-sm">{timeseries.assetId}</div>
          </div>
        )}
        {timeseries.unit && (
          <div>
            <div className="text-sm font-medium text-muted-foreground">Unit</div>
            <div className="text-sm">{timeseries.unit}</div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
