# Connection Creation Logic

## Overview
This document explains the exact logic used to create connections between TimeSeriesExt and Asset nodes.

## Step-by-Step Logic

### 1. Build Node Maps
```javascript
// Create maps for quick lookup
sourceNodeMap = Map<"space:externalId", NodeDefinition>
  Example: "ecdm_model:TS-001" -> TimeSeriesExt node

targetNodeMap = Map<"space:externalId", NodeDefinition>
  Example: "ecdm_model:ASSET-001" -> Asset node
```

### 2. Direct Relations Detection (Primary Method)

For each **TimeSeriesExt node**:

1. **Extract source node ID:**
   ```javascript
   sourceId = `${node.space}:${node.externalId}`
   // Example: "ecdm_model:TS-001"
   ```

2. **Iterate through node properties:**
   ```javascript
   node.properties = {
     "TimeSeriesExt/v1": {
       "name": "...",
       "assets": [...],  // <-- Looking for this!
       ...
     }
   }
   ```

3. **Find "assets" property:**
   ```javascript
   // Check each property key
   if (propKey === "assets" || propKey.toLowerCase() === "assets") {
     // Found it!
   }
   ```

4. **Process assets array:**
   ```javascript
   // Expected format: assets = [{ space: "...", externalId: "..." }, ...]
   if (Array.isArray(value)) {
     value.forEach((assetRef) => {
       // Each assetRef should be: { space: "ecdm_model", externalId: "ASSET-001" }
       if ("space" in assetRef && "externalId" in assetRef) {
         assetSpace = assetRef.space
         assetExternalId = assetRef.externalId
         targetId = `${assetSpace}:${assetExternalId}`
         // Example: "ecdm_model:ASSET-001"
       }
     })
   }
   ```

5. **Match to target nodes:**
   ```javascript
   if (targetNodeMap.has(targetId)) {
     // Asset exists! Create connection
     connections.push({
       from: sourceId,        // "ecdm_model:TS-001"
       to: targetId,          // "ecdm_model:ASSET-001"
       fromType: "TimeSeriesExt",
       toType: "Asset",
       connectionType: "direct-relation"
     })
   }
   ```

### 3. Edge Detection (Secondary Method)

Also checks for edges connecting source and target nodes:

```javascript
// Fetch all edges
edges = client.instances.list({ instanceType: "edge" })

// For each edge:
edge.startNode = { space: "...", externalId: "..." }
edge.endNode = { space: "...", externalId: "..." }

startId = `${edge.startNode.space}:${edge.startNode.externalId}`
endId = `${edge.endNode.space}:${edge.endNode.externalId}`

// Check if edge connects source to target
if (sourceNodeMap.has(startId) && targetNodeMap.has(endId)) {
  // Edge from TimeSeriesExt to Asset
  connections.push({
    from: startId,
    to: endId,
    connectionType: "edge"
  })
}

if (targetNodeMap.has(startId) && sourceNodeMap.has(endId)) {
  // Edge from Asset to TimeSeriesExt
  connections.push({
    from: endId,
    to: startId,
    connectionType: "edge"
  })
}
```

## Expected Data Structure

### TimeSeriesExt Node Properties:
```javascript
{
  properties: {
    "TimeSeriesExt/v1": {
      "name": "Temperature Sensor 1",
      "assets": [
        {
          "space": "ecdm_model",
          "externalId": "ASSET-001"
        },
        {
          "space": "ecdm_model",
          "externalId": "ASSET-002"
        }
      ]
    }
  }
}
```

### Asset Node:
```javascript
{
  space: "ecdm_model",
  externalId: "ASSET-001",
  properties: { ... }
}
```

## Connection Result

For the example above, this creates:
- Connection 1: `"ecdm_model:TS-001"` → `"ecdm_model:ASSET-001"`
- Connection 2: `"ecdm_model:TS-001"` → `"ecdm_model:ASSET-002"`

## Debugging

If connections = 0, check:
1. Does `node.properties` exist?
2. Is there an `"assets"` property in any view?
3. Is `assets` an array?
4. Do array items have `space` and `externalId`?
5. Does `targetNodeMap` contain the asset? (Check: `${space}:${externalId}`)
