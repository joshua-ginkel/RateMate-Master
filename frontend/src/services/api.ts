import { ArchitectureDriver } from "../components/ArchitectureDriversTable";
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

export async function getReport(
  workspaceId: string
) {
  const response = await fetch(
    `${API_BASE}/api/reports/${workspaceId}`
  );

  return response.json();
}

// Ergänzung in api.ts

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

export async function evaluateDriverSolutions(workspaceId: string, stakeholders?: Array<{id: string, mode: string}>, driverIndex: number = 0, feedback?: string): Promise<{ driver_solutions: DriverSolution[], completed: boolean, current_driver_index: number, total_drivers: number }> {
  const response = await fetch(`${API_BASE}/api/workspace/evaluate-driver-solutions/${workspaceId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      stakeholders,
      driver_index: driverIndex,
      feedback: feedback
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "Fehler bei der Treiber-Evaluierung.");
  }

  return response.json();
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

export async function generateDrivers(
  workspaceId: string,
  manualConcerns: { stakeholder: string; statement: string }[],
  simulatedConcerns: { stakeholder: string; concerns: any[] }[]
) {
  const response = await fetch(`${API_BASE}/api/dic/generate-drivers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      workspace_id: workspaceId,
      manual_concerns: manualConcerns,
      simulated_concerns: simulatedConcerns
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "Fehler bei der Treiber-Generierung.");
  }

  const data = await response.json();
  
  // Thought-Blöcke aus den Treibern entfernen (z.B. "Thought: I need to start by...", Code-Blöcke)
  const cleanDrivers = (data.drivers || []).map((driver: any) => {
    const cleanedDriver = { ...driver };
    
    // Hilfsfunktion zum Reinigen eines Textes
    const cleanText = (text: string): string => {
      if (!text) return text;
      // Entfernt Thought-Zeilen
      let cleaned = text.replace(/Thought:[^\n]*\n?/gi, "");
      // Entfernt Code-Blöcke
      cleaned = cleaned.replace(/```json[\s\S]*?```/g, "");
      cleaned = cleaned.replace(/```[\s\S]*?```/g, "");
      // Entfernt Zeilen, die mit Thought-Phrasen beginnen
      cleaned = cleaned.replace(/^\s*(I need to|Let me|I'll|First|Second|Next|STEP \d+:)[^\n]*\n?/gm, "");
      // Entfernt Zeilen, die mit "MEDIUM" oder anderen Prioritäten beginnen
      cleaned = cleaned.replace(/^(HIGH|MEDIUM|LOW)[^\n]*\n?/gm, "");
      // Entfernt leere Zeilen am Anfang und Ende
      cleaned = cleaned.trim();
      return cleaned;
    };
    
    if (cleanedDriver.description) {
      cleanedDriver.description = cleanText(cleanedDriver.description);
    }
    if (cleanedDriver.name) {
      cleanedDriver.name = cleanText(cleanedDriver.name);
    }
    if (cleanedDriver.priority) {
      cleanedDriver.priority = cleanText(cleanedDriver.priority);
    }
    
    return cleanedDriver;
  });
  
  return cleanDrivers;
}

export async function updateArchitectureDrivers(
  workspaceId: string,
  drivers: ArchitectureDriver[]
) {
  const response = await fetch(`${API_BASE}/api/dic/drivers`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      workspace_id: workspaceId,
      drivers
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "Fehler beim Speichern der Treiber.");
  }

  const data = await response.json();
  return data.drivers || [];
}

// SAC - URL-basiertes Crawling
export async function crawlDocumentUrl(workspaceId: string, url: string) {
  const response = await fetch(`${API_BASE}/api/workspace/fetch-multi-page/${workspaceId}?url=${encodeURIComponent(url)}`);
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "Crawling fehlgeschlagen.");
  }
  
  return response.json();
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

// UMAP Visualization
export interface UMAPPoint {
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

export async function identifyArchitectureDecisions(workspaceId: string): Promise<IdentifyArchitectureDecisionsResponse> {
  const response = await fetch(`${API_BASE}/api/sac/identify-architecture-decisions/${workspaceId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    }
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ detail: "Unbekannter Serverfehler" }));
    throw new Error(errorData.detail || "Fehler bei der Identifizierung von Architektur-Entscheidungen.");
  }

  return response.json();
}