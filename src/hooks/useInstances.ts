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

      // Fetch assets from data modeling view (ecdm_model:Asset:1.0.0) BEFORE edge filtering
      // so asset nodes can be included in connection detection
      const assetNodes: NodeDefinition[] = [];
      try {
        let assetCursor: string | undefined = undefined;
        do {
          const assetNodesResponse = await client.instances.list({
            instanceType: "node",
            limit: maxLimit,
            cursor: assetCursor,
            sources: [
              {
                source: {
                  externalId: "Asset",
                  space: "ecdm_model",
                  type: "view",
                  version: "1.0.0",
                },
              },
            ],
          });

          assetNodes.push(...assetNodesResponse.items);
          assetCursor = assetNodesResponse.nextCursor;
        } while (assetCursor && assetNodes.length < limit);

        // Add asset nodes to the main nodes array so they're included in the graph
        nodes.push(...assetNodes);
      } catch (error) {
        console.warn("Failed to fetch assets from view:", error);
      }

      // Get all node IDs for edge filtering (now includes asset nodes)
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

      // Filter edges: include edges where at least one endpoint is in the selected space (if space is selected)
      // or edges that connect to our nodes (if viewing all spaces)
      const relevantEdges = allEdges.filter((edge) => {
        if (!space) {
          // When viewing all spaces, include edges that connect any of our nodes
          const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
          const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
          return nodeIds.has(startId) || nodeIds.has(endId);
        }
        
        // If space filter is set, include edges where at least one endpoint is in the selected space
        // This captures edges within the space AND edges connecting to/from other spaces
        return edge.startNode.space === space || edge.endNode.space === space;
      });

      // Collect node IDs from edges that we don't have yet (for cross-space connections)
      const missingNodeIds = new Set<string>();
      relevantEdges.forEach((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
        if (!nodeIds.has(startId)) {
          missingNodeIds.add(startId);
        }
        if (!nodeIds.has(endId)) {
          missingNodeIds.add(endId);
        }
      });

      // Fetch missing nodes that are connected via edges (for cross-space visualization)
      if (missingNodeIds.size > 0 && missingNodeIds.size <= limit - nodes.length) {
        const missingNodesArray = Array.from(missingNodeIds);
        const nodesToFetch: Array<{ space: string; externalId: string }> = [];
        
        missingNodesArray.forEach((nodeId) => {
          const [nodeSpace, ...externalIdParts] = nodeId.split(":");
          const externalId = externalIdParts.join(":");
          if (nodeSpace && externalId) {
            nodesToFetch.push({ space: nodeSpace, externalId });
          }
        });

        // Fetch missing nodes in batches (API limit is typically 1000 per request)
        const batchSize = 100;
        for (let i = 0; i < Math.min(nodesToFetch.length, limit - nodes.length); i += batchSize) {
          const batch = nodesToFetch.slice(i, i + batchSize);
          try {
            const retrievedNodes = await client.instances.retrieve({
              items: batch.map((nodeRef) => ({
                externalId: nodeRef.externalId,
                space: nodeRef.space,
                instanceType: "node" as const,
              })),
            });
            nodes.push(...retrievedNodes.items);
          } catch (error) {
            // If batch retrieval fails, try individual retrievals
            console.warn(`Batch retrieval failed, trying individual nodes:`, error);
            for (const nodeRef of batch) {
              try {
                const retrievedNodes = await client.instances.retrieve({
                  items: [
                    {
                      externalId: nodeRef.externalId,
                      space: nodeRef.space,
                      instanceType: "node" as const,
                    },
                  ],
                });
                nodes.push(...retrievedNodes.items);
              } catch (individualError) {
                // Skip nodes that can't be retrieved (might not have access)
                console.warn(`Failed to retrieve node ${nodeRef.space}:${nodeRef.externalId}:`, individualError);
              }
            }
          }
        }
      }

      // Update nodeIds set with all nodes we now have (including fetched cross-space nodes)
      const allNodeIds = new Set(
        nodes.map((node) => `${node.space}:${node.externalId}`)
      );

      // Final filter: only include edges where both endpoints are in our node set
      const edges = relevantEdges.filter((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
        return allNodeIds.has(startId) && allNodeIds.has(endId);
      });

      // Update the original nodeIds to include all nodes for use in later calculations
      // Clear and repopulate the existing Set
      nodeIds.clear();
      allNodeIds.forEach((id) => nodeIds.add(id));

      // Convert asset nodes to Asset-like objects for compatibility with existing code
      const assets: Asset[] = assetNodes.map((node) => {
        // Extract asset properties from node properties
        // Look for properties in the Asset view
        const assetProps = node.properties
          ? Object.values(node.properties).find((props) => props && typeof props === "object")
          : null;

        // Try to get ID from properties or generate from externalId
        let assetId = 0;
        if (assetProps && typeof assetProps === "object" && "id" in assetProps) {
          assetId = assetProps.id as number;
        } else if (assetProps && typeof assetProps === "object" && "externalId" in assetProps) {
          // Try to parse externalId as number
          const parsed = parseInt(assetProps.externalId as string);
          assetId = isNaN(parsed) ? 0 : parsed;
        } else {
          // Use hash of externalId as fallback ID
          assetId = Math.abs(
            node.externalId.split("").reduce((acc, char) => {
              return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
            }, 0)
          );
        }

        return {
          id: assetId || Math.abs(node.externalId.length),
          externalId: node.externalId,
          name:
            (assetProps &&
              typeof assetProps === "object" &&
              "name" in assetProps &&
              (assetProps.name as string)) ||
            node.externalId,
          description:
            (assetProps &&
              typeof assetProps === "object" &&
              "description" in assetProps &&
              (assetProps.description as string)) ||
            undefined,
          parentId:
            (assetProps &&
              typeof assetProps === "object" &&
              "parentId" in assetProps &&
              (assetProps.parentId as number)) ||
            undefined,
          createdTime: node.createdTime,
          lastUpdatedTime: node.lastUpdatedTime,
        } as Asset;
      });

      // Fetch time series from data modeling view (ecdm_model:TimeSeriesExt:1.0.0)
      const timeseries: Timeseries[] = [];
      const timeseriesNodes: NodeDefinition[] = [];
      try {
        let tsCursor: string | undefined = undefined;
        do {
          const tsNodesResponse = await client.instances.list({
            instanceType: "node",
            limit: maxLimit,
            cursor: tsCursor,
            sources: [
              {
                source: {
                  externalId: "TimeSeriesExt",
                  space: "ecdm_model",
                  type: "view",
                  version: "1.0.0",
                },
              },
            ],
          });

          timeseriesNodes.push(...tsNodesResponse.items);
          tsCursor = tsNodesResponse.nextCursor;
        } while (tsCursor && timeseriesNodes.length < limit);

        // Add timeseries nodes to the main nodes array
        nodes.push(...timeseriesNodes);

        // Convert timeseries nodes to Timeseries-like objects for compatibility
        timeseries.push(
          ...timeseriesNodes.map((node) => {
            const tsProps = node.properties
              ? Object.values(node.properties).find((props) => props && typeof props === "object")
              : null;

            let tsId = 0;
            if (tsProps && typeof tsProps === "object" && "id" in tsProps) {
              tsId = tsProps.id as number;
            } else {
              tsId = Math.abs(
                node.externalId.split("").reduce((acc, char) => {
                  return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
                }, 0)
              );
            }

            return {
              id: tsId || Math.abs(node.externalId.length),
              externalId: node.externalId,
              name:
                (tsProps &&
                  typeof tsProps === "object" &&
                  "name" in tsProps &&
                  (tsProps.name as string)) ||
                node.externalId,
              description:
                (tsProps &&
                  typeof tsProps === "object" &&
                  "description" in tsProps &&
                  (tsProps.description as string)) ||
                undefined,
              assetId:
                (tsProps &&
                  typeof tsProps === "object" &&
                  "assetId" in tsProps &&
                  (tsProps.assetId as number)) ||
                undefined,
              unit:
                (tsProps &&
                  typeof tsProps === "object" &&
                  "unit" in tsProps &&
                  (tsProps.unit as string)) ||
                undefined,
              createdTime: node.createdTime,
              lastUpdatedTime: node.lastUpdatedTime,
            } as Timeseries;
          })
        );
      } catch (error) {
        console.warn("Failed to fetch time series from view:", error);
        // Fallback to traditional API
        try {
          const timeseriesResponse = await client.timeseries.list({ limit: Math.min(limit, 1000) });
          timeseries.push(...timeseriesResponse.items);
        } catch (fallbackError) {
          console.warn("Failed to fetch time series from traditional API:", fallbackError);
        }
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
          nodesFromSelectedSpace: space ? nodes.filter(n => n.space === space).length : nodes.length,
          nodesFromOtherSpaces: space ? nodes.filter(n => n.space !== space).length : 0,
          totalEdgesFetched: allEdges.length,
          relevantEdges: relevantEdges.length,
          filteredEdges: edges.length,
          edgesInSelectedSpace: space ? edges.filter(e => e.startNode.space === space || e.endNode.space === space).length : edges.length,
          crossSpaceEdges: space ? edges.filter(e => e.startNode.space !== space && e.endNode.space !== space).length : 0,
          assets: assets.length,
          timeseries: timeseries.length,
          connections: connections.length,
          missingNodeIdsCount: missingNodeIds ? missingNodeIds.size : 0,
        });
      }


      // Calculate connected and unconnected nodes
      const connectedNodeIds = new Set<string>();
      const unconnectedNodeIds = new Set<string>();

      // Track which nodes are connected via edges
      edges.forEach((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;

        if (allNodeIds.has(startId)) {
          connectedNodeIds.add(startId);
        }
        if (allNodeIds.has(endId)) {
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

      // Update nodeIds reference for later use (allNodeIds includes fetched cross-space nodes)
      // Note: nodeIds was already declared earlier, so we'll use allNodeIds directly where needed

      // When space is selected, prioritize nodes from that space, but include connected nodes from other spaces
      // When viewing all spaces, just limit to the requested limit
      let limitedNodes: NodeDefinition[];
      if (space) {
        // Prioritize nodes from the selected space, then add connected nodes from other spaces
        const spaceNodes = nodes.filter((n) => n.space === space);
        const otherSpaceNodes = nodes.filter((n) => n.space !== space);
        // Include all space nodes (up to limit) and connected nodes from other spaces
        limitedNodes = [
          ...spaceNodes.slice(0, limit),
          ...otherSpaceNodes.slice(0, Math.max(0, limit - spaceNodes.length)),
        ];
      } else {
        limitedNodes = nodes.slice(0, limit);
      }
      
      const limitedNodeIds = new Set(
        limitedNodes.map((node) => `${node.space}:${node.externalId}`)
      );

      // Keep only edges where both endpoints are in our limited node set
      const limitedEdges = edges.filter((edge) => {
        const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
        return limitedNodeIds.has(startId) && limitedNodeIds.has(endId);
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
