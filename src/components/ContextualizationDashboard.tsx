import { useState, useMemo, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { exportContextualization } from "../utils/exportContextualization";
import type { NodeDefinition } from "@cognite/sdk";

interface ViewConfig {
  space: string;
  externalId: string;
  version: string;
}

interface Connection {
  from: string;
  to: string;
  fromType: string;
  toType: string;
  connectionType: string;
}

interface ContextualizationDashboardProps {
  sourceNodes: NodeDefinition[];
  targetNodes: NodeDefinition[];
  connections: Connection[];
  sourceConnectedCount: number;
  targetConnectedCount: number;
  totalConnections: number;
  sourceView: ViewConfig;
  targetView: ViewConfig;
  projectName?: string;
  isLoading: boolean;
}

interface AssetWithConnections {
  node: NodeDefinition;
  id: string;
  name: string;
  connectedSources: string[];
  connectionCount: number;
}

export function ContextualizationDashboard({
  sourceNodes,
  targetNodes,
  connections,
  sourceConnectedCount,
  targetConnectedCount,
  totalConnections,
  sourceView,
  targetView,
  projectName,
  isLoading,
}: ContextualizationDashboardProps) {
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"connected" | "unconnected" | "all">("connected");

  // Memoized asset processing with connection info (cached)
  const assetsWithConnections = useMemo(() => {
    const assetConnectionMap = new Map<string, Set<string>>();

    targetNodes.forEach((node) => {
      const assetId = `${node.space}:${node.externalId}`;
      assetConnectionMap.set(assetId, new Set());
    });

    connections.forEach((conn) => {
      const assetId = conn.to;
      const sourceId = conn.from;
      if (assetConnectionMap.has(assetId)) {
        assetConnectionMap.get(assetId)!.add(sourceId);
      }
    });

    const result: AssetWithConnections[] = targetNodes.map((node) => {
      const assetId = `${node.space}:${node.externalId}`;
      const connectedSources = Array.from(assetConnectionMap.get(assetId) || []);
      
      let name = node.externalId;
      if (node.properties) {
        Object.values(node.properties).forEach((spaceProps) => {
          if (spaceProps && typeof spaceProps === "object") {
            Object.values(spaceProps).forEach((viewProps) => {
              if (viewProps && typeof viewProps === "object" && "name" in viewProps) {
                name = (viewProps as { name: string }).name || node.externalId;
              }
            });
          }
        });
      }

      return {
        node,
        id: assetId,
        name,
        connectedSources,
        connectionCount: connectedSources.length,
      };
    });

    return result.sort((a, b) => b.connectionCount - a.connectionCount);
  }, [targetNodes, connections]);

  // Filtered assets based on view mode and search
  const filteredAssets = useMemo(() => {
    let filtered = assetsWithConnections;

    if (viewMode === "connected") {
      filtered = filtered.filter((a) => a.connectionCount > 0);
    } else if (viewMode === "unconnected") {
      filtered = filtered.filter((a) => a.connectionCount === 0);
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (a) => a.name.toLowerCase().includes(term) || a.id.toLowerCase().includes(term)
      );
    }

    return filtered;
  }, [assetsWithConnections, viewMode, searchTerm]);

  const selectedAsset = useMemo(() => {
    if (!selectedAssetId) return null;
    return assetsWithConnections.find((a) => a.id === selectedAssetId) || null;
  }, [selectedAssetId, assetsWithConnections]);

  // Graph data for selected asset
  const graphData = useMemo(() => {
    if (!selectedAsset) return { nodes: [], links: [] };

    const maxNodes = Math.min(selectedAsset.connectedSources.length, 150);
    const limitedSources = selectedAsset.connectedSources.slice(0, maxNodes);

    const centerNode = {
      id: selectedAsset.id,
      label: selectedAsset.name,
      isCenter: true,
      color: "#10b981",
      size: 28,
      fx: 0,
      fy: 0,
    };

    const connectedNodes = limitedSources.map((sourceId, idx) => {
      const sourceNode = sourceNodes.find((n) => `${n.space}:${n.externalId}` === sourceId);
      let name = sourceId.split(":")[1] || sourceId;
      
      if (sourceNode?.properties) {
        Object.values(sourceNode.properties).forEach((spaceProps) => {
          if (spaceProps && typeof spaceProps === "object") {
            Object.values(spaceProps).forEach((viewProps) => {
              if (viewProps && typeof viewProps === "object" && "name" in viewProps) {
                name = (viewProps as { name: string }).name || name;
              }
            });
          }
        });
      }

      const angle = (2 * Math.PI * idx) / limitedSources.length;
      const radius = 130 + (idx % 4) * 35;

      return {
        id: sourceId,
        label: name,
        isCenter: false,
        color: "#3b82f6",
        size: 10,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      };
    });

    const links = connectedNodes.map((node) => ({
      source: node.id,
      target: centerNode.id,
    }));

    return { nodes: [centerNode, ...connectedNodes], links };
  }, [selectedAsset, sourceNodes]);

  const stats = useMemo(() => {
    const connected = assetsWithConnections.filter((a) => a.connectionCount > 0).length;
    const unconnected = assetsWithConnections.filter((a) => a.connectionCount === 0).length;
    const sourceConnectivity = sourceNodes.length > 0 ? (sourceConnectedCount / sourceNodes.length) * 100 : 0;
    const targetConnectivity = targetNodes.length > 0 ? (connected / targetNodes.length) * 100 : 0;
    
    return { connected, unconnected, sourceConnectivity, targetConnectivity };
  }, [assetsWithConnections, sourceNodes.length, targetNodes.length, sourceConnectedCount]);

  const handleExport = useCallback(() => {
    exportContextualization({
      sourceNodes,
      targetNodes,
      connections,
      sourceView,
      targetView,
      sourceConnectedCount,
      targetConnectedCount,
      projectName,
    });
  }, [sourceNodes, targetNodes, connections, sourceView, targetView, sourceConnectedCount, targetConnectedCount, projectName]);

  const getConnectionBadgeColor = (count: number) => {
    if (count >= 100) return "bg-gradient-to-r from-emerald-500 to-green-500 text-white";
    if (count >= 50) return "bg-gradient-to-r from-blue-500 to-cyan-500 text-white";
    if (count >= 10) return "bg-gradient-to-r from-violet-500 to-purple-500 text-white";
    if (count > 0) return "bg-gradient-to-r from-amber-500 to-orange-500 text-white";
    return "bg-slate-200 text-slate-600";
  };

  return (
    <div className="space-y-6">
      {/* Hero Stats Section */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 shadow-2xl">
        <div className="absolute inset-0 bg-grid-white/5" />
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
        
        <div className="relative">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">Contextualization Analysis</h2>
              <p className="text-slate-400 text-sm">
                {sourceView.externalId} → {targetView.externalId} relationships
              </p>
            </div>
            <Button 
              onClick={handleExport} 
              className="bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-600 hover:to-cyan-600 text-white font-semibold shadow-lg shadow-emerald-500/25"
            >
              📊 Export Report
            </Button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              label={sourceView.externalId}
              value={sourceNodes.length.toLocaleString()}
              subValue={`${stats.sourceConnectivity.toFixed(1)}% linked`}
              icon="📈"
              gradient="from-blue-500 to-cyan-500"
            />
            <StatCard
              label={targetView.externalId}
              value={targetNodes.length.toLocaleString()}
              subValue={`${stats.targetConnectivity.toFixed(1)}% have links`}
              icon="🏭"
              gradient="from-emerald-500 to-green-500"
            />
            <StatCard
              label="Total Connections"
              value={totalConnections.toLocaleString()}
              subValue="direct relations"
              icon="🔗"
              gradient="from-violet-500 to-purple-500"
            />
            <StatCard
              label="Health Score"
              value={`${stats.sourceConnectivity.toFixed(0)}%`}
              subValue={stats.sourceConnectivity >= 80 ? "Excellent" : stats.sourceConnectivity >= 50 ? "Good" : "Needs Work"}
              icon={stats.sourceConnectivity >= 80 ? "✅" : stats.sourceConnectivity >= 50 ? "⚡" : "⚠️"}
              gradient={stats.sourceConnectivity >= 80 ? "from-emerald-500 to-green-500" : stats.sourceConnectivity >= 50 ? "from-amber-500 to-orange-500" : "from-red-500 to-rose-500"}
            />
          </div>
        </div>
      </div>

      {/* Quick Stats Bar */}
      <div className="flex flex-wrap gap-3">
        <Badge className="px-4 py-2 text-sm bg-emerald-100 text-emerald-800 hover:bg-emerald-200 cursor-default">
          ✅ {stats.connected.toLocaleString()} Contextualized Assets
        </Badge>
        <Badge className="px-4 py-2 text-sm bg-red-100 text-red-800 hover:bg-red-200 cursor-default">
          ❌ {stats.unconnected.toLocaleString()} Uncontextualized Assets
        </Badge>
        <Badge className="px-4 py-2 text-sm bg-blue-100 text-blue-800 hover:bg-blue-200 cursor-default">
          📊 {sourceConnectedCount.toLocaleString()} Linked {sourceView.externalId}
        </Badge>
      </div>

      {/* Main Content */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Asset Cards Section */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="border-0 shadow-xl bg-white/80 backdrop-blur">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-bold">{targetView.externalId} Explorer</CardTitle>
                  <CardDescription>Select an asset to view connections</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Search */}
              <div className="relative">
                <Input
                  placeholder={`🔍 Search ${targetView.externalId}...`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-11 pl-4 pr-4 border-slate-200 bg-slate-50 focus:bg-white transition-colors"
                />
              </div>

              {/* View Mode Tabs */}
              <div className="flex gap-2 p-1 bg-slate-100 rounded-xl">
                <TabButton
                  active={viewMode === "connected"}
                  onClick={() => setViewMode("connected")}
                  icon="✅"
                  label={`Good (${stats.connected})`}
                  color="emerald"
                />
                <TabButton
                  active={viewMode === "unconnected"}
                  onClick={() => setViewMode("unconnected")}
                  icon="❌"
                  label={`Bad (${stats.unconnected})`}
                  color="red"
                />
                <TabButton
                  active={viewMode === "all"}
                  onClick={() => setViewMode("all")}
                  icon="📋"
                  label={`All (${targetNodes.length})`}
                  color="slate"
                />
              </div>

              <Separator />

              {/* Asset Cards Grid */}
              <div className="h-[480px] overflow-y-auto pr-2 space-y-2">
                {filteredAssets.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-slate-400">
                    <div className="text-5xl mb-4">🔍</div>
                    <div className="font-medium">No assets found</div>
                    <div className="text-sm">Try adjusting your filters</div>
                  </div>
                ) : (
                  filteredAssets.map((asset, idx) => (
                    <AssetCard
                      key={asset.id}
                      asset={asset}
                      isSelected={selectedAssetId === asset.id}
                      onClick={() => setSelectedAssetId(asset.id)}
                      rank={viewMode === "connected" ? idx + 1 : undefined}
                      badgeColor={getConnectionBadgeColor(asset.connectionCount)}
                    />
                  ))
                )}
              </div>

              {/* Footer */}
              <div className="text-center text-xs text-slate-500 pt-2 border-t">
                Showing {filteredAssets.length} of {targetNodes.length} assets
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Graph Visualization */}
        <div className="lg:col-span-3">
          <Card className="border-0 shadow-xl bg-white/80 backdrop-blur h-full">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-bold">
                    {selectedAsset ? (
                      <span className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
                        {selectedAsset.name}
                      </span>
                    ) : (
                      "Connection Graph"
                    )}
                  </CardTitle>
                  <CardDescription>
                    {selectedAsset
                      ? `${selectedAsset.connectionCount.toLocaleString()} ${sourceView.externalId} connected`
                      : "Select an asset to visualize its connections"}
                  </CardDescription>
                </div>
                {selectedAsset && (
                  <Badge className={getConnectionBadgeColor(selectedAsset.connectionCount) + " text-lg px-4 py-2"}>
                    {selectedAsset.connectionCount}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[550px] rounded-xl overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 shadow-inner">
                {isLoading ? (
                  <LoadingState />
                ) : !selectedAsset ? (
                  <EmptyState viewName={targetView.externalId} />
                ) : selectedAsset.connectionCount === 0 ? (
                  <NoConnectionsState viewName={sourceView.externalId} />
                ) : (
                  <FocusedGraph
                    graphData={graphData}
                    sourceViewName={sourceView.externalId}
                    targetViewName={targetView.externalId}
                    totalConnections={selectedAsset.connectionCount}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// Sub-components
function StatCard({ label, value, subValue, icon, gradient }: {
  label: string;
  value: string;
  subValue: string;
  icon: string;
  gradient: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl bg-white/10 backdrop-blur-sm p-4 border border-white/10">
      <div className={`absolute -top-4 -right-4 w-16 h-16 rounded-full bg-gradient-to-br ${gradient} opacity-20 blur-xl`} />
      <div className="relative">
        <div className="text-2xl mb-2">{icon}</div>
        <div className="text-2xl font-bold text-white">{value}</div>
        <div className="text-xs text-slate-400 mt-1">{label}</div>
        <div className={`text-xs font-medium bg-gradient-to-r ${gradient} bg-clip-text text-transparent`}>
          {subValue}
        </div>
      </div>
    </div>
  );
}

function TabButton({ active, onClick, icon, label, color }: {
  active: boolean;
  onClick: () => void;
  icon: string;
  label: string;
  color: string;
}) {
  const colorClasses: Record<string, string> = {
    emerald: "bg-emerald-500 text-white shadow-emerald-500/25",
    red: "bg-red-500 text-white shadow-red-500/25",
    slate: "bg-slate-700 text-white shadow-slate-500/25",
  };

  return (
    <button
      onClick={onClick}
      className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
        active
          ? `${colorClasses[color]} shadow-lg`
          : "text-slate-600 hover:bg-white/50"
      }`}
    >
      {icon} {label}
    </button>
  );
}

function AssetCard({ asset, isSelected, onClick, rank, badgeColor }: {
  asset: AssetWithConnections;
  isSelected: boolean;
  onClick: () => void;
  rank?: number;
  badgeColor: string;
}) {
  return (
    <div
      onClick={onClick}
      className={`
        group relative p-4 rounded-xl cursor-pointer transition-all duration-200
        ${isSelected
          ? "bg-gradient-to-r from-emerald-50 to-cyan-50 border-2 border-emerald-400 shadow-lg shadow-emerald-500/10"
          : "bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 hover:shadow-md"
        }
      `}
    >
      {rank && (
        <div className="absolute -top-2 -left-2 w-6 h-6 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white text-xs font-bold flex items-center justify-center shadow-lg">
          {rank}
        </div>
      )}
      
      <div className="flex items-center gap-3">
        <div className={`
          w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold
          ${asset.connectionCount > 0 
            ? "bg-gradient-to-br from-emerald-400 to-cyan-500 text-white" 
            : "bg-slate-200 text-slate-500"
          }
        `}>
          {asset.connectionCount > 0 ? "🏭" : "⚠️"}
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-slate-800 truncate group-hover:text-emerald-700 transition-colors" title={asset.name}>
            {asset.name}
          </div>
          <div className="text-xs text-slate-500 truncate" title={asset.id}>
            {asset.id.split(":")[1]}
          </div>
        </div>
        
        <div className={`px-3 py-1.5 rounded-full text-sm font-bold ${badgeColor} shadow-sm`}>
          {asset.connectionCount}
        </div>
      </div>
      
      {isSelected && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
        </div>
      )}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center">
        <div className="w-16 h-16 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mx-auto mb-4" />
        <div className="text-white font-medium">Loading visualization...</div>
      </div>
    </div>
  );
}

function EmptyState({ viewName }: { viewName: string }) {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center max-w-xs">
        <div className="text-7xl mb-6 animate-bounce">👆</div>
        <div className="text-xl font-bold text-white mb-2">Select an Asset</div>
        <div className="text-slate-400 text-sm">
          Choose an {viewName} from the list to visualize its connections
        </div>
      </div>
    </div>
  );
}

function NoConnectionsState({ viewName }: { viewName: string }) {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center max-w-xs">
        <div className="text-7xl mb-6">🔗</div>
        <div className="text-xl font-bold text-white mb-2">No Connections</div>
        <div className="text-slate-400 text-sm">
          This asset has no linked {viewName}
        </div>
        <Badge className="mt-4 bg-red-500/20 text-red-300 border border-red-500/30">
          ❌ Uncontextualized
        </Badge>
      </div>
    </div>
  );
}

// Focused Graph Component
import ForceGraph2D, { ForceGraphMethods } from "react-force-graph-2d";
import { useRef, useEffect } from "react";

interface GraphNode {
  id: string;
  label: string;
  isCenter: boolean;
  color: string;
  size: number;
  x?: number;
  y?: number;
  fx?: number;
  fy?: number;
}

interface GraphLink {
  source: string | GraphNode;
  target: string | GraphNode;
}

function FocusedGraph({ graphData, sourceViewName, targetViewName, totalConnections }: {
  graphData: { nodes: GraphNode[]; links: GraphLink[] };
  sourceViewName: string;
  targetViewName: string;
  totalConnections: number;
}) {
  const graphRef = useRef<ForceGraphMethods<GraphNode, GraphLink>>();

  useEffect(() => {
    if (graphRef.current) {
      setTimeout(() => {
        graphRef.current?.zoomToFit(500, 60);
      }, 300);
    }
  }, [graphData]);

  const paintNode = useCallback((node: GraphNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
    const x = node.x || 0;
    const y = node.y || 0;
    const size = node.size || 10;
    const label = node.label || "";

    // Glow for center
    if (node.isCenter) {
      const glow = ctx.createRadialGradient(x, y, size, x, y, size * 3);
      glow.addColorStop(0, "rgba(16, 185, 129, 0.5)");
      glow.addColorStop(1, "rgba(16, 185, 129, 0)");
      ctx.beginPath();
      ctx.arc(x, y, size * 3, 0, 2 * Math.PI);
      ctx.fillStyle = glow;
      ctx.fill();
    }

    // Node
    ctx.beginPath();
    ctx.arc(x, y, size, 0, 2 * Math.PI);
    
    const gradient = ctx.createRadialGradient(x - size/3, y - size/3, 0, x, y, size);
    if (node.isCenter) {
      gradient.addColorStop(0, "#34d399");
      gradient.addColorStop(1, "#059669");
    } else {
      gradient.addColorStop(0, "#60a5fa");
      gradient.addColorStop(1, "#2563eb");
    }
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.strokeStyle = node.isCenter ? "#047857" : "#1d4ed8";
    ctx.lineWidth = node.isCenter ? 3 : 1;
    ctx.stroke();

    // Label
    const fontSize = Math.max(8, (node.isCenter ? 12 : 9) / globalScale);
    ctx.font = `${node.isCenter ? "600 " : ""}${fontSize}px system-ui`;
    ctx.textAlign = "center";

    const maxLen = node.isCenter ? 22 : 15;
    const displayLabel = label.length > maxLen ? label.slice(0, maxLen) + "…" : label;

    const textWidth = ctx.measureText(displayLabel).width;
    const labelY = y + size + fontSize / 2 + 5;

    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.beginPath();
    ctx.roundRect(x - textWidth / 2 - 3, labelY - fontSize / 2 - 2, textWidth + 6, fontSize + 4, 3);
    ctx.fill();

    ctx.fillStyle = node.isCenter ? "#a7f3d0" : "#bfdbfe";
    ctx.fillText(displayLabel, x, labelY);
  }, []);

  const paintLink = useCallback((link: GraphLink, ctx: CanvasRenderingContext2D) => {
    const source = link.source as GraphNode;
    const target = link.target as GraphNode;
    if (!source?.x || !target?.x) return;

    const gradient = ctx.createLinearGradient(source.x, source.y || 0, target.x, target.y || 0);
    gradient.addColorStop(0, "rgba(96, 165, 250, 0.4)");
    gradient.addColorStop(1, "rgba(16, 185, 129, 0.4)");

    ctx.beginPath();
    ctx.moveTo(source.x, source.y || 0);
    ctx.lineTo(target.x, target.y || 0);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1;
    ctx.stroke();
  }, []);

  const displayedCount = Math.min(graphData.nodes.length - 1, 150);

  return (
    <div className="relative w-full h-full">
      {/* Legend */}
      <div className="absolute top-4 left-4 z-10 bg-slate-900/90 backdrop-blur rounded-xl p-4 text-sm space-y-3 border border-slate-700/50 shadow-2xl">
        <div className="font-bold text-white border-b border-slate-700 pb-2">Legend</div>
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-lg shadow-emerald-500/30" />
          <span className="text-emerald-300">{targetViewName}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 shadow-lg shadow-blue-500/30" />
          <span className="text-blue-300">{sourceViewName}</span>
        </div>
      </div>

      {/* Count */}
      <div className="absolute top-4 right-4 z-10 bg-gradient-to-br from-emerald-500 to-cyan-500 rounded-xl px-5 py-3 shadow-2xl shadow-emerald-500/30">
        <div className="text-3xl font-black text-white">{displayedCount}</div>
        <div className="text-xs text-emerald-100">{sourceViewName}</div>
        {totalConnections > 150 && (
          <div className="text-xs text-yellow-200 mt-1">of {totalConnections}</div>
        )}
      </div>

      {/* Help */}
      <div className="absolute bottom-4 left-4 z-10 bg-slate-800/80 backdrop-blur rounded-lg px-3 py-2 text-xs text-slate-400">
        🖱️ Drag • Scroll zoom • Double-click center
      </div>

      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        backgroundColor="transparent"
        nodeCanvasObject={paintNode}
        nodePointerAreaPaint={(node: GraphNode, color, ctx) => {
          ctx.beginPath();
          ctx.arc(node.x || 0, node.y || 0, (node.size || 10) + 5, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.fill();
        }}
        linkCanvasObject={paintLink}
        enableNodeDrag={true}
        enableZoomInteraction={true}
        enablePanInteraction={true}
        d3AlphaDecay={0.02}
        d3VelocityDecay={0.4}
        warmupTicks={80}
        cooldownTicks={150}
        onNodeDragEnd={(node: GraphNode) => {
          if (node.isCenter) {
            node.fx = node.x;
            node.fy = node.y;
          }
        }}
      />
    </div>
  );
}
