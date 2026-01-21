# Contextualization Visualization App - Product Requirements Document

## 1.1 Purpose

The Contextualization Visualization App provides a visual representation of the data model's connectivity, showing which nodes are connected through relationships (edges) and which nodes remain isolated. This helps users understand the level of contextualization achieved in their Cognite Data Fusion (CDF) data model project.

## 1.2 Scope

This application will:
- Visualize nodes and edges from CDF Data Modeling instances
- Distinguish between connected and unconnected nodes
- Display connectivity statistics and metrics
- Allow filtering by space, node type, and relationship type
- Provide interactive graph exploration capabilities

## 1.3 Target Audience

- Data modelers and architects
- Data engineers working with CDF data models
- Business analysts reviewing data connectivity
- Project managers assessing data model maturity

## 2. Functional Requirements

### 2.1 Graph Visualization
- Display nodes as interactive elements in a force-directed graph
- Display edges as connections between nodes
- Color-code nodes based on connectivity status:
  - Connected nodes (have at least one edge)
  - Unconnected/isolated nodes (no edges)
- Support zoom, pan, and node selection
- Show node labels (externalId) on hover or selection

### 2.2 Connectivity Analysis
- Calculate and display:
  - Total number of nodes
  - Number of connected nodes
  - Number of unconnected nodes
  - Connectivity percentage
  - Total number of edges
  - Average edges per connected node
- Identify isolated node clusters

### 2.3 Filtering and Selection
- Filter by space(s)
- Filter by node type(s)
- Filter by edge/relationship type(s)
- Toggle visibility of connected vs unconnected nodes
- Search nodes by externalId

### 2.4 Data Loading
- Load nodes and edges from CDF Data Modeling API
- Support pagination for large datasets
- Show loading states during data fetch
- Handle errors gracefully

## 3. Non-Functional Requirements

### 3.1 Performance
- Handle datasets with up to 10,000 nodes efficiently
- Render graph with smooth interactions
- Implement virtual scrolling/pagination for large lists

### 3.2 Usability
- Intuitive UI following shadcn design system
- Responsive layout for different screen sizes
- Clear visual distinction between node states
- Accessible keyboard navigation

### 3.3 Reliability
- Error handling for API failures
- Graceful degradation when data is unavailable
- Clear error messages to users

## 4. Data Models & Integration

### 4.1 CDF Data Model

#### 4.1.1 Existing Views
The app will work with any existing views in the CDF project. It will query:
- All nodes using `client.instances.list()` with `instanceType: "node"`
- All edges using `client.instances.list()` with `instanceType: "edge"`

#### 4.1.2 New Views
No new views are required. The app reads from existing data model instances.

#### 4.1.3 Spaces
- The app will query across all accessible spaces
- Users can filter by specific spaces
- System spaces (cdf_cdm, etc.) can be included or excluded

## 5. User Stories

### US-1: View Overall Connectivity
**As a** data modeler  
**I want to** see a visual graph of all nodes and their connections  
**So that** I can understand the overall structure of my data model

### US-2: Identify Isolated Nodes
**As a** data architect  
**I want to** easily identify nodes that have no relationships  
**So that** I can prioritize connecting them to improve contextualization

### US-3: Analyze Connectivity Metrics
**As a** project manager  
**I want to** see statistics about connectivity  
**So that** I can track progress on data model maturity

### US-4: Filter by Space
**As a** data engineer  
**I want to** filter the visualization by space  
**So that** I can focus on specific domains or projects

### US-5: Explore Node Relationships
**As a** business analyst  
**I want to** click on nodes to see their connections  
**So that** I can understand how entities relate to each other
