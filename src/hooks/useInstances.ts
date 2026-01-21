import { useQuery } from "@tanstack/react-query";
import type { CogniteClient } from "@cognite/sdk";
import type { NodeDefinition, EdgeDefinition } from "@cognite/sdk";

interface UseInstancesOptions {
  space?: string;
  limit?: number;
}

interface InstancesData {
  nodes: NodeDefinition[];
  edges: EdgeDefinition[];
  connectedNodeIds: Set<string>;
  unconnectedNodeIds: Set<string>;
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

      // Debug logging (can be removed in production)
      if (process.env.NODE_ENV === 'development') {
        console.log('Instance Data Debug:', {
          space: space || 'all',
          totalNodes: nodes.length,
          totalEdgesFetched: allEdges.length,
          filteredEdges: edges.length,
          nodeIds: Array.from(nodeIds).slice(0, 5), // First 5 for debugging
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

      return {
        nodes: limitedNodes,
        edges: limitedEdges,
        connectedNodeIds: limitedConnectedNodeIds,
        unconnectedNodeIds: limitedUnconnectedNodeIds,
      };
    },
    enabled: !!client,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
}
