import { useMemo, useRef, useEffect } from "react";
import ForceGraph2D from "react-force-graph-2d";
import type { NodeDefinition, EdgeDefinition, Asset, Timeseries } from "@cognite/sdk";

interface Connection {
  from: string;
  to: string;
  type: "edge" | "asset-relation" | "timeseries-asset" | "node-asset" | "node-timeseries" | "direct-relation";
}

interface GraphNode {
  id: string;
  label: string;
  type: "node" | "asset" | "timeseries";
  isConnected: boolean;
  data: NodeDefinition | Asset | Timeseries;
}

interface GraphLink {
  source: string;
  target: string;
  type: string;
  color: string;
}

interface GraphVisualizationProps {
  nodes: NodeDefinition[];
  edges: EdgeDefinition[];
  assets: Asset[];
  timeseries: Timeseries[];
  connections: Connection[];
  connectedNodeIds: Set<string>;
  showConnected: boolean;
  showUnconnected: boolean;
  selectedNodeId?: string | null;
  onNodeClick?: (data: NodeDefinition | Asset | Timeseries | null) => void;
}

export function GraphVisualization({
  nodes,
  edges,
  assets,
  timeseries,
  connections,
  connectedNodeIds,
  showConnected,
  showUnconnected,
  selectedNodeId,
  onNodeClick,
}: GraphVisualizationProps) {
  const graphRef = useRef<any>();

  // Transform all entities and connections for the graph
  const { graphNodes, graphLinks } = useMemo(() => {
    const nodeMap = new Map<string, GraphNode>();
    const allConnections = new Set<string>();

    // Add data modeling nodes
    nodes.forEach((node) => {
      const nodeId = `node:${node.space}:${node.externalId}`;
      const isConnected = connectedNodeIds.has(`${node.space}:${node.externalId}`);
      
      if ((isConnected && showConnected) || (!isConnected && showUnconnected)) {
        nodeMap.set(nodeId, {
          id: nodeId,
          label: node.externalId,
          type: "node",
          isConnected,
          data: node,
        });
      }
    });

    // Add assets
    assets.forEach((asset) => {
      const assetId = `asset:${asset.id}`;
      const isConnected = connections.some(
        (c) => c.from === assetId || c.to === assetId
      );
      
      if ((isConnected && showConnected) || (!isConnected && showUnconnected)) {
        nodeMap.set(assetId, {
          id: assetId,
          label: asset.name || asset.externalId || `Asset ${asset.id}`,
          type: "asset",
          isConnected,
          data: asset,
        });
      }
    });

    // Add time series
    timeseries.forEach((ts) => {
      const tsId = `timeseries:${ts.id}`;
      const isConnected = connections.some(
        (c) => c.from === tsId || c.to === tsId
      );
      
      if ((isConnected && showConnected) || (!isConnected && showUnconnected)) {
        nodeMap.set(tsId, {
          id: tsId,
          label: ts.name || ts.externalId || `TS ${ts.id}`,
          type: "timeseries",
          isConnected,
          data: ts,
        });
      }
    });

    // Build links from connections
    const links: GraphLink[] = connections
      .map((conn) => {
        // Handle both formats: "node:space:externalId" and "space:externalId"
        const fromId = conn.from.startsWith("node:") ? conn.from : `node:${conn.from}`;
        const toId = conn.to.startsWith("node:") ? conn.to : `node:${conn.to}`;
        
        const fromNode = nodeMap.get(fromId);
        const toNode = nodeMap.get(toId);

        if (fromNode && toNode) {
          // Determine link color based on connection type
          let color = "rgba(100, 100, 100, 0.3)";
          if (conn.type === "edge") {
            color = "rgba(59, 130, 246, 0.5)"; // Blue for data model edges
          } else if (conn.type === "direct-relation") {
            color = "rgba(16, 185, 129, 0.5)"; // Green for direct relations
          } else if (conn.type === "asset-relation") {
            color = "rgba(16, 185, 129, 0.5)"; // Green for asset hierarchy
          } else if (conn.type === "timeseries-asset") {
            color = "rgba(245, 158, 11, 0.5)"; // Orange for TS to asset
          } else if (conn.type === "node-asset") {
            color = "rgba(139, 92, 246, 0.5)"; // Purple for node to asset
          } else if (conn.type === "node-timeseries") {
            color = "rgba(236, 72, 153, 0.5)"; // Pink for node to TS
          }

          return {
            source: fromId,
            target: toId,
            type: conn.type,
            color,
          };
        }
        return null;
      })
      .filter((link): link is GraphLink => link !== null);

    return {
      graphNodes: Array.from(nodeMap.values()),
      graphLinks: links,
    };
  }, [
    nodes,
    edges,
    assets,
    timeseries,
    connections,
    connectedNodeIds,
    showConnected,
    showUnconnected,
  ]);

  // Handle node click
  const handleNodeClick = (node: GraphNode) => {
    onNodeClick?.(node.data);
  };

  // Center on selected node
  useEffect(() => {
    if (selectedNodeId && graphRef.current) {
      const selectedNode = graphNodes.find((n) => n.id === selectedNodeId);
      if (selectedNode) {
        graphRef.current.centerAt(0, 0, 1000);
        graphRef.current.zoom(2, 1000);
      }
    }
  }, [selectedNodeId, graphNodes]);

  if (graphNodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        No nodes to display. Adjust filters to show nodes.
      </div>
    );
  }

  return (
    <ForceGraph2D
      ref={graphRef}
      graphData={{ nodes: graphNodes, links: graphLinks }}
      nodeLabel={(node: GraphNode) => {
        if (node.type === "node") {
          const n = node.data as NodeDefinition;
          return `${node.label}\nType: Node\nSpace: ${n.space}\n${
            node.isConnected ? "Connected" : "Isolated"
          }`;
        } else if (node.type === "asset") {
          const a = node.data as Asset;
          return `${node.label}\nType: Asset\nID: ${a.id}\n${
            node.isConnected ? "Connected" : "Isolated"
          }`;
        } else {
          const ts = node.data as Timeseries;
          return `${node.label}\nType: Time Series\nID: ${ts.id}\n${
            node.isConnected ? "Connected" : "Isolated"
          }`;
        }
      }}
      nodeColor={(node: GraphNode) => {
        if (node.type === "node") {
          return node.isConnected ? "#10b981" : "#ef4444"; // Green/Red for nodes
        } else if (node.type === "asset") {
          return node.isConnected ? "#3b82f6" : "#93c5fd"; // Blue for assets
        } else {
          return node.isConnected ? "#f59e0b" : "#fcd34d"; // Orange for time series
        }
      }}
      nodeVal={(node: GraphNode) => {
        if (node.type === "node") {
          return node.isConnected ? 6 : 4;
        } else if (node.type === "asset") {
          return node.isConnected ? 5 : 3;
        } else {
          return node.isConnected ? 4 : 2;
        }
      }}
      linkColor={(link: GraphLink) => link.color}
      linkWidth={2}
      linkDirectionalArrowLength={6}
      linkDirectionalArrowRelPos={1}
      onNodeClick={handleNodeClick}
      nodeCanvasObject={(node: GraphNode, ctx: CanvasRenderingContext2D) => {
        const label = node.label.length > 20 ? node.label.substring(0, 20) + "..." : node.label;
        const fontSize = node.type === "node" ? 10 : 9;
        ctx.font = `${fontSize}px Sans-Serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        
        // Set color based on type
        if (node.type === "node") {
          ctx.fillStyle = node.isConnected ? "#10b981" : "#ef4444";
        } else if (node.type === "asset") {
          ctx.fillStyle = node.isConnected ? "#3b82f6" : "#93c5fd";
        } else {
          ctx.fillStyle = node.isConnected ? "#f59e0b" : "#fcd34d";
        }
        
        ctx.fillText(label, node.x || 0, (node.y || 0) + 8);
      }}
      cooldownTicks={100}
      onEngineStop={() => {
        if (graphRef.current) {
          graphRef.current.zoomToFit(400);
        }
      }}
    />
  );
}
