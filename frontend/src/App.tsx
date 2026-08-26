import { useMemo, useState } from "react";
import type { DragEvent } from "react";
import {
  DriverList,
  DriverMatrix,
  SectionCard,
  UploadTile,
} from "./features/driver-integrity/components";
import { styles } from "./features/driver-integrity/styles";
import type { AgentId, DriverCard, DriverColumn, Finding, IntegrityRating } from "./features/driver-integrity/types";
import { backendToCard, cardToBackend, calculateSeverityScore, calculateBalanceScore, determineIntegrityRating } from "./features/driver-integrity/utils";
import { askTransformerForQualityTemplates, transformBusinessGoalsToRequirements, runQualityCheck as runQualityCheckApi, runMatrixSort } from "./features/driver-integrity/agentApi";
import { QualityReportPanel } from "./components/QualityReportPanel";
import { getRagChunks, getRagCounts, getWorkspaceDrivers, indexDocumentationUrl, updateArchitectureDrivers, uploadWorkspaceFiles } from "./services/api";

// Backend API URL
const API_BASE_URL = "http://localhost:8000";

// Helper function to download JSON data
const downloadJson = (data: any, filename: string) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

function App() {
  const [workspaceId, setWorkspaceId] = useState<string>("");
  const [driversFile, setDriversFile] = useState<File | null>(null);
  const [documentationUrl, setDocumentationUrl] = useState<string>(""); // NEU: URL State statt File

  const [cards, setCards] = useState<DriverCard[]>([]);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);

  const [findings, setFindings] = useState<Finding[]>([]);
  const [hasJudgeRun, setHasJudgeRun] = useState(false);
  const [integrityRating, setIntegrityRating] = useState<IntegrityRating>("N/A");
  const [ragCount, setRagCount] = useState(0);
  const [ragChunks, setRagChunks] = useState<Array<{
    index: number;
    content: string;
    metadata: any;
  }>>([]);
  const [ragChunksTotal, setRagChunksTotal] = useState(0);
  const [selectedChunk, setSelectedChunk] = useState<{
    index: number;
    content: string;
    metadata: any;
  } | null>(null);
  const [showAllChunks, setShowAllChunks] = useState(false);
  const [allChunks, setAllChunks] = useState<Array<{
    index: number;
    content: string;
    metadata: any;
  }>>([]);

  const [status, setStatus] = useState("Ready.");
  const [busy, setBusy] = useState(false);


  const persistCards = async (nextCards: DriverCard[]) => {
    if (!workspaceId) return;

    try {
      await updateArchitectureDrivers(
        workspaceId,
        nextCards.map(cardToBackend)
      );
    } catch (error) {
      console.warn("Failed to persist cards:", error);
      setStatus(`Warning: Drivers could not be saved: ${String(error)}`);
    }
  };

  const cardsInList = useMemo(() => cards.filter((c) => c.column === "list"), [cards]);
  const cardsInMatrix = useMemo(() => cards.filter((c) => c.column !== "list"), [cards]);

  const resetReviewState = () => {
    setFindings([]);
    setHasJudgeRun(false);
    setIntegrityRating("N/A");
  };

  const loadRagCounts = async (workspaceId: string) => {
    try {
      const counts = await getRagCounts(workspaceId);
      setRagCount(counts.total_chunk_count || 0);

      const chunksData = await getRagChunks(workspaceId, 10, 0);
      setRagChunks(chunksData.chunks || []);
      setRagChunksTotal(chunksData.total || 0);
    } catch (error) {
      console.warn("Failed to load RAG counts:", error);
    }
  };

  const loadAllChunks = async (workspaceId: string) => {
    try {
      const counts = await getRagCounts(workspaceId);
      const total = counts.total_chunk_count || 0;

      if (total === 0) return;

      // Alle Chunks in einem Batch laden (limit = total)
      const chunksData = await getRagChunks(workspaceId, total, 0);
      setAllChunks(chunksData.chunks || []);
    } catch (error) {
      console.warn("Failed to load all chunks:", error);
    }
  };

  const downloadAllChunks = () => {
    if (allChunks.length === 0) {
      setStatus("No chunks available for download. Please load all chunks first.");
      return;
    }

    try {
      downloadJson(allChunks, `rag-chunks-${new Date().toISOString()}.json`);
      setStatus(`Downloaded ${allChunks.length} RAG chunks as JSON.`);
    } catch (error) {
      console.error("Failed to download chunks:", error);
      setStatus(`Failed to download chunks: ${String(error)}`);
    }
  };


  const handleMatrixSort = async () => {
    console.log("HANDLE MATRIX SORT!");
    if (cards.length === 0) return;

    setBusy(true);
    setStatus("Running matrix sort...");

    try {
      const sortedCards = await runMatrixSort(workspaceId, cards);
      console.log("KAM AN!!!");
      setCards(sortedCards);
      await persistCards(sortedCards);
      setStatus("Drivers have been successfully sorted.");
    } catch (error) {
      console.error("Sortierfehler:", error);
      setStatus("Error during sorting.");
    } finally {
      setBusy(false);
    }
  };

  const onDragStart = (event: DragEvent<HTMLElement>, cardId: string) => {
    setDraggingCardId(cardId);
  };

  const onDragEnd = () => {
    setDraggingCardId(null);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>, toColumn: DriverColumn) => {
    event.preventDefault();
    if (!draggingCardId) return;

    const card = cards.find((c) => c.id === draggingCardId);
    if (!card || card.column === toColumn) {
      setDraggingCardId(null);
      return;
    }

    const updatedCard = { ...card, column: toColumn };
    const updatedCards = cards.map((c) => (c.id === draggingCardId ? updatedCard : c));
    setCards(updatedCards);
    persistCards(updatedCards);
    setDraggingCardId(null);
  };

  const onQualityAttributeUpdate = (driverId: string, updatedTemplate: any) => {
    setCards((prevCards) =>
      prevCards.map((card) =>
        card.id === driverId ? { ...card, template: updatedTemplate } : card
      )
    );
    persistCards(cards.map((c) => (c.id === driverId ? { ...c, template: updatedTemplate } : c)));
  };

  const onDriversUpload = async (file: File) => {
    if (!file) return;

    let currentWorkspaceId = workspaceId;
    if (!currentWorkspaceId) {
      currentWorkspaceId = `ws_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
      setWorkspaceId(currentWorkspaceId);
    }

    setBusy(true);
    setStatus("Uploading driver JSON...");

    try {
      await uploadWorkspaceFiles(currentWorkspaceId, undefined, file);
      const mapped = (await getWorkspaceDrivers(currentWorkspaceId)).map((driver) => backendToCard(driver, "list"));
      setCards(mapped);
      resetReviewState();
      setStatus(`Imported ${mapped.length} drivers.`);
      await loadRagCounts(currentWorkspaceId);
    } catch (error) {
      setStatus(`Error during driver upload: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  // NEU: HTML Link Handler
  const onDocumentationUrlSubmit = async () => {
    if (!documentationUrl.trim()) return;

    let currentWorkspaceId = workspaceId;
    if (!currentWorkspaceId) {
      currentWorkspaceId = `ws_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
      setWorkspaceId(currentWorkspaceId);
    }

    setBusy(true);
    setStatus("Indexing HTML documentation via link...");

    try {
      await indexDocumentationUrl(currentWorkspaceId, documentationUrl);
      setStatus("HTML documentation is being processed in the background. Please wait...");

      // Polling: Wait until chunks are available (max 120 seconds with 4 second intervals)
      let attempts = 0;
      const maxAttempts = 30;
      let chunksAvailable = false;

      while (attempts < maxAttempts && !chunksAvailable) {
        await new Promise(resolve => setTimeout(resolve, 4000));
        try {
          const counts = await getRagCounts(currentWorkspaceId);
          if ((counts.total_chunk_count || 0) > 0) {
            chunksAvailable = true;
            setStatus(`HTML documentation successfully indexed. Created ${counts.total_chunk_count} chunks.`);
          }
        } catch (error) {
          console.warn("Polling failed:", error);
        }
        attempts++;
      }

      if (!chunksAvailable) {
        setStatus("HTML indexing is running in the background (may take a few minutes).");
      }

      // Final load
      loadRagCounts(currentWorkspaceId);
    } catch (error) {
      setStatus(`Error during HTML indexing: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const runBusinessGoalRewrite = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("No drivers available.");
      return;
    }

    setBusy(true);
    setStatus("AI transforms business goals to functional/quality requirements...");

    try {
      const next = await transformBusinessGoalsToRequirements(workspaceId, cards);
      setCards(next);
      await persistCards(next);
      setStatus("Business goals have been transformed to functional/quality requirements.");
    } catch (error) {
      setStatus(`Business goals transformation failed: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const runQualityTemplateTransform = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("No drivers available.");
      return;
    }

    setBusy(true);
    setStatus("Transformer agent converts quality requirements to driver template...");

    try {
      const next = await askTransformerForQualityTemplates(workspaceId, cardsInMatrix);
      setCards(next);
      await persistCards(next);
      setStatus("Quality requirements have been transformed into driver template.");
    } catch (error) {
      setStatus(`Template transformation failed: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };


  // 1. Add new state for raw report in App.tsx
  const [qualityReport, setQualityReport] = useState<string | null>(null);

  // 2. Adapt runQualityCheck function
  const runQualityCheck = async () => {
    if (cardsInMatrix.length === 0) {
      setStatus("No drivers available.");
      return;
    }

    // Check if workspace_id exists (website was downloaded or driver uploaded)
    if (!workspaceId) {
      setStatus("Please download a website or upload driver JSON first.");
      return;
    }

    setBusy(true);
    setStatus("Running quality check...");

    try {
      const result = await runQualityCheckApi(workspaceId, cardsInMatrix);

      setQualityReport(result);
      setHasJudgeRun(true);

      // Nimm die echten Findings aus dem KI-Ergebnis (falls vorhanden), 
      // nutze die Samples nur als Fallback, falls das Array leer ist.
      const realFindings: Finding[] = result?.findings || result?.report?.findings || [];

      const findingsToUse = realFindings.length > 0 ? realFindings : [
        // Hier könntest du optional 1-2 Fallback-Samples definieren, 
        // aber im Normalfall willst du die echten Daten der KI sehen!
      ];

      setFindings(findingsToUse);

      // Calculate scores based on the actual findings used
      const severityScore = calculateSeverityScore(findingsToUse);
      const balanceScore = calculateBalanceScore(findingsToUse);
      const rating = determineIntegrityRating(findingsToUse);

      setIntegrityRating(rating);

      setStatus("Quality check completed successfully.");
    } catch (error) {
      setStatus(`Quality check failed: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const exportMatrixSort = async () => {
    if (!workspaceId) {
      setStatus("No workspace ID available for export.");
      return;
    }

    setBusy(true);
    setStatus("Exporting matrix sort results...");

    try {
      // WICHTIG: Nur workspace_id senden, da das Backend die Daten selbst lädt!
      const response = await fetch(`${API_BASE_URL}/api/dic/export/matrix-sort`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ workspace_id: workspaceId }),
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get("Content-Disposition");
      const filename = contentDisposition?.match(/filename="(.+)"/)?.[1] || "matrix-sort-export.json";

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatus("Matrix sort export downloaded successfully.");
    } catch (error) {
      console.error("Matrix sort export failed:", error);
      setStatus(`Matrix sort export failed: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  // NEU: Vollständig im Frontend ausgeführter Export für transformierte Business Goals
  const exportBusinessGoals = () => {
    const transformedCards = cards.filter(card => card.source === "transformed");

    if (transformedCards.length === 0) {
      console.warn("Keine transformierten Business Goals zum Exportieren gefunden.");
      alert("Es gibt noch keine transformierten Business Goals, die exportiert werden können.");
      setStatus("No transformed business goals available for export.");
      return;
    }

    setBusy(true);
    setStatus("Exporting business goals transformation results...");

    try {
      downloadJson(transformedCards, `transformed-business-goals-${new Date().toISOString()}.json`);
      setStatus("Business goals export downloaded successfully.");
    } catch (error) {
      console.error("Business goals export failed:", error);
      setStatus(`Business goals export failed: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const exportTransformTemplates = async () => {
    if (cardsInMatrix.length === 0 || !workspaceId) {
      setStatus("No quality requirements available for export.");
      return;
    }

    setBusy(true);
    setStatus("Exporting template transformation results...");

    try {
      const qualityRequirements = cardsInMatrix.filter(c => c.column === "qualityRequirements").map((card) => ({
        driverId: card.id,
        driverName: card.title,
        description: card.description,
      }));

      const response = await fetch(`${API_BASE_URL}/api/workspace/export/transform-templates`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ workspace_id: workspaceId, quality_requirements: qualityRequirements }),
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get("Content-Disposition");
      const filename = contentDisposition?.match(/filename="(.+)"/)?.[1] || "transform-templates-export.json";

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatus("Template transformation export downloaded successfully.");
    } catch (error) {
      console.error("Template transformation export failed:", error);
      setStatus(`Template transformation export failed: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const exportQualityCheck = async () => {
    if (cardsInMatrix.length === 0 || !workspaceId) {
      setStatus("No quality check results available for export.");
      return;
    }

    setBusy(true);
    setStatus("Exporting quality check results...");

    try {
      const qualityAttributes = cardsInMatrix.filter(c => c.column === "qualityRequirements").map((card) => {
        const template = card.template;
        return {
          driverId: card.id,
          driverName: template.driverName || card.title,
          status: template.status,
          priority: template.priority,
          supporter: template.supporter,
          sponsor: template.sponsor,
          author: template.author,
          inspector: template.inspector,
          environmentDescription: template.environmentDescription,
          environmentQuantification: template.environmentQuantification,
          stimulusDescription: template.stimulusDescription,
          stimulusQuantification: template.stimulusQuantification,
          responseDescription: template.responseDescription,
          responseQuantification: template.responseQuantification
        };
      });

      const response = await fetch(`${API_BASE_URL}/api/dic/export/quality-check`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          workspace_id: workspaceId,
          quality_attributes: qualityAttributes,
          driver_templates: cardsInMatrix.filter(c => c.column === "qualityRequirements").map(card => card.template)
        }),
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.status} ${response.statusText}`);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get("Content-Disposition");
      const filename = contentDisposition?.match(/filename="(.+)"/)?.[1] || "quality-check-export.json";

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatus("Quality check export downloaded successfully.");
    } catch (error) {
      console.error("Quality check export failed:", error);
      setStatus(`Quality check export failed: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={styles.appShell}>
      <header style={styles.header}>
        <h1 style={styles.pageTitle}>RateMate - Driver Integrity Check</h1>
      </header>

      <SectionCard title="Uploads & Sources">
        <div style={styles.uploadGrid}>
          <UploadTile title="Architecture Drivers (JSON)">
            <div
              style={{
                ...styles.textInput,
                padding: "20px",
                border: "2px dashed #ccc",
                borderRadius: "4px",
                textAlign: "center",
                cursor: "pointer",
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files?.[0];
                if (file && (file.type === "application/json" || file.name.endsWith(".json"))) {
                  setDriversFile(file);
                  onDriversUpload(file);
                } else if (file) {
                  setStatus("Only JSON files are allowed for drivers.");
                }
              }}
              onClick={() => {
                const input = document.createElement("input");
                input.type = "file";
                input.accept = "application/json,.json";
                input.onchange = (e) => {
                  const target = e.target as HTMLInputElement;
                  const file = target.files?.[0];
                  if (file) {
                    setDriversFile(file);
                    onDriversUpload(file);
                  }
                };
                input.click();
              }}
            >
              {driversFile ? `File: ${driversFile.name}` : "Drag & drop JSON file or click to select"}
            </div>
          </UploadTile>

          {/* CHANGED: HTML Link input instead of PDF Drag&Drop */}
          <UploadTile title="Documentation (HTML Link)">
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", width: "100%", padding: "10px" }}>
              <input
                type="url"
                placeholder="https://docs.example.com/system-overview"
                value={documentationUrl}
                onChange={(e) => setDocumentationUrl(e.target.value)}
                style={{
                  ...styles.textInput,
                  padding: "12px",
                  borderRadius: "4px",
                  border: "1px solid #ccc",
                }}
                disabled={busy}
              />
              <button
                type="button"
                style={{
                  ...styles.primaryButton,
                  opacity: busy || !documentationUrl.trim() ? 0.6 : 1,
                  cursor: busy || !documentationUrl.trim() ? "not-allowed" : "pointer",
                }}
                onClick={onDocumentationUrlSubmit}
                disabled={busy || !documentationUrl.trim()}
              >
                Prepare documentation
              </button>
            </div>
          </UploadTile>
        </div>
      </SectionCard>

      <SectionCard title="RAG Overview">
        <div style={styles.chunkInfo}>
          <p><strong>Total: {ragCount} Chunks</strong></p>
          {ragChunks.length > 0 && (
            <div style={styles.chunkList}>
              <p style={styles.chunkListTitle}>Latest Chunks (click to view):</p>
              {ragChunks.map((chunk, index) => (
                <div
                  key={index}
                  style={styles.chunkItem}
                  onClick={() => setSelectedChunk(chunk)}
                >
                  <span style={styles.chunkIndex}>Chunk {chunk.index + 1}</span>
                  <p style={styles.chunkContent}>{chunk.content.substring(0, 100)}...</p>
                  {chunk.metadata?.file_path && (
                    <span style={styles.chunkFile}>{chunk.metadata.file_path}</span>
                  )}
                </div>
              ))}
              {ragChunksTotal > ragChunks.length && (
                <p
                  style={{ ...styles.chunkMore, cursor: "pointer", textDecoration: "underline" }}
                  onClick={async () => {
                    await loadAllChunks(workspaceId);
                    setShowAllChunks(true);
                  }}
                >
                  ... and {ragChunksTotal - ragChunks.length} more Chunks
                </p>
              )}
              {allChunks.length > 0 && (
                <button
                  type="button"
                  style={{
                    ...styles.primaryButton,
                    marginTop: "10px",
                    fontSize: "0.85rem",
                    padding: "6px 12px",
                  }}
                  onClick={downloadAllChunks}
                >
                  Download all chunks as JSON
                </button>
              )}
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Driver List">
        <DriverList
          cards={cardsInList}
          draggingCardId={draggingCardId}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onQualityAttributeUpdate={onQualityAttributeUpdate}
          disabled={busy}
        />
        <DriverMatrix
          cards={cardsInMatrix}
          draggingCardId={draggingCardId}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDrop={onDrop}
          onQualityAttributeUpdate={onQualityAttributeUpdate}
          disabled={busy}
        />
      </SectionCard>

      <SectionCard title="Transformer Actions">
        <div style={styles.actionRow}>
          <button type="button" style={styles.primaryButton} onClick={handleMatrixSort} disabled={busy || cards.length === 0}>
            Sort Architecture Drivers into Matrix
          </button>
          <button type="button" style={styles.primaryButton} onClick={exportMatrixSort} disabled={busy || cards.length === 0}>
            Export Matrix Sort
          </button>
          <button type="button" style={styles.primaryButton} onClick={runBusinessGoalRewrite} disabled={busy || cardsInMatrix.length === 0}>
            Transform Business Goals to Requirements
          </button>
          <button type="button" style={styles.primaryButton} onClick={exportBusinessGoals} disabled={busy || cardsInMatrix.length === 0}>
            Export Business Goals
          </button>
          <button type="button" style={styles.primaryButton} onClick={runQualityTemplateTransform} disabled={busy || cardsInMatrix.length === 0}>
            Transfer Quality Requirements to Driver Template
          </button>
          <button type="button" style={styles.primaryButton} onClick={exportTransformTemplates} disabled={busy || cardsInMatrix.length === 0}>
            Export Transform Templates
          </button>
          <button type="button" style={styles.primaryButton} onClick={runQualityCheck} disabled={busy || cardsInMatrix.length === 0}>
            Run Quality Check
          </button>
          <button type="button" style={styles.primaryButton} onClick={exportQualityCheck} disabled={busy || cardsInMatrix.length === 0}>
            Export Quality Check
          </button>
        </div>
      </SectionCard>

      {/* Driver Integrity Gauge */}
      <SectionCard title="Driver Integrity">
        {qualityReport && <QualityReportPanel reportText={qualityReport} />}
      </SectionCard>

      {/* Chunk Detail Modal */}
      {selectedChunk && (
        <div style={styles.modalOverlay} onClick={() => setSelectedChunk(null)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>Chunk {selectedChunk.index + 1}</h3>
              <button
                type="button"
                style={styles.closeButton}
                onClick={() => setSelectedChunk(null)}
              >
                ✕
              </button>
            </div>
            {selectedChunk.metadata?.file_path && (
              <p style={styles.chunkFilePath}>
                Source: {selectedChunk.metadata.file_path}
              </p>
            )}
            <pre style={styles.chunkFullContent}>
              {selectedChunk.content}
            </pre>
          </div>
        </div>
      )}

      {/* All Chunks Modal */}
      {showAllChunks && ragChunksTotal > 0 && (
        <div style={styles.modalOverlay} onClick={() => setShowAllChunks(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>All chunks ({ragChunksTotal})</h3>
              <button
                type="button"
                style={styles.closeButton}
                onClick={() => setShowAllChunks(false)}
              >
                ✕
              </button>
            </div>
            <div style={styles.allChunksList}>
              {allChunks.map((chunk) => (
                <div
                  key={chunk.index}
                  style={styles.allChunksItem}
                  onClick={() => {
                    setSelectedChunk(chunk);
                    setShowAllChunks(false);
                  }}
                >
                  <span style={styles.allChunksIndex}>Chunk {chunk.index + 1}</span>
                  <p style={styles.allChunksContent}>{chunk.content.substring(0, 150)}...</p>
                  {chunk.metadata?.file_path && (
                    <span style={styles.allChunksFile}>{chunk.metadata.file_path}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <footer style={styles.statusBar}>{status}</footer>
    </div>
  );
}

export default App;