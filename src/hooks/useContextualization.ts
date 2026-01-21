import { useQuery } from "@tanstack/react-query";
import type { CogniteClient } from "@cognite/sdk";
import type { NodeDefinition } from "@cognite/sdk";

interface ViewConfig {
  space: string;
  externalId: string;
  version: string;
}

interface ContextualizationOptions {
  sourceView?: ViewConfig;
  targetView?: ViewConfig;
  relationProperty?: string; // Property name that holds the direct relation (e.g., "assets")
  limit?: number;
}

interface ContextualizationData {
  sourceNodes: NodeDefinition[];
  targetNodes: NodeDefinition[];
  connections: Array<{
    from: string;
    to: string;
    fromType: string;
    toType: string;
    connectionType: string;
  }>;
  sourceConnectedCount: number;
  targetConnectedCount: number;
  totalConnections: number;
}

export function useContextualization(
  client: CogniteClient | null,
  options: ContextualizationOptions = {}
) {
  const { sourceView, targetView, relationProperty = "assets", limit = -1 } = options;

  return useQuery<ContextualizationData>({
    queryKey: ["contextualization", sourceView, targetView, relationProperty, limit],
    queryFn: async () => {
      if (!client) {
        throw new Error("Cognite client not available");
      }

      if (!sourceView || !targetView) {
        return {
          sourceNodes: [],
          targetNodes: [],
          connections: [],
          sourceConnectedCount: 0,
          targetConnectedCount: 0,
          totalConnections: 0,
        };
      }

      const maxLimit = 1000; // API max per request

      console.log("=== Starting Contextualization Fetch ===");
      console.log("Source View:", sourceView);
      console.log("Target View:", targetView);
      console.log("Relation Property:", relationProperty);

      // ===== METHOD 1: Use instances.query to traverse direct relations =====
      // This is the proper CDF way to find connections via direct relations
      console.log("\n--- Method 1: Using instances.query with 'through' ---");

      const connections: Array<{
        from: string;
        to: string;
        fromType: string;
        toType: string;
        connectionType: string;
      }> = [];
      const connectedSourceIds = new Set<string>();
      const connectedTargetIds = new Set<string>();

      try {
        // Use query API to traverse direct relations
        // This follows the documentation: https://docs.cognite.com/cdf/dm/dm_concepts/dm_querying
        const queryResult = await client.instances.query({
          with: {
            sourceNodes: {
              nodes: {
                filter: {
                  hasData: [
                    {
                      type: "view",
                      space: sourceView.space,
                      externalId: sourceView.externalId,
                      version: sourceView.version,
                    },
                  ],
                },
              },
            },
            connectedTargets: {
              nodes: {
                from: "sourceNodes",
                through: {
                  source: {
                    type: "view",
                    space: sourceView.space,
                    externalId: sourceView.externalId,
                    version: sourceView.version,
                  },
                  identifier: relationProperty,
                },
                direction: "outwards",
              },
            },
          },
          select: {
            sourceNodes: {
              sources: [
                {
                  source: {
                    type: "view",
                    space: sourceView.space,
                    externalId: sourceView.externalId,
                    version: sourceView.version,
                  },
                  properties: ["*"],
                },
              ],
            },
            connectedTargets: {
              sources: [
                {
                  source: {
                    type: "view",
                    space: targetView.space,
                    externalId: targetView.externalId,
                    version: targetView.version,
                  },
                  properties: ["*"],
                },
              ],
            },
          },
          parameters: {
            limit: maxLimit,
          },
        });

        console.log("Query Result:", queryResult);
        
        // Extract results
        const querySourceNodes = queryResult.items?.sourceNodes || [];
        const queryConnectedTargets = queryResult.items?.connectedTargets || [];
        
        console.log(`Query returned ${querySourceNodes.length} source nodes`);
        console.log(`Query returned ${queryConnectedTargets.length} connected targets`);

        // The query API returns connected nodes - we need to build the connection map
        // from the graph traversal results
        if (queryConnectedTargets.length > 0) {
          // Each connected target came from a source via the direct relation
          // We need to map back to find which source connected to which target
          queryConnectedTargets.forEach((targetNode) => {
            if (targetNode.instanceType === "node") {
              const targetId = `${targetNode.space}:${targetNode.externalId}`;
              connectedTargetIds.add(targetId);
            }
          });
        }

      } catch (queryError) {
        console.warn("Query API failed (this is expected if relation property doesn't exist):", queryError);
      }

      // ===== METHOD 2: Direct property inspection (fallback) =====
      console.log("\n--- Method 2: Direct property inspection ---");

      // Fetch ALL source nodes
      const sourceNodes: NodeDefinition[] = [];
      let cursor: string | undefined = undefined;
      do {
        const response = await client.instances.list({
          instanceType: "node",
          limit: maxLimit,
          cursor,
          sources: [
            {
              source: {
                externalId: sourceView.externalId,
                space: sourceView.space,
                type: "view",
                version: sourceView.version,
              },
            },
          ],
        });
        // Filter to only include nodes (TypeScript type narrowing)
        const nodes = response.items.filter(
          (item): item is NodeDefinition => item.instanceType === "node"
        );
        sourceNodes.push(...nodes);
        cursor = response.nextCursor;
      } while (cursor && (limit === -1 || sourceNodes.length < limit));

      console.log(`Fetched ${sourceNodes.length} source nodes from ${sourceView.externalId}`);

      // Fetch ALL target nodes
      const targetNodes: NodeDefinition[] = [];
      cursor = undefined;
      do {
        const response = await client.instances.list({
          instanceType: "node",
          limit: maxLimit,
          cursor,
          sources: [
            {
              source: {
                externalId: targetView.externalId,
                space: targetView.space,
                type: "view",
                version: targetView.version,
              },
            },
          ],
        });
        // Filter to only include nodes (TypeScript type narrowing)
        const nodes = response.items.filter(
          (item): item is NodeDefinition => item.instanceType === "node"
        );
        targetNodes.push(...nodes);
        cursor = response.nextCursor;
      } while (cursor && (limit === -1 || targetNodes.length < limit));

      console.log(`Fetched ${targetNodes.length} target nodes from ${targetView.externalId}`);

      // Build target node map for lookup
      const targetNodeMap = new Map(
        targetNodes.map((node) => [`${node.space}:${node.externalId}`, node])
      );
      
      console.log("Target node map keys (first 5):", Array.from(targetNodeMap.keys()).slice(0, 5));

      // ===== ENHANCED DEBUGGING: Inspect source node structure =====
      console.log("\n" + "=".repeat(80));
      console.log("🔍 DEBUG: ANALYZING NODE STRUCTURE");
      console.log("=".repeat(80));
      
      // Show space distribution of source nodes
      const sourceSpaces = new Map<string, number>();
      sourceNodes.forEach(n => {
        sourceSpaces.set(n.space, (sourceSpaces.get(n.space) || 0) + 1);
      });
      console.log("\n📦 SOURCE NODE SPACES:");
      sourceSpaces.forEach((count, space) => console.log(`   ${space}: ${count} nodes`));
      
      // Show space distribution of target nodes
      const targetSpaces = new Map<string, number>();
      targetNodes.forEach(n => {
        targetSpaces.set(n.space, (targetSpaces.get(n.space) || 0) + 1);
      });
      console.log("\n📦 TARGET NODE SPACES:");
      targetSpaces.forEach((count, space) => console.log(`   ${space}: ${count} nodes`));
      
      // Show sample target node keys
      console.log("\n🎯 TARGET NODE MAP - First 10 keys:");
      Array.from(targetNodeMap.keys()).slice(0, 10).forEach((key, i) => {
        console.log(`   ${i + 1}. "${key}"`);
      });

      if (sourceNodes.length > 0) {
        // Check first 3 source nodes for assets property
        console.log("\n" + "=".repeat(80));
        console.log("🔍 CHECKING FIRST 3 SOURCE NODES FOR 'assets' PROPERTY");
        console.log("=".repeat(80));
        
        sourceNodes.slice(0, 3).forEach((sampleNode, idx) => {
          console.log(`\n--- Source Node ${idx + 1} ---`);
          console.log("External ID:", sampleNode.externalId);
          console.log("Space:", sampleNode.space);

          if (sampleNode.properties) {
            let foundAssets = false;
            
            // Properties are DOUBLE-NESTED: { "space": { "view/version": { actual props } } }
            Object.entries(sampleNode.properties).forEach(([spaceKey, spaceProps]) => {
              console.log(`\n  Space key: "${spaceKey}"`);
              if (spaceProps && typeof spaceProps === "object") {
                // Second level - view/version
                Object.entries(spaceProps).forEach(([viewKey, viewProps]) => {
                  console.log(`    View key: "${viewKey}"`);
                  if (viewProps && typeof viewProps === "object") {
                    const propKeys = Object.keys(viewProps);
                    console.log(`    Actual properties: [${propKeys.join(", ")}]`);
                    
                    // Check for assets property at this level
                    const assetsKey = propKeys.find(k => k.toLowerCase() === "assets");
                    if (assetsKey) {
                      foundAssets = true;
                      const assetsValue = viewProps[assetsKey];
                      console.log(`\n    ✅ FOUND "${assetsKey}" property!`);
                      console.log(`    Type: ${typeof assetsValue}`);
                      console.log(`    Is null: ${assetsValue === null}`);
                      console.log(`    Is array: ${Array.isArray(assetsValue)}`);
                      
                      if (Array.isArray(assetsValue)) {
                        console.log(`    Array length: ${assetsValue.length}`);
                        if (assetsValue.length > 0) {
                          console.log(`    First element:`, JSON.stringify(assetsValue[0], null, 4));
                          
                          // Check if first element would match target map
                          const firstRef = assetsValue[0];
                          if (firstRef && typeof firstRef === "object") {
                            const refSpace = firstRef.space || firstRef.Space;
                            const refExtId = firstRef.externalId || firstRef.external_id || firstRef.ExternalId;
                            if (refSpace && refExtId) {
                              const refKey = `${refSpace}:${refExtId}`;
                              console.log(`    Reference key: "${refKey}"`);
                              console.log(`    Exists in target map: ${targetNodeMap.has(refKey)}`);
                            }
                          }
                        }
                      } else if (assetsValue !== null) {
                        console.log(`    Value:`, JSON.stringify(assetsValue, null, 4));
                      }
                    }
                  }
                });
              }
            });
            
            if (!foundAssets) {
              console.log(`  ❌ NO "assets" property found in this node`);
            }
          } else {
            console.log("  ❌ Node has no properties!");
          }
        });
      }

      // ===== Find connections by inspecting properties =====
      console.log("\n" + "=".repeat(80));
      console.log("🔗 SEARCHING FOR CONNECTIONS");
      console.log("=".repeat(80));
      console.log(`Looking for relation property: "${relationProperty}"`);
      
      let directRelationCount = 0;
      let nodesWithAssetsProperty = 0;
      let emptyAssetsArrays = 0;
      let nullAssetsValues = 0;
      let assetsWithReferences = 0;
      let referencesNotInMap = 0;
      
      // Helper function to process assets value and create connections
      const processAssetsValue = (
        value: unknown,
        sourceId: string,
        nodeIdx: number
      ) => {
        if (value === null || value === undefined) {
          nullAssetsValues++;
          return;
        }

        // Handle array of references
        if (Array.isArray(value)) {
          if (value.length === 0) {
            emptyAssetsArrays++;
            return;
          }

          assetsWithReferences++;

          value.forEach((ref) => {
            if (ref && typeof ref === "object") {
              let targetSpace: string | undefined;
              let targetExternalId: string | undefined;

              // Try ALL possible key formats
              if ("space" in ref && "externalId" in ref) {
                targetSpace = ref.space as string;
                targetExternalId = ref.externalId as string;
              } else if ("space" in ref && "external_id" in ref) {
                targetSpace = ref.space as string;
                targetExternalId = ref.external_id as string;
              } else if ("Space" in ref && "ExternalId" in ref) {
                targetSpace = ref.Space as string;
                targetExternalId = ref.ExternalId as string;
              }

              if (targetSpace && targetExternalId) {
                const targetId = `${targetSpace}:${targetExternalId}`;

                if (nodeIdx < 5 && directRelationCount < 10) {
                  console.log(`\n  Checking: "${targetId}"`);
                  console.log(`    In target map: ${targetNodeMap.has(targetId)}`);
                }

                if (targetNodeMap.has(targetId)) {
                  connections.push({
                    from: sourceId,
                    to: targetId,
                    fromType: sourceView.externalId,
                    toType: targetView.externalId,
                    connectionType: "direct-relation",
                  });
                  connectedSourceIds.add(sourceId);
                  connectedTargetIds.add(targetId);
                  directRelationCount++;
                } else {
                  referencesNotInMap++;
                }
              } else if (nodeIdx === 0) {
                console.log("⚠️ Unexpected reference format:", JSON.stringify(ref));
                console.log("   Keys found:", Object.keys(ref));
              }
            } else if (typeof ref === "string") {
              if (targetNodeMap.has(ref)) {
                connections.push({
                  from: sourceId,
                  to: ref,
                  fromType: sourceView.externalId,
                  toType: targetView.externalId,
                  connectionType: "direct-relation",
                });
                connectedSourceIds.add(sourceId);
                connectedTargetIds.add(ref);
                directRelationCount++;
              } else {
                referencesNotInMap++;
              }
            }
          });
        }
        // Handle single object reference
        else if (typeof value === "object") {
          assetsWithReferences++;
          let targetSpace: string | undefined;
          let targetExternalId: string | undefined;

          const obj = value as Record<string, unknown>;
          if ("space" in obj && "externalId" in obj) {
            targetSpace = obj.space as string;
            targetExternalId = obj.externalId as string;
          } else if ("space" in obj && "external_id" in obj) {
            targetSpace = obj.space as string;
            targetExternalId = obj.external_id as string;
          }

          if (targetSpace && targetExternalId) {
            const targetId = `${targetSpace}:${targetExternalId}`;

            if (targetNodeMap.has(targetId)) {
              connections.push({
                from: sourceId,
                to: targetId,
                fromType: sourceView.externalId,
                toType: targetView.externalId,
                connectionType: "direct-relation",
              });
              connectedSourceIds.add(sourceId);
              connectedTargetIds.add(targetId);
              directRelationCount++;
            } else {
              referencesNotInMap++;
            }
          }
        }
      };

      sourceNodes.forEach((sourceNode, nodeIdx) => {
        const sourceId = `${sourceNode.space}:${sourceNode.externalId}`;
        
        if (sourceNode.properties) {
          // Properties are DOUBLE-NESTED: { "space": { "view/version": { actual props } } }
          Object.entries(sourceNode.properties).forEach(([_spaceKey, spaceProps]) => {
            if (spaceProps && typeof spaceProps === "object") {
              // Second level - could be view/version OR could be actual properties
              Object.entries(spaceProps).forEach(([viewKey, viewProps]) => {
                // Check if this level has the assets property directly
                const viewKeyLower = viewKey.toLowerCase();
                if (viewKeyLower === "assets" || viewKeyLower === relationProperty.toLowerCase()) {
                  // This IS the assets property at spaceProps level
                  nodesWithAssetsProperty++;
                  processAssetsValue(viewProps, sourceId, nodeIdx);
                }
                // Otherwise, check if it's a nested view/version object
                else if (viewProps && typeof viewProps === "object" && !Array.isArray(viewProps)) {
                  // Third level - actual properties
                  Object.entries(viewProps as Record<string, unknown>).forEach(([propKey, value]) => {
                    const propKeyLower = propKey.toLowerCase();
                    if (propKeyLower === "assets" || propKeyLower === relationProperty.toLowerCase()) {
                      nodesWithAssetsProperty++;
                      processAssetsValue(value, sourceId, nodeIdx);
                    }
                  });
                }
              });
            }
          });
        }
      });
      
      // Summary statistics
      console.log("\n" + "=".repeat(80));
      console.log("📊 CONNECTION SEARCH SUMMARY");
      console.log("=".repeat(80));
      console.log(`Total source nodes: ${sourceNodes.length}`);
      console.log(`Nodes with '${relationProperty}' property: ${nodesWithAssetsProperty}`);
      console.log(`  - Empty arrays: ${emptyAssetsArrays}`);
      console.log(`  - Null/undefined values: ${nullAssetsValues}`);
      console.log(`  - With references: ${assetsWithReferences}`);
      console.log(`References NOT found in target map: ${referencesNotInMap}`);
      console.log(`Connections created: ${directRelationCount}`);

      console.log(`\n=== RESULTS ===`);
      console.log(`Direct relations found: ${directRelationCount}`);
      console.log(`Connected source nodes: ${connectedSourceIds.size}`);
      console.log(`Connected target nodes: ${connectedTargetIds.size}`);

      // ===== Additional Debug: If no connections, show detailed analysis =====
      if (directRelationCount === 0 && sourceNodes.length > 0) {
        console.warn("\n⚠️ NO CONNECTIONS FOUND - DETAILED ANALYSIS ⚠️");
        
        // Show ALL property names across first 3 source nodes (with double-nested structure)
        const allPropNames = new Set<string>();
        sourceNodes.slice(0, 3).forEach((node, idx) => {
          console.log(`\n--- Source Node ${idx + 1}: ${node.externalId} ---`);
          if (node.properties) {
            // First level - space
            Object.entries(node.properties).forEach(([spaceKey, spaceProps]) => {
              console.log(`  Space: "${spaceKey}"`);
              if (spaceProps && typeof spaceProps === "object") {
                // Second level - view/version
                Object.entries(spaceProps).forEach(([viewKey, viewProps]) => {
                  console.log(`    View: "${viewKey}"`);
                  if (viewProps && typeof viewProps === "object" && !Array.isArray(viewProps)) {
                    // Third level - actual properties
                    const propKeys = Object.keys(viewProps);
                    console.log(`    Properties: [${propKeys.join(", ")}]`);
                    propKeys.forEach((key) => {
                      allPropNames.add(key);
                    });
                  }
                });
              }
            });
          }
        });
        
        console.log("\nAll unique property names found:", Array.from(allPropNames));
        console.log("Expected relation property:", relationProperty);
        console.log("Relation property found:", allPropNames.has(relationProperty));
        
        // Check if assets property exists - with double-nested structure
        const firstNode = sourceNodes[0];
        if (firstNode.properties) {
          Object.entries(firstNode.properties).forEach(([spaceKey, spaceProps]) => {
            if (spaceProps && typeof spaceProps === "object") {
              Object.entries(spaceProps).forEach(([viewKey, viewProps]) => {
                if (viewProps && typeof viewProps === "object" && !Array.isArray(viewProps)) {
                  const typedViewProps = viewProps as Record<string, unknown>;
                  if (relationProperty in typedViewProps) {
                    const val = typedViewProps[relationProperty];
                    console.log(`\nProperty "${relationProperty}" found in "${spaceKey}/${viewKey}":`);
                    console.log("  Type:", typeof val);
                    console.log("  Is null:", val === null);
                    console.log("  Is array:", Array.isArray(val));
                    console.log("  Length (if array):", Array.isArray(val) ? (val as unknown[]).length : "N/A");
                    console.log("  Value:", JSON.stringify(val, null, 2));
                  }
                }
              });
            }
          });
        }
      }

      // Sample connections
      if (connections.length > 0) {
        console.log("\nSample connections (first 5):", connections.slice(0, 5));
      }

      return {
        sourceNodes,
        targetNodes,
        connections,
        sourceConnectedCount: connectedSourceIds.size,
        targetConnectedCount: connectedTargetIds.size,
        totalConnections: connections.length,
      };
    },
    enabled: !!client && !!sourceView && !!targetView,
    staleTime: 10 * 60 * 1000, // 10 minutes cache - prevents refetching
    gcTime: 30 * 60 * 1000, // 30 minutes garbage collection
    refetchOnWindowFocus: false, // Don't refetch on tab focus
    refetchOnMount: false, // Use cached data on remount
  });
}
