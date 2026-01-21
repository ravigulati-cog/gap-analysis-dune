import { useQuery } from "@tanstack/react-query";
import type { CogniteClient } from "@cognite/sdk";

interface SpaceAnalysis {
  space: string;
  nodeCount: number;
  edgeCount: number;
  connectedNodeCount: number;
  connectivityPercentage: number;
}

interface SpaceAnalysisResult {
  spaces: SpaceAnalysis[];
  suggestedSpace: string | null;
}

export function useSpaceAnalysis(client: CogniteClient | null) {
  return useQuery<SpaceAnalysisResult>({
    queryKey: ["space-analysis"],
    queryFn: async () => {
      if (!client) {
        throw new Error("Cognite client not available");
      }

      // Get all spaces
      const spacesList = await client.spaces
        .list({
          includeGlobal: false,
          limit: 1000,
        })
        .autoPagingToArray();

      const spaceIds = spacesList.map((s) => s.space);
      const analyses: SpaceAnalysis[] = [];

      // Analyze each space
      for (const spaceId of spaceIds) {
        try {
          // Fetch nodes in this space
          const nodesResponse = await client.instances.list({
            instanceType: "node",
            limit: 1000,
            filter: {
              equals: {
                property: ["node", "space"],
                value: spaceId,
              },
            },
          });

          const nodes = nodesResponse.items;
          const nodeIds = new Set(
            nodes.map((node) => `${node.space}:${node.externalId}`)
          );

          // Fetch edges (we'll filter in memory)
          const edgesResponse = await client.instances.list({
            instanceType: "edge",
            limit: 1000,
          });

          // Filter edges that connect nodes in this space
          const relevantEdges = edgesResponse.items.filter((edge) => {
            const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
            const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
            return (
              nodeIds.has(startId) ||
              nodeIds.has(endId) ||
              edge.startNode.space === spaceId ||
              edge.endNode.space === spaceId
            );
          });

          // Calculate connected nodes
          const connectedNodeIds = new Set<string>();
          relevantEdges.forEach((edge) => {
            const startId = `${edge.startNode.space}:${edge.startNode.externalId}`;
            const endId = `${edge.endNode.space}:${edge.endNode.externalId}`;
            if (nodeIds.has(startId)) connectedNodeIds.add(startId);
            if (nodeIds.has(endId)) connectedNodeIds.add(endId);
          });

          const connectedNodeCount = connectedNodeIds.size;
          const connectivityPercentage =
            nodes.length > 0 ? (connectedNodeCount / nodes.length) * 100 : 0;

          analyses.push({
            space: spaceId,
            nodeCount: nodes.length,
            edgeCount: relevantEdges.length,
            connectedNodeCount,
            connectivityPercentage,
          });
        } catch (error) {
          // Skip spaces that fail (e.g., no access)
          console.warn(`Failed to analyze space ${spaceId}:`, error);
        }
      }

      // Find the best space to suggest
      // Prefer spaces with:
      // 1. At least some nodes
      // 2. Some edges (contextualization)
      // 3. Good connectivity percentage
      const suggestedSpace =
        analyses
          .filter((a) => a.nodeCount > 0 && a.edgeCount > 0)
          .sort((a, b) => {
            // Sort by: connectivity percentage, then edge count, then node count
            if (Math.abs(a.connectivityPercentage - b.connectivityPercentage) > 5) {
              return b.connectivityPercentage - a.connectivityPercentage;
            }
            if (a.edgeCount !== b.edgeCount) {
              return b.edgeCount - a.edgeCount;
            }
            return b.nodeCount - a.nodeCount;
          })[0]?.space || null;

      return {
        spaces: analyses,
        suggestedSpace,
      };
    },
    enabled: !!client,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
