import { ArchitectureDriver } from "../interfaces/ArchitectureDriver";
import { ArchitectureDecision } from "../components/CollapsibleArchitectureDecisions";

const API_BASE =
  "http://localhost:8000";

export async function cloneRepository(
  url: string
) {
  const response = await fetch(
    `${API_BASE}/api/repository/clone`,
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify({
        url
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      "Failed to clone repository"
    );
  }

  return response.json();
}

export async function getArtifacts(
  workspaceId: string
) {
  const response = await fetch(
    `${API_BASE}/api/repository/files`,
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify({
        workspace_id:
          workspaceId
      })
    }
  );

  return response.json();
}

export async function simulateDIC(
  workspaceId: string,
  stakeholders: any[]
) {
  const payload = {
    workspace_id:
      workspaceId,
    stakeholders
  };
  
  console.log("[API] Sending simulateDIC payload:", JSON.stringify(payload, null, 2));
  
  const response = await fetch(
    `${API_BASE}/api/dic/simulate`,
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify(payload)
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error("[API] simulateDIC failed:", response.status, errorText);
    throw new Error(
      "Simulation failed: " + errorText
    );
  }

  return response.json();
}

export async function uploadWorkspaceFiles(workspaceId: string, docFile?: File, driversFile?: File) {
  const formData = new FormData();
  if (docFile) {
    formData.append("file", docFile);
  }
  
  if (driversFile) {
    formData.append("drivers_file", driversFile);
  }

  const response = await fetch(`${API_BASE}/api/workspace/upload/${workspaceId}`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Upload der Dokumentation fehlgeschlagen.");
  }

  return response.json();
}

export async function evaluateWorkspace(workspaceId: string, stakeholders?: Array<{id: string, mode: string}>) {
  const response = await fetch(`${API_BASE}/api/workspace/evaluate/${workspaceId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(stakeholders)
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "Fehler bei der Evaluierung durch die Agenten.");
  }

  return response.json();
}

export interface DriverSolution {
  driverName: string;
  driverId: string;
  steps: string[];
  relatedDesignDecisions: string[];
  prosOpportunities: string[];
  consRisks: string[];
  assumptionsQuantifications: string[];
  tradeOffs: string[];
  relevantCodePassages: string[];
  solutionAdequacy: "NO" | "PARTIAL" | "FULL";
  adequacyNotes: string;
}

/**
 * Liefert die EventSource für den Progress-Stream.
 * Da EventSource nativ kein async/await nutzt, geben wir direkt die Instanz zurück.
 */
export function getProgressStreamUrl(workspaceId: string): string {
  return `${API_BASE}/api/progress/${workspaceId}`;
}


export function getWorkspaceDocumentUrl(workspaceId: string, type: "pdf" | "html" = "pdf"): string {
  return type === "html"
    ? `${API_BASE}/api/workspace/document/${workspaceId}?doc_type=html`
    : `${API_BASE}/api/workspace/document/${workspaceId}`;
}

export async function checkDocumentExists(workspaceId: string): Promise<boolean> {
  try {
    const response = await fetch(getWorkspaceDocumentUrl(workspaceId), { method: "HEAD" });
    return response.ok;
  } catch {
    return false;
  }
}

export async function getCrawlUrl(workspaceId: string): Promise<string | null> {
  console.log("GET CRAWL URL")
  try {
    const response = await fetch(`${API_BASE}/api/workspace/crawl-url/${workspaceId}`);
    console.log("RESPONSE", response)
    if (!response.ok) {
      return null;
    }
    const data = await response.json();
    console.log("URL", data.url)
    return data.url || null;
  } catch {
    return null;
  }
}

export function getProxyWebsiteUrl(workspaceId: string): string {
  return `${API_BASE}/api/workspace/proxy-website/${workspaceId}`;
}

export async function getWorkspaceDrivers(workspaceId: string): Promise<ArchitectureDriver[]> {
  const response = await fetch(`${API_BASE}/api/workspace/drivers/${workspaceId}`);
  if (!response.ok) {
    return [];
  }
  return response.json();
}

export async function getRepositoryFiles(workspaceId: string) {
  const response = await fetch(`${API_BASE}/api/repository/files`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspace_id: workspaceId })
  });

  if (!response.ok) {
    return { repository_files: [], uploaded_files: [] };
  }

  return response.json();
}

export async function getRepositoryRagOverview(workspaceId: string) {
  const response = await fetch(`${API_BASE}/api/repository/rag-overview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspace_id: workspaceId })
  });

  if (!response.ok) {
    return {
      workspace_id: workspaceId,
      repository_files: [],
      uploaded_files: [],
      repository_chunk_count: 0,
      documentation_chunk_count: 0,
      total_chunk_count: 0,
      collections: []
    };
  }

  return response.json();
}

export async function getRagCounts(workspaceId: string) {
  const response = await fetch(`${API_BASE}/api/workspace/rag-counts/${workspaceId}`);
  
  if (!response.ok) {
    return {
      total_chunk_count: 0
    };
  }
  
  return response.json();
}

export async function getRagChunks(workspaceId: string, limit: number = 10, offset: number = 0) {
  const response = await fetch(`${API_BASE}/api/workspace/rag-chunks/${workspaceId}?limit=${limit}&offset=${offset}`);
  
  if (!response.ok) {
    return {
      workspace_id: workspaceId,
      total: 0,
      chunks: []
    };
  }
  
  return response.json();
}

export async function updateArchitectureDrivers(
  workspaceId: string,
  drivers: ArchitectureDriver[]
) {
  const payload = {
    workspace_id: workspaceId,
    drivers,
  };

  console.log(
    "[DIC] PUT /drivers payload:",
    JSON.stringify(payload, null, 2)
  );

  const response = await fetch(`${API_BASE}/api/dic/drivers`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response
      .json()
      .catch(() => ({
        detail: "Unbekannter Serverfehler",
      }));

    console.error(
      "[DIC] PUT /drivers failed:",
      response.status,
      JSON.stringify(errorData, null, 2)
    );

    throw new Error(
      typeof errorData.detail === "string"
        ? errorData.detail
        : JSON.stringify(errorData.detail)
    );
  }

  const data = await response.json();
  return data.drivers || [];
}

// Chat-Endpunkt
export interface ChatRequest {
  question: string;
}

export interface ChatResponse {
  answer: string;
}

export async function chat(workspaceId: string, question: string): Promise<ChatResponse> {
  const response = await fetch(`${API_BASE}/api/workspace/chat/${workspaceId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ question })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "Chat-Fehler");
  }

  return response.json();
}

export async function indexDocumentationUrl(workspaceId: string, url: string) {
  const response = await fetch(`${API_BASE}/api/workspace/index-url/${workspaceId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!response.ok) {
    throw new Error(`Fehler bei HTML-Indizierung: ${response.statusText}`);
  }
  return response.json();
}

// UMAP Visualization
/* export interface UMAPPoint {
  id: string;
  x: number;
  y: number;
  file_path: string;
  content_preview: string;
  chunk_index: number;
  source: "repository" | "documentation";
}

export interface UMAPResponse {
  workspace_id: string;
  points: UMAPPoint[];
  total_points: number;
}

export async function getUMAPVisualization(workspaceId: string, n_neighbors: number = 15, max_points: number = 500): Promise<UMAPResponse> {
  const response = await fetch(`${API_BASE}/api/repository/umap/${workspaceId}?n_neighbors=${n_neighbors}&max_points=${max_points}`);
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "UMAP Visualization fehlgeschlagen.");
  }
  
  return response.json();
}
*/

export interface IndexingStatusResponse {
  workspace_id: string;
  repository_chunks: number;
  documentation_chunks: number;
  total_chunks: number;
  status: "ready" | "indexing";
}

export async function getIndexingStatus(workspaceId: string): Promise<IndexingStatusResponse> {
  const response = await fetch(`${API_BASE}/api/repository/indexing-status/${workspaceId}`);
  
  if (!response.ok) {
    return {
      workspace_id: workspaceId,
      repository_chunks: 0,
      documentation_chunks: 0,
      total_chunks: 0,
      status: "indexing"
    };
  }
  
  return response.json();
}

export interface IdentifyArchitectureDecisionsResponse {
  decisions: ArchitectureDecision[];
  total_decisions: number;
}
