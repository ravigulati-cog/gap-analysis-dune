import { useQuery } from "@tanstack/react-query";
import type { CogniteClient } from "@cognite/sdk";
import type { NodeDefinition, EdgeDefinition, Asset, Timeseries } from "@cognite/sdk";

interface UseInstancesOptions {
  space?: string;
  limit?: number;
}

interface CDFResource {
  id: string;
  externalId: string;
  type: "asset" | "timeseries";
  resource: Asset | Timeseries;
}

interface Connection {
  from: string;
  to: string;
  type: "edge" | "asset-relation" | "timeseries-asset" | "node-asset" | "node-timeseries";
}

interface InstancesData {
  nodes: NodeDefinition[];
  edges: EdgeDefinition[];
  assets: Asset[];
  timeseries: Timeseries[];
  cdfResources: CDFResource[];
  connections: Connection[];
  connectedNodeIds: Set<string>;
  unconnectedNodeIds: Set<string>;
  connectedAssetIds: Set<number>;
  connectedTimeseriesIds: Set<number>;
}

export function useInstances(
  client: CogniteClient | null,
  options: UseInstancesOptions = {}
) {
  const { space, limit = 1000 } = options;

  return useQuery<InstancesData>({
    queryKey: ["instances", space, limit],
    queryFn: async () => {
      if (!client) {
        throw new Error("Cognite client not available");
      }

      // Fetch all nodes with pagination
      const nodes: NodeDefinition[] = [];
      let cursor: string | undefined = undefined;
      const maxLimit = Math.min(limit, 1000); // API max is 1000

      do {
        const nodesResponse = await client.instances.list({
          instanceType: "node",
          limit: maxLimit,
          cursor,
          ...(space && {
            filter: {
              equals: {
                property: ["node", "space"],
                value: space,
              },
            },
          }),
        });

        nodes.push(...nodesResponse.items);
        cursor = nodesResponse.nextCursor;
      } while (cursor && nodes.length < limit);

      // Get all node IDs for edge filtering
      const nodeIds = new Set(
        nodes.map((node) => `${node.space}:${node.externalId}`)
      );

      // Fetch all edges with pagination (fetch more edges than nodes to ensure we get all connections)
      const allEdges: EdgeDefinition[] = [];
      cursor = undefined;
      const edgeFetchLimit = Math.max(limit * 2, 2000); // Fetch more edges to ensure we capture all connections

      do {
        const edgesResponse = await client.instances.list({
          instanceType: "edge",
          limit: maxLimit,
          cursor,
        });

        allEdges.push(...edgesResponse.items);
        cursor = edgesResponse.nextCursor;
      } while (cursor && allEdges.length < edgeFetchLimit);

      // Filter edges to only those connecting nodes in our set (and optionally in the selected space)
      const edges = allEdges.filter((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
        const connectsOurNodes = nodeIds.has(startId) || nodeIds.has(endId);
        
        if (!space) {
          // When viewing all spaces, include edges that connect any of our nodes
          return connectsOurNodes;
        }
        
        // If space filter is set, include edges where:
        // 1. At least one endpoint connects to our nodes, AND
        // 2. At least one endpoint is in the selected space
        // This ensures we capture edges within the space and edges connecting to nodes in other spaces
        const hasNodeInSpace = edge.startNode.space === space || edge.endNode.space === space;
        return connectsOurNodes && hasNodeInSpace;
      });

      // Fetch assets
      const assets: Asset[] = [];
      try {
        const assetsResponse = await client.assets.list({ limit: Math.min(limit, 1000) });
        assets.push(...assetsResponse.items);
        let assetCursor = assetsResponse.nextCursor;
        while (assetCursor && assets.length < limit) {
          const nextAssets = await client.assets.list({ limit: maxLimit, cursor: assetCursor });
          assets.push(...nextAssets.items);
          assetCursor = nextAssets.nextCursor;
        }
      } catch (error) {
        console.warn('Failed to fetch assets:', error);
      }

      // Fetch time series
      const timeseries: Timeseries[] = [];
      try {
        const timeseriesResponse = await client.timeseries.list({ limit: Math.min(limit, 1000) });
        timeseries.push(...timeseriesResponse.items);
        let tsCursor = timeseriesResponse.nextCursor;
        while (tsCursor && timeseries.length < limit) {
          const nextTS = await client.timeseries.list({ limit: maxLimit, cursor: tsCursor });
          timeseries.push(...nextTS.items);
          tsCursor = nextTS.nextCursor;
        }
      } catch (error) {
        console.warn('Failed to fetch time series:', error);
      }

      // Build CDF resources map
      const assetMap = new Map<number, Asset>();
      const timeseriesMap = new Map<number, Timeseries>();
      assets.forEach((asset) => assetMap.set(asset.id, asset));
      timeseries.forEach((ts) => timeseriesMap.set(ts.id, ts));

      const cdfResources: CDFResource[] = [
        ...assets.map((asset) => ({
          id: `asset:${asset.id}`,
          externalId: asset.externalId || `asset-${asset.id}`,
          type: "asset" as const,
          resource: asset,
        })),
        ...timeseries.map((ts) => ({
          id: `timeseries:${ts.id}`,
          externalId: ts.externalId || `ts-${ts.id}`,
          type: "timeseries" as const,
          resource: ts,
        })),
      ];

      // Extract connections from node properties and build connections array
      const connections: Connection[] = [];
      const connectedAssetIds = new Set<number>();
      const connectedTimeseriesIds = new Set<number>();

      // Add edge connections
      edges.forEach((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
        connections.push({
          from: `node:${startId}`,
          to: `node:${endId}`,
          type: "edge",
        });
      });

      // Extract node-to-asset and node-to-timeseries connections from node properties
      nodes.forEach((node) => {
        const nodeId = `node:${node.space}:${node.externalId}`;
        if (node.properties) {
          Object.values(node.properties).forEach((viewProps) => {
            if (viewProps && typeof viewProps === 'object') {
              Object.entries(viewProps).forEach(([key, value]) => {
                // Check for timeseries references
                if (value && typeof value === 'object') {
                  if ('id' in value && typeof value.id === 'number') {
                    // Could be timeseries or file reference
                    if (timeseriesMap.has(value.id)) {
                      connectedTimeseriesIds.add(value.id);
                      connections.push({
                        from: nodeId,
                        to: `timeseries:${value.id}`,
                        type: "node-timeseries",
                      });
                    }
                  }
                  if ('externalId' in value && typeof value.externalId === 'string') {
                    // Could be asset reference via externalId
                    const asset = Array.from(assetMap.values()).find(
                      (a) => a.externalId === value.externalId
                    );
                    if (asset) {
                      connectedAssetIds.add(asset.id);
                      connections.push({
                        from: nodeId,
                        to: `asset:${asset.id}`,
                        type: "node-asset",
                      });
                    }
                  }
                }
                // Check for array of references
                if (Array.isArray(value)) {
                  value.forEach((item) => {
                    if (item && typeof item === 'object') {
                      if ('id' in item && typeof item.id === 'number') {
                        if (timeseriesMap.has(item.id)) {
                          connectedTimeseriesIds.add(item.id);
                          connections.push({
                            from: nodeId,
                            to: `timeseries:${item.id}`,
                            type: "node-timeseries",
                          });
                        }
                      }
                      if ('externalId' in item && typeof item.externalId === 'string') {
                        const asset = Array.from(assetMap.values()).find(
                          (a) => a.externalId === item.externalId
                        );
                        if (asset) {
                          connectedAssetIds.add(asset.id);
                          connections.push({
                            from: nodeId,
                            to: `asset:${asset.id}`,
                            type: "node-asset",
                          });
                        }
                      }
                    }
                  });
                }
              });
            }
          });
        }
      });

      // Add asset relationships (parent-child)
      assets.forEach((asset) => {
        if (asset.parentId) {
          connections.push({
            from: `asset:${asset.parentId}`,
            to: `asset:${asset.id}`,
            type: "asset-relation",
          });
          connectedAssetIds.add(asset.id);
          connectedAssetIds.add(asset.parentId);
        }
      });

      // Add time series to asset connections
      timeseries.forEach((ts) => {
        if (ts.assetId) {
          connections.push({
            from: `asset:${ts.assetId}`,
            to: `timeseries:${ts.id}`,
            type: "timeseries-asset",
          });
          connectedAssetIds.add(ts.assetId);
          connectedTimeseriesIds.add(ts.id);
        }
      });

      // Debug logging (can be removed in production)
      if (process.env.NODE_ENV === 'development') {
        console.log('Instance Data Debug:', {
          space: space || 'all',
          totalNodes: nodes.length,
          totalEdgesFetched: allEdges.length,
          filteredEdges: edges.length,
          assets: assets.length,
          timeseries: timeseries.length,
          connections: connections.length,
        });
      }


      // Calculate connected and unconnected nodes
      const connectedNodeIds = new Set<string>();
      const unconnectedNodeIds = new Set<string>();

      // Track which nodes are connected via edges
      edges.forEach((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;

        if (nodeIds.has(startId)) {
          connectedNodeIds.add(startId);
        }
        if (nodeIds.has(endId)) {
          connectedNodeIds.add(endId);
        }
      });

      // Find unconnected nodes
      nodes.forEach((node) => {
        const nodeId = `${node.space}:${node.externalId}`;
        if (!connectedNodeIds.has(nodeId)) {
          unconnectedNodeIds.add(nodeId);
        }
      });

      // Limit nodes to requested limit (but keep all edges that connect to these nodes)
      const limitedNodes = nodes.slice(0, limit);
      const limitedNodeIds = new Set(
        limitedNodes.map((node) => `${node.space}:${node.externalId}`)
      );

      // Keep only edges that connect to our limited nodes
      const limitedEdges = edges.filter((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
        return limitedNodeIds.has(startId) || limitedNodeIds.has(endId);
      });

      // Recalculate connected/unconnected based on limited nodes
      const limitedConnectedNodeIds = new Set<string>();
      const limitedUnconnectedNodeIds = new Set<string>();

      // Track which nodes are connected via edges
      limitedEdges.forEach((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;

        if (limitedNodeIds.has(startId)) {
          limitedConnectedNodeIds.add(startId);
        }
        if (limitedNodeIds.has(endId)) {
          limitedConnectedNodeIds.add(endId);
        }
      });

      // Find unconnected nodes in limited set
      limitedNodes.forEach((node) => {
        const nodeId = `${node.space}:${node.externalId}`;
        if (!limitedConnectedNodeIds.has(nodeId)) {
          limitedUnconnectedNodeIds.add(nodeId);
        }
      });

      // Filter connections to only include those related to limited nodes/assets/timeseries
      const limitedNodeIdsSet = new Set(limitedNodes.map((n) => `node:${n.space}:${n.externalId}`));
      const limitedAssetIds = assets.slice(0, limit).map((a) => a.id);
      const limitedTSIds = timeseries.slice(0, limit).map((ts) => ts.id);
      const limitedAssetIdsSet = new Set(limitedAssetIds.map((id) => `asset:${id}`));
      const limitedTSIdsSet = new Set(limitedTSIds.map((id) => `timeseries:${id}`));

      const limitedConnections = connections.filter((conn) => {
        const fromLimited =
          limitedNodeIdsSet.has(conn.from) ||
          limitedAssetIdsSet.has(conn.from) ||
          limitedTSIdsSet.has(conn.from);
        const toLimited =
          limitedNodeIdsSet.has(conn.to) ||
          limitedAssetIdsSet.has(conn.to) ||
          limitedTSIdsSet.has(conn.to);
        return fromLimited && toLimited;
      });

      return {
        nodes: limitedNodes,
        edges: limitedEdges,
        assets: assets.slice(0, limit),
        timeseries: timeseries.slice(0, limit),
        cdfResources: cdfResources.slice(0, limit * 2), // Include both assets and timeseries
        connections: limitedConnections,
        connectedNodeIds: limitedConnectedNodeIds,
        unconnectedNodeIds: limitedUnconnectedNodeIds,
        connectedAssetIds,
        connectedTimeseriesIds,
      };
    },
    enabled: !!client,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
}
