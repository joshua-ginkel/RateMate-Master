import { ArchitectureDriver } from "../features/driver-integrity/types";


const API_BASE =
  "http://localhost:8000";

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



export async function getWorkspaceDrivers(workspaceId: string): Promise<ArchitectureDriver[]> {
  const response = await fetch(`${API_BASE}/api/workspace/drivers/${workspaceId}`);
  if (!response.ok) {
    return [];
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
