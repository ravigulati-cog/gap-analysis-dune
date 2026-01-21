import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { NodeDefinition, EdgeDefinition, Asset, Timeseries } from "@cognite/sdk";

interface Connection {
  from: string;
  to: string;
  type: "edge" | "asset-relation" | "timeseries-asset" | "node-asset" | "node-timeseries";
}

interface ConnectivityStatsProps {
  nodes: NodeDefinition[];
  edges: EdgeDefinition[];
  assets: Asset[];
  timeseries: Timeseries[];
  connections: Connection[];
  connectedNodeIds: Set<string>;
  unconnectedNodeIds: Set<string>;
  connectedAssetIds: Set<number>;
  connectedTimeseriesIds: Set<number>;
}

export function ConnectivityStats({
  nodes,
  edges,
  assets,
  timeseries,
  connections,
  connectedNodeIds,
  unconnectedNodeIds,
  connectedAssetIds,
  connectedTimeseriesIds,
}: ConnectivityStatsProps) {
  const stats = useMemo(() => {
    const totalNodes = nodes.length;
    const connectedNodes = connectedNodeIds.size;
    const unconnectedNodes = unconnectedNodeIds.size;
    const totalEdges = edges.length;
    const totalAssets = assets.length;
    const totalTimeseries = timeseries.length;
    const connectedAssets = connectedAssetIds.size;
    const connectedTimeseries = connectedTimeseriesIds.size;
    const totalConnections = connections.length;
    
    const connectivityPercentage =
      totalNodes > 0 ? (connectedNodes / totalNodes) * 100 : 0;
    const assetConnectivityPercentage =
      totalAssets > 0 ? (connectedAssets / totalAssets) * 100 : 0;
    const tsConnectivityPercentage =
      totalTimeseries > 0 ? (connectedTimeseries / totalTimeseries) * 100 : 0;
    
    const avgEdgesPerConnected =
      connectedNodes > 0 ? totalEdges / connectedNodes : 0;

    return {
      totalNodes,
      connectedNodes,
      unconnectedNodes,
      totalEdges,
      totalAssets,
      totalTimeseries,
      connectedAssets,
      connectedTimeseries,
      totalConnections,
      connectivityPercentage,
      assetConnectivityPercentage,
      tsConnectivityPercentage,
      avgEdgesPerConnected,
    };
  }, [
    nodes.length,
    edges.length,
    assets.length,
    timeseries.length,
    connections.length,
    connectedNodeIds.size,
    unconnectedNodeIds.size,
    connectedAssetIds.size,
    connectedTimeseriesIds.size,
  ]);

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Nodes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalNodes}</div>
          <CardDescription>Data model nodes</CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Assets</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-blue-600">{stats.totalAssets}</div>
          <CardDescription>CDF assets</CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Time Series</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-orange-600">{stats.totalTimeseries}</div>
          <CardDescription>CDF time series</CardDescription>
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
          <CardTitle className="text-sm font-medium">Total Connections</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalConnections}</div>
          <CardDescription>All relationships (edges, asset links, etc.)</CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Connected Assets</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-blue-600">
            {stats.connectedAssets}
          </div>
          <CardDescription>
            Assets with relationships ({stats.assetConnectivityPercentage.toFixed(1)}%)
          </CardDescription>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Connected Time Series</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-orange-600">
            {stats.connectedTimeseries}
          </div>
          <CardDescription>
            Time series with relationships ({stats.tsConnectivityPercentage.toFixed(1)}%)
          </CardDescription>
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
