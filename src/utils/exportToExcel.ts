import * as XLSX from "xlsx";
import type { NodeDefinition, Asset, Timeseries } from "@cognite/sdk";

interface Connection {
  from: string;
  to: string;
  type: "edge" | "asset-relation" | "timeseries-asset" | "node-asset" | "node-timeseries";
}

interface ExportData {
  nodes: NodeDefinition[];
  assets: Asset[];
  timeseries: Timeseries[];
  connections: Connection[];
  connectedNodeIds: Set<string>;
  connectedAssetIds: Set<number>;
  connectedTimeseriesIds: Set<number>;
  space?: string;
  projectName?: string;
}

export function exportToExcel(data: ExportData) {
  const workbook = XLSX.utils.book_new();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);

  // 1. Summary Sheet
  const summaryData = [
    ["Contextualization Report", ""],
    ["Generated", new Date().toLocaleString()],
    ["Project", data.projectName || "N/A"],
    ["Space", data.space || "All Spaces"],
    ["", ""],
    ["Summary Statistics", ""],
    ["Total Nodes", data.nodes.length],
    ["Connected Nodes", data.connectedNodeIds.size],
    ["Isolated Nodes", data.nodes.length - data.connectedNodeIds.size],
    [
      "Node Connectivity %",
      data.nodes.length > 0
        ? ((data.connectedNodeIds.size / data.nodes.length) * 100).toFixed(2) + "%"
        : "0%",
    ],
    ["", ""],
    ["Total Assets", data.assets.length],
    ["Connected Assets", data.connectedAssetIds.size],
    [
      "Asset Connectivity %",
      data.assets.length > 0
        ? ((data.connectedAssetIds.size / data.assets.length) * 100).toFixed(2) + "%"
        : "0%",
    ],
    ["", ""],
    ["Total Time Series", data.timeseries.length],
    ["Connected Time Series", data.connectedTimeseriesIds.size],
    [
      "Time Series Connectivity %",
      data.timeseries.length > 0
        ? ((data.connectedTimeseriesIds.size / data.timeseries.length) * 100).toFixed(2) + "%"
        : "0%",
    ],
    ["", ""],
    ["Total Connections", data.connections.length],
    [
      "  - Data Model Edges",
      data.connections.filter((c) => c.type === "edge").length,
    ],
    [
      "  - Asset Relations",
      data.connections.filter((c) => c.type === "asset-relation").length,
    ],
    [
      "  - Time Series to Asset",
      data.connections.filter((c) => c.type === "timeseries-asset").length,
    ],
    [
      "  - Node to Asset",
      data.connections.filter((c) => c.type === "node-asset").length,
    ],
    [
      "  - Node to Time Series",
      data.connections.filter((c) => c.type === "node-timeseries").length,
    ],
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");

  // 2. Nodes Sheet
  const nodesData = [
    [
      "External ID",
      "Space",
      "Type",
      "Status",
      "Version",
      "Created Time",
      "Last Updated",
    ],
    ...data.nodes.map((node) => {
      const nodeId = `${node.space}:${node.externalId}`;
      const isConnected = data.connectedNodeIds.has(nodeId);
      return [
        node.externalId,
        node.space,
        node.type ? `${node.type.space}:${node.type.externalId}` : "N/A",
        isConnected ? "Connected" : "Isolated",
        node.version,
        node.createdTime ? new Date(node.createdTime).toLocaleString() : "N/A",
        node.lastUpdatedTime
          ? new Date(node.lastUpdatedTime).toLocaleString()
          : "N/A",
      ];
    }),
  ];

  const nodesSheet = XLSX.utils.aoa_to_sheet(nodesData);
  XLSX.utils.book_append_sheet(workbook, nodesSheet, "Nodes");

  // 3. Assets Sheet
  const assetsData = [
    [
      "ID",
      "External ID",
      "Name",
      "Description",
      "Parent ID",
      "Status",
      "Created Time",
      "Last Updated",
    ],
    ...data.assets.map((asset) => {
      const isConnected = data.connectedAssetIds.has(asset.id);
      return [
        asset.id,
        asset.externalId || "N/A",
        asset.name || "N/A",
        asset.description || "N/A",
        asset.parentId || "N/A",
        isConnected ? "Connected" : "Isolated",
        asset.createdTime
          ? new Date(asset.createdTime).toLocaleString()
          : "N/A",
        asset.lastUpdatedTime
          ? new Date(asset.lastUpdatedTime).toLocaleString()
          : "N/A",
      ];
    }),
  ];

  const assetsSheet = XLSX.utils.aoa_to_sheet(assetsData);
  XLSX.utils.book_append_sheet(workbook, assetsSheet, "Assets");

  // 4. Time Series Sheet
  const timeseriesData = [
    [
      "ID",
      "External ID",
      "Name",
      "Description",
      "Asset ID",
      "Unit",
      "Status",
      "Created Time",
      "Last Updated",
    ],
    ...data.timeseries.map((ts) => {
      const isConnected = data.connectedTimeseriesIds.has(ts.id);
      return [
        ts.id,
        ts.externalId || "N/A",
        ts.name || "N/A",
        ts.description || "N/A",
        ts.assetId || "N/A",
        ts.unit || "N/A",
        isConnected ? "Connected" : "Isolated",
        ts.createdTime ? new Date(ts.createdTime).toLocaleString() : "N/A",
        ts.lastUpdatedTime
          ? new Date(ts.lastUpdatedTime).toLocaleString()
          : "N/A",
      ];
    }),
  ];

  const timeseriesSheet = XLSX.utils.aoa_to_sheet(timeseriesData);
  XLSX.utils.book_append_sheet(workbook, timeseriesSheet, "Time Series");

  // 5. Connections Sheet
  const connectionsData = [
    ["From", "To", "Connection Type", "From Type", "To Type"],
    ...data.connections.map((conn) => {
      const fromType = conn.from.startsWith("node:")
        ? "Node"
        : conn.from.startsWith("asset:")
          ? "Asset"
          : "Time Series";
      const toType = conn.to.startsWith("node:")
        ? "Node"
        : conn.to.startsWith("asset:")
          ? "Asset"
          : "Time Series";

      let connectionTypeLabel = "";
      switch (conn.type) {
        case "edge":
          connectionTypeLabel = "Data Model Edge";
          break;
        case "asset-relation":
          connectionTypeLabel = "Asset Hierarchy";
          break;
        case "timeseries-asset":
          connectionTypeLabel = "Time Series to Asset";
          break;
        case "node-asset":
          connectionTypeLabel = "Node to Asset";
          break;
        case "node-timeseries":
          connectionTypeLabel = "Node to Time Series";
          break;
      }

      return [
        conn.from,
        conn.to,
        connectionTypeLabel,
        fromType,
        toType,
      ];
    }),
  ];

  const connectionsSheet = XLSX.utils.aoa_to_sheet(connectionsData);
  XLSX.utils.book_append_sheet(workbook, connectionsSheet, "Connections");

  // Auto-size columns for better readability
  const sheets = [summarySheet, nodesSheet, assetsSheet, timeseriesSheet, connectionsSheet];
  sheets.forEach((sheet) => {
    const colWidths: { wch: number }[] = [];
    if (sheet["!ref"]) {
      const range = XLSX.utils.decode_range(sheet["!ref"]);
      for (let C = range.s.c; C <= range.e.c; ++C) {
        let maxWidth = 10;
        for (let R = range.s.r; R <= range.e.r; ++R) {
          const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
          const cell = sheet[cellAddress];
          if (cell && cell.v) {
            const cellValue = String(cell.v);
            maxWidth = Math.max(maxWidth, cellValue.length);
          }
        }
        colWidths.push({ wch: Math.min(maxWidth + 2, 50) });
      }
      sheet["!cols"] = colWidths;
    }
  });

  // Generate filename
  const spaceName = data.space ? data.space.replace(/[^a-z0-9]/gi, "_") : "all_spaces";
  const filename = `contextualization_report_${spaceName}_${timestamp}.xlsx`;

  // Write and download
  XLSX.writeFile(workbook, filename);
}
