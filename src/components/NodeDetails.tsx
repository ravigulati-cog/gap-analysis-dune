import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { NodeDefinition } from "@cognite/sdk";

interface NodeDetailsProps {
  node: NodeDefinition | null;
  connectedNodeIds: Set<string>;
}

export function NodeDetails({ node, connectedNodeIds }: NodeDetailsProps) {
  if (!node) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Node Details</CardTitle>
          <CardDescription>Click on a node to see details</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const nodeId = `${node.space}:${node.externalId}`;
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
        <CardDescription>{node.externalId}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="text-sm font-medium text-muted-foreground">
            External ID
          </div>
          <div className="text-sm">{node.externalId}</div>
        </div>
        <div>
          <div className="text-sm font-medium text-muted-foreground">Space</div>
          <div className="text-sm">{node.space}</div>
        </div>
        {node.type && (
          <div>
            <div className="text-sm font-medium text-muted-foreground">Type</div>
            <div className="text-sm">
              {node.type.space}:{node.type.externalId}
            </div>
          </div>
        )}
        <div>
          <div className="text-sm font-medium text-muted-foreground">Version</div>
          <div className="text-sm">{node.version}</div>
        </div>
        {node.properties && Object.keys(node.properties).length > 0 && (
          <div>
            <div className="text-sm font-medium text-muted-foreground">
              Properties
            </div>
            <div className="mt-2 space-y-1">
              {Object.entries(node.properties).map(([key, value]) => (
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
