import { useState, useEffect } from "react";
import { useDune } from "@cognite/dune";
import { useInstances } from "./hooks/useInstances";
import { useSpaces } from "./hooks/useSpaces";
import { useSpaceAnalysis } from "./hooks/useSpaceAnalysis";
import { GraphVisualization } from "./components/GraphVisualization";
import { ConnectivityStats } from "./components/ConnectivityStats";
import { NodeDetails } from "./components/NodeDetails";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { NodeDefinition, Asset, Timeseries } from "@cognite/sdk";

function App() {
  const { sdk, isLoading: isDuneLoading } = useDune();
  const [selectedSpace, setSelectedSpace] = useState<string>("all");
  const [showConnected, setShowConnected] = useState(true);
  const [showUnconnected, setShowUnconnected] = useState(true);
  const [selectedNode, setSelectedNode] = useState<NodeDefinition | Asset | Timeseries | null>(null);

  const { data: spaces, isLoading: isSpacesLoading } = useSpaces(sdk);
  const { data: spaceAnalysis } = useSpaceAnalysis(sdk);

  // Auto-select suggested space if available and no space is selected
  useEffect(() => {
    if (
      spaceAnalysis?.suggestedSpace &&
      selectedSpace === "all" &&
      !isSpacesLoading
    ) {
      setSelectedSpace(spaceAnalysis.suggestedSpace);
    }
  }, [spaceAnalysis?.suggestedSpace, selectedSpace, isSpacesLoading]);
  const {
    data: instancesData,
    isLoading: isInstancesLoading,
    error: instancesError,
    refetch,
  } = useInstances(sdk, {
    space: selectedSpace === "all" ? undefined : selectedSpace,
  });

  if (isDuneLoading || isSpacesLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-lg font-semibold">Loading...</div>
          <div className="text-sm text-muted-foreground mt-2">
            Connecting to Cognite Data Fusion
          </div>
        </div>
      </div>
    );
  }

  if (!sdk) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-lg font-semibold text-destructive">
            Failed to initialize Cognite client
          </div>
        </div>
      </div>
    );
  }

  const isLoading = isInstancesLoading;
  const error = instancesError;

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-white shadow-sm">
        <div className="container mx-auto px-4 py-5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Contextualization Visualization</h1>
              <p className="text-sm text-gray-600 mt-1.5">
                Project: <span className="font-medium">{sdk.project}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isLoading}
                className="border-gray-300 hover:bg-gray-50"
              >
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-6">
        <div className="grid gap-6 lg:grid-cols-4">
          {/* Left sidebar - Filters and Details */}
          <div className="lg:col-span-1 space-y-4">
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Filters</CardTitle>
                <CardDescription className="text-xs">Filter the visualization</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="w-full">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium block text-foreground">
                      Space
                    </label>
                    {spaceAnalysis?.suggestedSpace && 
                     spaceAnalysis.suggestedSpace !== selectedSpace && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedSpace(spaceAnalysis.suggestedSpace!)}
                        className="h-6 text-xs px-2"
                      >
                        Use suggested
                      </Button>
                    )}
                  </div>
                  <Select
                    value={selectedSpace}
                    onValueChange={setSelectedSpace}
                    disabled={isLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select space" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[300px] bg-white border-gray-200 shadow-xl">
                      <SelectItem value="all">
                        <div className="flex items-center gap-2 w-full min-w-0">
                          <span className="truncate font-medium">All Spaces</span>
                        </div>
                      </SelectItem>
                      {spaces?.map((space) => {
                        const analysis = spaceAnalysis?.spaces.find(
                          (s) => s.space === space
                        );
                        const isSuggested = space === spaceAnalysis?.suggestedSpace;
                        return (
                          <SelectItem key={space} value={space}>
                            <div className="flex items-center gap-2 w-full min-w-0 pr-6">
                              <span className="truncate flex-1 min-w-0 text-left">{space}</span>
                              {isSuggested && (
                                <Badge variant="default" className="text-xs shrink-0 ml-auto">
                                  Suggested
                                </Badge>
                              )}
                              {analysis && analysis.edgeCount > 0 && !isSuggested && (
                                <Badge variant="secondary" className="text-xs shrink-0 ml-auto">
                                  {analysis.edgeCount} edges
                                </Badge>
                              )}
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  {spaceAnalysis?.suggestedSpace && (
                    <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <div className="text-xs font-semibold text-blue-900 mb-1.5 flex items-center gap-1">
                        <span>💡</span>
                        <span>Suggested Space</span>
                      </div>
                      <div className="text-xs text-blue-800 space-y-1.5">
                        <div className="truncate font-medium">
                          {spaceAnalysis.suggestedSpace}
                        </div>
                        {(() => {
                          const suggested = spaceAnalysis.spaces.find(
                            (s) => s.space === spaceAnalysis.suggestedSpace
                          );
                          return suggested ? (
                            <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-blue-700">
                              <span className="px-1.5 py-0.5 bg-blue-100 rounded">{suggested.nodeCount} nodes</span>
                              <span className="px-1.5 py-0.5 bg-blue-100 rounded">{suggested.edgeCount} edges</span>
                              <span className="px-1.5 py-0.5 bg-blue-100 rounded">{suggested.connectivityPercentage.toFixed(1)}% connected</span>
                            </div>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  )}
                </div>

                <Separator />

                <div>
                  <label className="text-sm font-medium mb-2.5 block text-foreground">
                    Node Visibility
                  </label>
                  <div className="space-y-2.5">
                    <div className="flex items-center space-x-2.5">
                      <input
                        type="checkbox"
                        id="show-connected"
                        checked={showConnected}
                        onChange={(e) => setShowConnected(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-2 focus:ring-primary cursor-pointer"
                      />
                      <label
                        htmlFor="show-connected"
                        className="text-sm flex items-center gap-2 cursor-pointer"
                      >
                        <Badge variant="default" className="text-xs bg-green-100 text-green-800 border-green-200">
                          Connected
                        </Badge>
                      </label>
                    </div>
                    <div className="flex items-center space-x-2.5">
                      <input
                        type="checkbox"
                        id="show-unconnected"
                        checked={showUnconnected}
                        onChange={(e) => setShowUnconnected(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-2 focus:ring-primary cursor-pointer"
                      />
                      <label
                        htmlFor="show-unconnected"
                        className="text-sm flex items-center gap-2 cursor-pointer"
                      >
                        <Badge variant="destructive" className="text-xs bg-red-100 text-red-800 border-red-200">
                          Isolated
                        </Badge>
                      </label>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <NodeDetails
              node={selectedNode}
              connectedNodeIds={instancesData?.connectedNodeIds || new Set()}
            />
          </div>

          {/* Main content - Graph and Stats */}
          <div className="lg:col-span-3 space-y-6">
            {error && (
              <Card className="border-destructive">
                <CardContent className="pt-6">
                  <div className="text-destructive">
                    <div className="font-semibold">Error loading data</div>
                    <div className="text-sm mt-1">
                      {error instanceof Error ? error.message : "Unknown error"}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {instancesData && (
              <>
                {instancesData.connections.length === 0 && 
                 instancesData.nodes.length > 0 && 
                 instancesData.assets.length === 0 && 
                 instancesData.timeseries.length === 0 && (
                  <Card className="border-yellow-200 bg-yellow-50">
                    <CardContent className="pt-6">
                      <div className="text-yellow-800">
                        <div className="font-semibold mb-2">⚠️ No Connections Found</div>
                        <div className="text-sm">
                          Found {instancesData.nodes.length} nodes but 0 connections. This could mean:
                          <ul className="list-disc list-inside mt-2 space-y-1">
                            <li>There are no relationships (edges) defined in this space</li>
                            <li>No assets or time series are connected to these nodes</li>
                            <li>Try selecting "All Spaces" to see cross-space relationships</li>
                          </ul>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
                <ConnectivityStats
                  nodes={instancesData.nodes}
                  edges={instancesData.edges}
                  assets={instancesData.assets}
                  timeseries={instancesData.timeseries}
                  connections={instancesData.connections}
                  connectedNodeIds={instancesData.connectedNodeIds}
                  unconnectedNodeIds={instancesData.unconnectedNodeIds}
                  connectedAssetIds={instancesData.connectedAssetIds}
                  connectedTimeseriesIds={instancesData.connectedTimeseriesIds}
                />

                <Card>
                  <CardHeader>
                    <CardTitle>Graph Visualization</CardTitle>
                    <CardDescription>
                      Interactive graph showing relationships between nodes (green/red), assets (blue), and time series (orange). 
                      Connections include data model edges, asset hierarchies, and cross-resource links.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[600px] border rounded-lg overflow-hidden">
                      {isLoading ? (
                        <div className="flex items-center justify-center h-full">
                          <div className="text-center">
                            <div className="text-lg font-semibold">
                              Loading graph data...
                            </div>
                          </div>
                        </div>
                      ) : (
                        <GraphVisualization
                          nodes={instancesData.nodes}
                          edges={instancesData.edges}
                          assets={instancesData.assets}
                          timeseries={instancesData.timeseries}
                          connections={instancesData.connections}
                          connectedNodeIds={instancesData.connectedNodeIds}
                          showConnected={showConnected}
                          showUnconnected={showUnconnected}
                          selectedNodeId={
                            selectedNode
                              ? selectedNode && 'space' in selectedNode
                                ? `node:${selectedNode.space}:${selectedNode.externalId}`
                                : selectedNode && 'id' in selectedNode && 'name' in selectedNode
                                  ? `asset:${selectedNode.id}`
                                  : selectedNode && 'id' in selectedNode && 'externalId' in selectedNode
                                    ? `timeseries:${selectedNode.id}`
                                    : null
                              : null
                          }
                          onNodeClick={setSelectedNode}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {!instancesData && !isLoading && !error && (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center text-muted-foreground">
                    No data available. Make sure you have nodes and edges in
                    your data model.
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
