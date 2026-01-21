import { useMemo, useRef, useEffect } from "react";
import ForceGraph2D from "react-force-graph-2d";
import type { NodeDefinition, EdgeDefinition } from "@cognite/sdk";

interface GraphNode {
  id: string;
  externalId: string;
  space: string;
  isConnected: boolean;
  node: NodeDefinition;
}

interface GraphLink {
  source: string;
  target: string;
  edge: EdgeDefinition;
}

interface GraphVisualizationProps {
  nodes: NodeDefinition[];
  edges: EdgeDefinition[];
  connectedNodeIds: Set<string>;
  showConnected: boolean;
  showUnconnected: boolean;
  selectedNodeId?: string | null;
  onNodeClick?: (node: NodeDefinition | null) => void;
}

export function GraphVisualization({
  nodes,
  edges,
  connectedNodeIds,
  showConnected,
  showUnconnected,
  selectedNodeId,
  onNodeClick,
}: GraphVisualizationProps) {
  const graphRef = useRef<any>();

  // Transform nodes and edges for the graph
  const { graphNodes, graphLinks } = useMemo(() => {
    const nodeMap = new Map<string, GraphNode>();
    const filteredNodes = nodes.filter((node) => {
      const nodeId = `${node.space}:${node.externalId}`;
      const isConnected = connectedNodeIds.has(nodeId);
      return (isConnected && showConnected) || (!isConnected && showUnconnected);
    });

    filteredNodes.forEach((node) => {
      const nodeId = `${node.space}:${node.externalId}`;
      const isConnected = connectedNodeIds.has(nodeId);
      nodeMap.set(nodeId, {
        id: nodeId,
        externalId: node.externalId,
        space: node.space,
        isConnected,
        node,
      });
    });

    const links: GraphLink[] = edges
      .map((edge) => {
        const sourceId = `${edge.startNode.space}:${edge.startNode.externalId}`;
        const targetId = `${edge.endNode.space}:${edge.endNode.externalId}`;

        if (nodeMap.has(sourceId) && nodeMap.has(targetId)) {
          return {
            source: sourceId,
            target: targetId,
            edge,
          };
        }
        return null;
      })
      .filter((link): link is GraphLink => link !== null);

    return {
      graphNodes: Array.from(nodeMap.values()),
      graphLinks: links,
    };
  }, [nodes, edges, connectedNodeIds, showConnected, showUnconnected]);

  // Handle node click
  const handleNodeClick = (node: GraphNode) => {
    onNodeClick?.(node.node);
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
      nodeLabel={(node: GraphNode) =>
        `${node.externalId}\nSpace: ${node.space}\n${
          node.isConnected ? "Connected" : "Isolated"
        }`
      }
      nodeColor={(node: GraphNode) =>
        node.isConnected ? "#10b981" : "#ef4444"
      }
      nodeVal={(node: GraphNode) => (node.isConnected ? 5 : 3)}
      linkColor={() => "rgba(100, 100, 100, 0.3)"}
      linkWidth={1}
      linkDirectionalArrowLength={6}
      linkDirectionalArrowRelPos={1}
      onNodeClick={handleNodeClick}
      nodeCanvasObject={(node: GraphNode, ctx: CanvasRenderingContext2D) => {
        const label = node.externalId;
        const fontSize = 10;
        ctx.font = `${fontSize}px Sans-Serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = node.isConnected ? "#10b981" : "#ef4444";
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
