import * as XLSX from "xlsx";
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

interface ContextualizationExportData {
  sourceNodes: NodeDefinition[];
  targetNodes: NodeDefinition[];
  connections: Connection[];
  sourceView: ViewConfig;
  targetView: ViewConfig;
  sourceConnectedCount: number;
  targetConnectedCount: number;
  projectName?: string;
}

// Helper to extract name from node properties (handles double-nested structure)
const getNodeName = (node: NodeDefinition): string => {
  if (!node.properties) return node.externalId;

  // Handle double-nested structure: { space: { view/version: { actual props } } }
  for (const spaceProps of Object.values(node.properties)) {
    if (spaceProps && typeof spaceProps === "object") {
      for (const viewProps of Object.values(spaceProps)) {
        if (viewProps && typeof viewProps === "object") {
          const typed = viewProps as Record<string, unknown>;
          if ("name" in typed && typeof typed.name === "string") {
            return typed.name;
          }
        }
      }
    }
  }
  return node.externalId;
};

export function exportContextualization(data: ContextualizationExportData) {
  const workbook = XLSX.utils.book_new();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);

  // Build node maps
  const sourceNodeMap = new Map(
    data.sourceNodes.map((node) => [`${node.space}:${node.externalId}`, node])
  );
  const targetNodeMap = new Map(
    data.targetNodes.map((node) => [`${node.space}:${node.externalId}`, node])
  );

  // Build connection maps
  const targetConnectionCount = new Map<string, number>();
  const sourceConnectionCount = new Map<string, number>();
  const targetConnectedSources = new Map<string, string[]>();

  data.connections.forEach((conn) => {
    // Count connections per target (Asset)
    targetConnectionCount.set(conn.to, (targetConnectionCount.get(conn.to) || 0) + 1);
    // Count connections per source (TimeSeries)
    sourceConnectionCount.set(conn.from, (sourceConnectionCount.get(conn.from) || 0) + 1);
    // Track which sources connect to each target
    if (!targetConnectedSources.has(conn.to)) {
      targetConnectedSources.set(conn.to, []);
    }
    targetConnectedSources.get(conn.to)!.push(conn.from);
  });

  // Categorize targets (Assets)
  const connectedTargets = data.targetNodes.filter((n) =>
    targetConnectionCount.has(`${n.space}:${n.externalId}`)
  );
  const unconnectedTargets = data.targetNodes.filter(
    (n) => !targetConnectionCount.has(`${n.space}:${n.externalId}`)
  );

  // Categorize sources (TimeSeries)
  const connectedSources = data.sourceNodes.filter((n) =>
    sourceConnectionCount.has(`${n.space}:${n.externalId}`)
  );
  const unconnectedSources = data.sourceNodes.filter(
    (n) => !sourceConnectionCount.has(`${n.space}:${n.externalId}`)
  );

  // Calculate metrics
  const sourceConnectivity =
    data.sourceNodes.length > 0
      ? ((connectedSources.length / data.sourceNodes.length) * 100).toFixed(2)
      : "0";
  const targetConnectivity =
    data.targetNodes.length > 0
      ? ((connectedTargets.length / data.targetNodes.length) * 100).toFixed(2)
      : "0";

  // =====================================================
  // 1. EXECUTIVE SUMMARY SHEET
  // =====================================================
  const summaryData = [
    ["📊 CONTEXTUALIZATION REPORT", "", "", ""],
    ["", "", "", ""],
    ["Generated:", new Date().toLocaleString(), "", ""],
    ["Project:", data.projectName || "N/A", "", ""],
    ["", "", "", ""],
    ["═══════════════════════════════════════", "", "", ""],
    ["CONFIGURATION", "", "", ""],
    ["═══════════════════════════════════════", "", "", ""],
    ["Source View:", `${data.sourceView.space}:${data.sourceView.externalId}:${data.sourceView.version}`, "", ""],
    ["Target View:", `${data.targetView.space}:${data.targetView.externalId}:${data.targetView.version}`, "", ""],
    ["", "", "", ""],
    ["═══════════════════════════════════════", "", "", ""],
    ["KEY METRICS", "", "", ""],
    ["═══════════════════════════════════════", "", "", ""],
    ["", "", "", ""],
    ["📈 SOURCE INSTANCES (" + data.sourceView.externalId + ")", "", "", ""],
    ["Total Count:", data.sourceNodes.length, "", ""],
    ["✅ Connected:", connectedSources.length, `(${sourceConnectivity}%)`, "GOOD"],
    ["❌ Unconnected:", unconnectedSources.length, `(${(100 - parseFloat(sourceConnectivity)).toFixed(2)}%)`, "NEEDS ATTENTION"],
    ["", "", "", ""],
    ["🏭 TARGET INSTANCES (" + data.targetView.externalId + ")", "", "", ""],
    ["Total Count:", data.targetNodes.length, "", ""],
    ["✅ With Connections:", connectedTargets.length, `(${targetConnectivity}%)`, "GOOD"],
    ["❌ Without Connections:", unconnectedTargets.length, `(${(100 - parseFloat(targetConnectivity)).toFixed(2)}%)`, "NEEDS ATTENTION"],
    ["", "", "", ""],
    ["🔗 CONNECTIONS", "", "", ""],
    ["Total Connections:", data.connections.length, "", ""],
    ["Direct Relations:", data.connections.filter((c) => c.connectionType === "direct-relation").length, "", ""],
    ["", "", "", ""],
    ["═══════════════════════════════════════", "", "", ""],
    ["HEALTH SCORE", "", "", ""],
    ["═══════════════════════════════════════", "", "", ""],
    [
      "Overall Score:",
      `${sourceConnectivity}%`,
      parseFloat(sourceConnectivity) >= 80
        ? "✅ EXCELLENT"
        : parseFloat(sourceConnectivity) >= 50
          ? "⚡ GOOD"
          : "⚠️ NEEDS IMPROVEMENT",
      "",
    ],
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
  summarySheet["!cols"] = [{ wch: 35 }, { wch: 25 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, "📊 Summary");

  // =====================================================
  // 2. GOOD ASSETS (Contextualized) - GREEN
  // =====================================================
  const goodAssetsData = [
    ["✅ CONTEXTUALIZED ASSETS - GOOD HEALTH", "", "", "", ""],
    ["These assets have linked " + data.sourceView.externalId, "", "", "", ""],
    ["", "", "", "", ""],
    [
      "Rank",
      "Asset External ID",
      "Asset Name",
      "Space",
      data.sourceView.externalId + " Count",
    ],
    ...connectedTargets
      .sort((a, b) => {
        const aCount = targetConnectionCount.get(`${a.space}:${a.externalId}`) || 0;
        const bCount = targetConnectionCount.get(`${b.space}:${b.externalId}`) || 0;
        return bCount - aCount;
      })
      .map((node, idx) => {
        const nodeId = `${node.space}:${node.externalId}`;
        const count = targetConnectionCount.get(nodeId) || 0;
        return [idx + 1, node.externalId, getNodeName(node), node.space, count];
      }),
  ];

  const goodAssetsSheet = XLSX.utils.aoa_to_sheet(goodAssetsData);
  goodAssetsSheet["!cols"] = [{ wch: 8 }, { wch: 40 }, { wch: 40 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(workbook, goodAssetsSheet, "✅ Good Assets");

  // =====================================================
  // 3. BAD ASSETS (Uncontextualized) - RED
  // =====================================================
  const badAssetsData = [
    ["❌ UNCONTEXTUALIZED ASSETS - NEEDS ATTENTION", "", "", ""],
    ["These assets have NO linked " + data.sourceView.externalId, "", "", ""],
    ["ACTION REQUIRED: Add context to these assets", "", "", ""],
    ["", "", "", ""],
    ["#", "Asset External ID", "Asset Name", "Space"],
    ...unconnectedTargets.map((node, idx) => [
      idx + 1,
      node.externalId,
      getNodeName(node),
      node.space,
    ]),
  ];

  const badAssetsSheet = XLSX.utils.aoa_to_sheet(badAssetsData);
  badAssetsSheet["!cols"] = [{ wch: 8 }, { wch: 45 }, { wch: 45 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(workbook, badAssetsSheet, "❌ Bad Assets");

  // =====================================================
  // 4. GOOD TIMESERIES (Connected)
  // =====================================================
  const goodTSData = [
    ["✅ CONNECTED " + data.sourceView.externalId.toUpperCase(), "", "", "", ""],
    ["These " + data.sourceView.externalId + " are linked to assets", "", "", "", ""],
    ["", "", "", "", ""],
    ["Rank", "External ID", "Name", "Space", "Asset Count"],
    ...connectedSources
      .sort((a, b) => {
        const aCount = sourceConnectionCount.get(`${a.space}:${a.externalId}`) || 0;
        const bCount = sourceConnectionCount.get(`${b.space}:${b.externalId}`) || 0;
        return bCount - aCount;
      })
      .map((node, idx) => {
        const nodeId = `${node.space}:${node.externalId}`;
        const count = sourceConnectionCount.get(nodeId) || 0;
        return [idx + 1, node.externalId, getNodeName(node), node.space, count];
      }),
  ];

  const goodTSSheet = XLSX.utils.aoa_to_sheet(goodTSData);
  goodTSSheet["!cols"] = [{ wch: 8 }, { wch: 50 }, { wch: 40 }, { wch: 20 }, { wch: 15 }];
  XLSX.utils.book_append_sheet(workbook, goodTSSheet, "✅ Good " + data.sourceView.externalId.slice(0, 10));

  // =====================================================
  // 5. BAD TIMESERIES (Unconnected)
  // =====================================================
  const badTSData = [
    ["❌ UNCONNECTED " + data.sourceView.externalId.toUpperCase() + " - NEEDS ATTENTION", "", "", ""],
    ["These " + data.sourceView.externalId + " are NOT linked to any asset", "", "", ""],
    ["ACTION REQUIRED: Link these to assets", "", "", ""],
    ["", "", "", ""],
    ["#", "External ID", "Name", "Space"],
    ...unconnectedSources.map((node, idx) => [
      idx + 1,
      node.externalId,
      getNodeName(node),
      node.space,
    ]),
  ];

  const badTSSheet = XLSX.utils.aoa_to_sheet(badTSData);
  badTSSheet["!cols"] = [{ wch: 8 }, { wch: 55 }, { wch: 40 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(workbook, badTSSheet, "❌ Bad " + data.sourceView.externalId.slice(0, 10));

  // =====================================================
  // 6. ALL CONNECTIONS (Detailed)
  // =====================================================
  const connectionsData = [
    ["ALL CONNECTIONS - DETAILED VIEW", "", "", "", "", ""],
    ["Complete list of " + data.sourceView.externalId + " to " + data.targetView.externalId + " links", "", "", "", "", ""],
    ["", "", "", "", "", ""],
    [
      data.sourceView.externalId + " External ID",
      data.sourceView.externalId + " Name",
      data.sourceView.externalId + " Space",
      data.targetView.externalId + " External ID",
      data.targetView.externalId + " Name",
      data.targetView.externalId + " Space",
    ],
    ...data.connections
      .filter((conn) => sourceNodeMap.has(conn.from) && targetNodeMap.has(conn.to))
      .map((conn) => {
        const sourceNode = sourceNodeMap.get(conn.from)!;
        const targetNode = targetNodeMap.get(conn.to)!;
        return [
          sourceNode.externalId,
          getNodeName(sourceNode),
          sourceNode.space,
          targetNode.externalId,
          getNodeName(targetNode),
          targetNode.space,
        ];
      }),
  ];

  const connectionsSheet = XLSX.utils.aoa_to_sheet(connectionsData);
  connectionsSheet["!cols"] = [
    { wch: 45 },
    { wch: 35 },
    { wch: 18 },
    { wch: 45 },
    { wch: 35 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(workbook, connectionsSheet, "🔗 All Connections");

  // =====================================================
  // 7. ASSET DETAILS with Connection Count
  // =====================================================
  const assetDetailsData = [
    ["ASSET CONTEXTUALIZATION DETAILS", "", "", "", "", ""],
    ["All " + data.targetView.externalId + " with their connection counts", "", "", "", "", ""],
    ["", "", "", "", "", ""],
    [
      "Status",
      "Rank",
      "Asset External ID",
      "Asset Name",
      "Space",
      data.sourceView.externalId + " Count",
    ],
    ...data.targetNodes
      .sort((a, b) => {
        const aCount = targetConnectionCount.get(`${a.space}:${a.externalId}`) || 0;
        const bCount = targetConnectionCount.get(`${b.space}:${b.externalId}`) || 0;
        return bCount - aCount;
      })
      .map((node, idx) => {
        const nodeId = `${node.space}:${node.externalId}`;
        const count = targetConnectionCount.get(nodeId) || 0;
        return [
          count > 0 ? "✅ GOOD" : "❌ BAD",
          idx + 1,
          node.externalId,
          getNodeName(node),
          node.space,
          count,
        ];
      }),
  ];

  const assetDetailsSheet = XLSX.utils.aoa_to_sheet(assetDetailsData);
  assetDetailsSheet["!cols"] = [
    { wch: 10 },
    { wch: 8 },
    { wch: 45 },
    { wch: 40 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(workbook, assetDetailsSheet, "📋 Asset Details");

  // Generate filename
  const filename = `Contextualization_Report_${data.sourceView.externalId}_to_${data.targetView.externalId}_${timestamp}.xlsx`;

  // Write and download
  XLSX.writeFile(workbook, filename);
}
