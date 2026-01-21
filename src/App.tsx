import { useState } from "react";
import { useDune } from "@cognite/dune";
import { useContextualization } from "./hooks/useContextualization";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ContextualizationDashboard } from "./components/ContextualizationDashboard";

interface ViewConfig {
  space: string;
  externalId: string;
  version: string;
}

function App() {
  const { sdk, isLoading: isDuneLoading } = useDune();

  // Default views
  const [sourceView, setSourceView] = useState<ViewConfig>({
    space: "ecdm_model",
    externalId: "TimeSeriesExt",
    version: "1.0.0",
  });

  const [targetView, setTargetView] = useState<ViewConfig>({
    space: "ecdm_model",
    externalId: "Asset",
    version: "1.0.0",
  });

  // Relation property name (the property in source view that holds references to target)
  const [relationProperty, setRelationProperty] = useState("assets");

  const {
    data: contextualizationData,
    isLoading: isContextualizationLoading,
    error: contextualizationError,
    refetch,
  } = useContextualization(sdk, {
    sourceView,
    targetView,
    relationProperty,
    limit: -1, // -1 means fetch all records
  });

  if (isDuneLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="text-lg font-semibold">Initializing Cognite connection...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-white shadow-sm">
        <div className="container mx-auto px-4 py-5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Contextualization Dashboard
              </h1>
              <p className="text-sm text-gray-600 mt-1.5">
                Project: <span className="font-medium">{sdk.project}</span>
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isContextualizationLoading}
              className="border-gray-300 hover:bg-gray-50"
            >
              Refresh
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-6">
        <div className="grid gap-6 lg:grid-cols-4">
          {/* View Configuration Panel */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle>View Configuration</CardTitle>
                <CardDescription>Configure source and target views</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Source View */}
                <div className="space-y-3">
                  <Label className="text-sm font-semibold">Source View</Label>
                  <div className="space-y-2">
                    <div>
                      <Label htmlFor="source-space" className="text-xs text-muted-foreground">
                        Space
                      </Label>
                      <Input
                        id="source-space"
                        value={sourceView.space}
                        onChange={(e) =>
                          setSourceView({ ...sourceView, space: e.target.value })
                        }
                        placeholder="e.g., ecdm_model"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="source-externalId" className="text-xs text-muted-foreground">
                        External ID
                      </Label>
                      <Input
                        id="source-externalId"
                        value={sourceView.externalId}
                        onChange={(e) =>
                          setSourceView({ ...sourceView, externalId: e.target.value })
                        }
                        placeholder="e.g., TimeSeriesExt"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="source-version" className="text-xs text-muted-foreground">
                        Version
                      </Label>
                      <Input
                        id="source-version"
                        value={sourceView.version}
                        onChange={(e) =>
                          setSourceView({ ...sourceView, version: e.target.value })
                        }
                        placeholder="e.g., 1.0.0"
                        className="mt-1"
                      />
                    </div>
                  </div>
                </div>

                {/* Target View */}
                <div className="space-y-3">
                  <Label className="text-sm font-semibold">Target View</Label>
                  <div className="space-y-2">
                    <div>
                      <Label htmlFor="target-space" className="text-xs text-muted-foreground">
                        Space
                      </Label>
                      <Input
                        id="target-space"
                        value={targetView.space}
                        onChange={(e) =>
                          setTargetView({ ...targetView, space: e.target.value })
                        }
                        placeholder="e.g., ecdm_model"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="target-externalId" className="text-xs text-muted-foreground">
                        External ID
                      </Label>
                      <Input
                        id="target-externalId"
                        value={targetView.externalId}
                        onChange={(e) =>
                          setTargetView({ ...targetView, externalId: e.target.value })
                        }
                        placeholder="e.g., Asset"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="target-version" className="text-xs text-muted-foreground">
                        Version
                      </Label>
                      <Input
                        id="target-version"
                        value={targetView.version}
                        onChange={(e) =>
                          setTargetView({ ...targetView, version: e.target.value })
                        }
                        placeholder="e.g., 1.0.0"
                        className="mt-1"
                      />
                    </div>
                  </div>
                </div>

                {/* Relation Property */}
                <div className="space-y-3 pt-4 border-t">
                  <Label className="text-sm font-semibold">Relation Property</Label>
                  <div>
                    <Label htmlFor="relation-property" className="text-xs text-muted-foreground">
                      Property name in source that references target
                    </Label>
                    <Input
                      id="relation-property"
                      value={relationProperty}
                      onChange={(e) => setRelationProperty(e.target.value)}
                      placeholder="e.g., assets"
                      className="mt-1"
                    />
                  </div>
                </div>

                {/* Preset Examples */}
                <div className="space-y-2 pt-4 border-t">
                  <Label className="text-xs font-semibold text-muted-foreground">
                    Quick Presets
                  </Label>
                  <div className="space-y-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start text-xs"
                      onClick={() => {
                        setSourceView({
                          space: "ecdm_model",
                          externalId: "TimeSeriesExt",
                          version: "1.0.0",
                        });
                        setTargetView({
                          space: "ecdm_model",
                          externalId: "Asset",
                          version: "1.0.0",
                        });
                        setRelationProperty("assets");
                      }}
                    >
                      TimeSeries → Asset (assets)
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start text-xs"
                      onClick={() => {
                        setSourceView({
                          space: "ecdm_model",
                          externalId: "Asset",
                          version: "1.0.0",
                        });
                        setTargetView({
                          space: "ecdm_model",
                          externalId: "Asset",
                          version: "1.0.0",
                        });
                        setRelationProperty("parent");
                      }}
                    >
                      Asset → Asset (parent)
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start text-xs"
                      onClick={() => {
                        setSourceView({
                          space: "cdf_cdm",
                          externalId: "CogniteFile",
                          version: "v1",
                        });
                        setTargetView({
                          space: "cdf_cdm",
                          externalId: "CogniteAsset",
                          version: "v1",
                        });
                        setRelationProperty("asset");
                      }}
                    >
                      CogniteFile → CogniteAsset (asset)
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Dashboard */}
          <div className="lg:col-span-3">
            {contextualizationError && (
              <Card className="border-red-200 bg-red-50 mb-6">
                <CardContent className="pt-6">
                  <div className="text-red-800">
                    <div className="font-semibold mb-2">Error loading data</div>
                    <div className="text-sm">
                      {contextualizationError instanceof Error
                        ? contextualizationError.message
                        : "Unknown error occurred"}
                    </div>
                    <div className="text-xs mt-2">
                      Check browser console (F12) for more details
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {isContextualizationLoading && (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center">
                    <div className="text-lg font-semibold mb-2">Loading contextualization data...</div>
                    <div className="text-sm text-muted-foreground">
                      Fetching nodes and analyzing connections. This may take a moment.
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {contextualizationData && !isContextualizationLoading && (
              <ContextualizationDashboard
                sourceNodes={contextualizationData.sourceNodes}
                targetNodes={contextualizationData.targetNodes}
                connections={contextualizationData.connections}
                sourceConnectedCount={contextualizationData.sourceConnectedCount}
                targetConnectedCount={contextualizationData.targetConnectedCount}
                totalConnections={contextualizationData.totalConnections}
                sourceView={sourceView}
                targetView={targetView}
                projectName={sdk.project}
                isLoading={isContextualizationLoading}
              />
            )}

            {!contextualizationData && !isContextualizationLoading && !contextualizationError && (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center text-muted-foreground">
                    <div className="text-lg font-semibold mb-2">Ready to Load</div>
                    <div className="text-sm">
                      Click "Refresh" or wait for data to load automatically.
                    </div>
                    <div className="text-xs mt-2">
                      Source: {sourceView.space}:{sourceView.externalId}:{sourceView.version}
                      <br />
                      Target: {targetView.space}:{targetView.externalId}:{targetView.version}
                    </div>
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
