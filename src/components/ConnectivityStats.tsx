import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { NodeDefinition, EdgeDefinition } from "@cognite/sdk";

interface ConnectivityStatsProps {
  nodes: NodeDefinition[];
  edges: EdgeDefinition[];
  connectedNodeIds: Set<string>;
  unconnectedNodeIds: Set<string>;
}

export function ConnectivityStats({
  nodes,
  edges,
  connectedNodeIds,
  unconnectedNodeIds,
}: ConnectivityStatsProps) {
  const stats = useMemo(() => {
    const totalNodes = nodes.length;
    const connectedNodes = connectedNodeIds.size;
    const unconnectedNodes = unconnectedNodeIds.size;
    const totalEdges = edges.length;
    const connectivityPercentage =
      totalNodes > 0 ? (connectedNodes / totalNodes) * 100 : 0;
    const avgEdgesPerConnected =
      connectedNodes > 0 ? totalEdges / connectedNodes : 0;

    return {
      totalNodes,
      connectedNodes,
      unconnectedNodes,
      totalEdges,
      connectivityPercentage,
      avgEdgesPerConnected,
    };
  }, [nodes.length, edges.length, connectedNodeIds.size, unconnectedNodeIds.size]);

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Nodes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalNodes}</div>
          <CardDescription>Nodes in the data model</CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Connected Nodes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-green-600">
            {stats.connectedNodes}
          </div>
          <CardDescription>
            Nodes with at least one relationship
          </CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Isolated Nodes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-red-600">
            {stats.unconnectedNodes}
          </div>
          <CardDescription>Nodes without relationships</CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Edges</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalEdges}</div>
          <CardDescription>Relationships between nodes</CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Connectivity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {stats.connectivityPercentage.toFixed(1)}%
          </div>
          <CardDescription>Percentage of connected nodes</CardDescription>
          <div className="mt-2">
            <Badge
              variant={
                stats.connectivityPercentage >= 80
                  ? "default"
                  : stats.connectivityPercentage >= 50
                    ? "secondary"
                    : "destructive"
              }
            >
              {stats.connectivityPercentage >= 80
                ? "Excellent"
                : stats.connectivityPercentage >= 50
                  ? "Good"
                  : "Needs Improvement"}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Avg Edges/Node</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {stats.avgEdgesPerConnected.toFixed(1)}
          </div>
          <CardDescription>
            Average relationships per connected node
          </CardDescription>
        </CardContent>
      </Card>
    </div>
  );
}
