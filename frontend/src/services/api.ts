const API_BASE =
  "http://localhost:8000";

export async function uploadFiles(
  workspaceId: string,
  files: File[]
) {
  const formData = new FormData();

  formData.append("workspace_id", workspaceId);

  files.forEach((file) => {
    formData.append("files", file);
  });

  const response = await fetch(
    `${API_BASE}/api/files/upload`,
    {
      method: "POST",
      body: formData
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || "Upload failed");
  }

  return response.json();
}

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
  const response = await fetch(
    `${API_BASE}/api/dic/simulate`,
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify({
        workspace_id:
          workspaceId,
        stakeholders
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      "Simulation failed"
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