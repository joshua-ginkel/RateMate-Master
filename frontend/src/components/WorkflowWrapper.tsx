import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import DICPage from "../pages/DICPage";
import SACPage from "../pages/SACPage";
import DQCPage from "../pages/DQCPage";
import ACCPage from "../pages/ACCPage";
import CQCPage from "../pages/CQCPage";

import Navigation from "./Navigation";
import RepositoryInput from "./RepositoryInput";
import { ArchitectureDriver } from "./ArchitectureDriversTable";

import {
  cloneRepository,
  crawlDocumentUrl,
  getProgressStreamUrl,
  getRepositoryFiles,
  getRepositoryRagOverview,
  getWorkspaceDrivers,
  getWorkspaceDocumentUrl,
  updateArchitectureDrivers,
  uploadWorkspaceFiles,
  getIndexingStatus,
} from "../services/api";
import UMAPMap, { UMAPMapRef } from "./UMAPMap";

interface RagOverviewCollection {
  name: string;
  count: number;
}

interface RagOverview {
  workspace_id: string;
  repository_files: string[];
  uploaded_files: string[];
  repository_chunk_count: number;
  documentation_chunk_count: number;
  total_chunk_count: number;
  collections: RagOverviewCollection[];
}

const pageTitles = [
  "Driver Integrity Check (DIC)",
  "Solution Adequacy Check (SAC)",
  "Documentation Quality Check (DQC)",
  "Architecture Compliance Check (ACC)",
  "Code Quality Check (CQC)"
];

export default function WorkflowWrapper() {
  const [pageIndex, setPageIndex] = useState(0);
  const [workspaceId, setWorkspaceId] = useState<string>("");
  const [repositoryUrl, setRepositoryUrl] = useState<string>("");
  const [crawlUrl, setCrawlUrl] = useState<string>("");

  const [docFiles, setDocFiles] = useState<File[]>([]);
  const [dicFiles, setDicFiles] = useState<File[]>([]);
  const [architectureDrivers, setArchitectureDrivers] = useState<ArchitectureDriver[]>([]);
  const [hasDocument, setHasDocument] = useState(false);

  const [workflowStatus, setWorkflowStatus] = useState<"idle" | "running" | "success" | "error">("idle");
  const [currentStep, setCurrentStep] = useState<string>("");
  const [workflowMessages, setWorkflowMessages] = useState<string[]>([]);
  const [isCloning, setIsCloning] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isCrawling, setIsCrawling] = useState(false);
  const [cloneSeconds, setCloneSeconds] = useState(0);
  const [overview, setOverview] = useState<RagOverview | null>(null);

  const logContainerRef = useRef<HTMLDivElement>(null);
  const dicFileInputRef = useRef<HTMLInputElement>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);
  const umapMapRef = useRef<UMAPMapRef | null>(null);

  const refreshOverview = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const [filesResult, overviewResult, driversResult] = await Promise.all([
        getRepositoryFiles(id),
        getRepositoryRagOverview(id),
        getWorkspaceDrivers(id),
      ]);

      setOverview(overviewResult);
      setArchitectureDrivers(driversResult);

      let hasDoc = (filesResult.uploaded_files?.length || 0) > 0 || overviewResult.documentation_chunk_count > 0;
      try {
        const documentHead = await fetch(getWorkspaceDocumentUrl(id), { method: "HEAD" });
        if (documentHead.ok) hasDoc = true;
      } catch { }
      setHasDocument(hasDoc);
    } catch (error) {
      console.error("RefreshOverview failed:", error);
    }
  }, []);

  // Automatische Prüfung der Indexierung
  useEffect(() => {
    if (!workspaceId) return;

    const checkIndexing = async () => {
      try {
        const status = await getIndexingStatus(workspaceId);

        // 1. Wenn wir Fehler haben, aber jetzt Chunks da sind -> Heilen!
        if (status.total_chunks > 0) {
          // Wenn wir vorher auf Error waren, setzen wir es jetzt auf Success
          // Aber nur, wenn wir nicht gerade aktiv "running" sind (denn das ist ein anderer Prozess)
          if (workflowStatus === "error") {
            setWorkflowStatus("success");
            setCurrentStep("Indexiere Dokumentation...");
          }

          // 2. Nur aktualisieren, wenn sich die Daten wirklich geändert haben
          if (overview?.total_chunk_count !== status.total_chunks) {
            await refreshOverview(workspaceId);
          }
        }
      } catch (error) {
        console.error("[Indexing Check] Fehler beim Polling:", error);
      }
    };

    // Initialer Check beim Laden oder wenn sich Workspace ändert
    checkIndexing();

    // Intervall nur starten, wenn wir nicht im "running" Status sind 
    // (während des Uploads wollen wir den Stream nutzen, nicht das Polling)
    if (workflowStatus !== "running") {
      const interval = setInterval(checkIndexing, 5000);
      return () => clearInterval(interval);
    }

  }, [workspaceId, workflowStatus, overview?.total_chunk_count, refreshOverview]);


  const persistArchitectureDrivers = useCallback(async (drivers: ArchitectureDriver[]) => {
    if (!workspaceId) {
      setArchitectureDrivers(drivers);
      return;
    }

    const savedDrivers = await updateArchitectureDrivers(workspaceId, drivers);
    setArchitectureDrivers(savedDrivers);
  }, [workspaceId]);

  // Globaler EventSource-Handler 
  useEffect(() => {
    if (!workspaceId || workflowStatus !== "running") return;

    const eventSource = new EventSource(getProgressStreamUrl(workspaceId));

    eventSource.onmessage = (event) => {
      const message = event.data;

      setWorkflowMessages((previous) => (previous.includes(message) ? previous : [...previous, message]));
      setCurrentStep(message);

      const lower = message.toLowerCase();
      // Echte Fehler aus den Logs fangen wir hier ab!
      if (lower.includes("error") || lower.includes("fehlgeschlagen")) {
        setWorkflowStatus("error");
        eventSource.close();
        return;
      }

      // Großzügigere Überprüfung auf Erfolgssignale
      if (
        lower.includes("rag training completed") ||
        lower.includes("dokumentation stored") ||
        lower.includes("repository ready") ||
        lower.includes("stored") ||
        lower.includes("gespeichert") ||
        lower.includes("abgeschlossen") ||
        lower.includes("erfolgreich")
      ) {
        setWorkflowStatus("success");
        eventSource.close();
        refreshOverview(workspaceId).catch(() => undefined);
      }
    };

    eventSource.onerror = () => {
      // WICHTIG: Wenn der Server fertig ist und den Stream schließt,
      // feuert der Browser oft ein 'onerror'. Das ist hier kein echter Fehler!
      // Wenn wir noch auf "running" stehen, bedeutet ein Schließen der Verbindung: Aufgabe fertig.
      eventSource.close();
      setWorkflowStatus((prev) => (prev === "running" ? "success" : prev));
      refreshOverview(workspaceId).catch(() => undefined);
    };

    return () => eventSource.close();
  }, [workspaceId, workflowStatus, refreshOverview]);

  useEffect(() => {
    if (!isCloning) return;
    const timer = setInterval(() => setCloneSeconds((seconds) => seconds + 1), 1000);
    return () => clearInterval(timer);
  }, [isCloning]);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTo({ top: logContainerRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [workflowMessages]);

  const handleCloneRepository = async () => {
    if (!repositoryUrl) return;

    try {
      setWorkflowMessages([]);
      setCurrentStep("Git-Repository wird vom Server geklont...");
      setCloneSeconds(0);
      setIsCloning(true);
      setWorkflowStatus("running");

      const result = await cloneRepository(repositoryUrl);

      if (result?.workspace_id) {
        setWorkspaceId(result.workspace_id);
        setCurrentStep("Repository geklont. RAG-Aufbau läuft im Hintergrund...");
      }
    } catch (error) {
      console.error(error);
      setWorkflowStatus("error");
      setCurrentStep("Fehler beim Starten des Klon-Prozesses.");
    } finally {
      setIsCloning(false);
    }
  };

  const handleUploadDocumentation = async (selectorFiles: FileList | null) => {
    if (!workspaceId || !selectorFiles || selectorFiles.length === 0) return;

    const targetFile = selectorFiles[0];
    setDocFiles([targetFile]);

    try {
      setIsUploading(true);
      setWorkflowStatus("running");
      setCurrentStep("Dokumentation wird hochgeladen...");

      await uploadWorkspaceFiles(workspaceId, targetFile, architectureDrivers.length > 0 ? undefined : dicFiles[0]);

      setHasDocument(true);
      const freshDrivers = await getWorkspaceDrivers(workspaceId);
      setArchitectureDrivers(freshDrivers);
      refreshOverview(workspaceId).catch(console.error);

      setWorkflowStatus((prev) => (prev === "error" ? "error" : "success"));
      setCurrentStep((prev) =>
        prev.toLowerCase().includes("error") || prev.toLowerCase().includes("fehlgeschlagen")
          ? prev
          : "Dokumentation erfolgreich hochgeladen."
      );

    } catch (error: any) {
      // ERWEITERTES LOGGING
      console.error("❌ [handleUploadDocumentation] Fehler beim Upload der Dokumentation:", {
        workspaceId,
        fileName: targetFile?.name,
        fileSize: targetFile?.size,
        errorMessage: error?.message,
        fullError: error
      });

      setWorkflowStatus("error");
      setCurrentStep(error.message || "Dokumentations-Upload fehlgeschlagen.");
    } finally {
      setIsUploading(false);
      if (docFileInputRef.current) docFileInputRef.current.value = "";
    }
  };

  const handleCrawlDocumentationAndUmapUpdate = async () => {
    if (!workspaceId || !crawlUrl) return;

    try {
      setIsCrawling(true);
      setWorkflowStatus("running");
      setCurrentStep("Dokumentation wird via Web-Crawler gespiegelt und indexiert...");

      await crawlDocumentUrl(workspaceId, crawlUrl);

      setHasDocument(true);
      refreshOverview(workspaceId).catch(console.error);

      setWorkflowStatus((prev) => (prev === "error" ? "error" : "success"));
      setCurrentStep((prev) =>
        prev.toLowerCase().includes("error") || prev.toLowerCase().includes("fehlgeschlagen")
          ? prev
          : "Crawling erfolgreich abgeschlossen."
      );
      umapMapRef.current?.fetchUMAP(true);


    } catch (error: any) {
      // ERWEITERTES LOGGING
      console.error("❌ [handleCrawlDocumentation] Fehler beim Crawlen der URL:", {
        workspaceId,
        targetUrl: crawlUrl,
        errorMessage: error?.message,
        fullError: error
      });

      setWorkflowStatus("error");
      setCurrentStep(error.message || "Crawling fehlgeschlagen.");
    } finally {
      setIsCrawling(false);
    }
  };

  const handleUploadDrivers = async (selectorFiles: FileList | null) => {
    if (!workspaceId || !selectorFiles || selectorFiles.length === 0) return;

    const targetFile = selectorFiles[0];
    setDocFiles([targetFile]);

    try {
      setIsUploading(true);
      setWorkflowStatus("running");
      setCurrentStep("Treiber werden hochgeladen...");

      await uploadWorkspaceFiles(workspaceId, undefined, targetFile);

      const freshDrivers = await getWorkspaceDrivers(workspaceId);
      setArchitectureDrivers(freshDrivers);

      setWorkflowStatus((prev) => (prev === "error" ? "error" : "success"));
      setCurrentStep((prev) =>
        prev.toLowerCase().includes("error") || prev.toLowerCase().includes("fehlgeschlagen")
          ? prev
          : "Treiber erfolgreich hochgeladen."
      );

    } catch (error: any) {
      // ERWEITERTES LOGGING
      console.error("❌ [handleUploadDrivers] Fehler beim Upload der Architektur-Treiber:", {
        workspaceId,
        fileName: targetFile?.name,
        fileSize: targetFile?.size,
        errorMessage: error?.message,
        fullError: error
      });

      setWorkflowStatus("error");
      setCurrentStep(error.message || "Treiber-Upload fehlgeschlagen.");
    } finally {
      setIsUploading(false);
      if (dicFileInputRef.current) dicFileInputRef.current.value = "";
    }
  };

  const hasDriversFromDIC = architectureDrivers.length > 0;

  const workflowControls = (
    <div style={topPanelStyle}>
      <section style={{ ...topSectionStyle, height: "300px" }}>
        <h3 style={panelTitleStyle}>Workspace</h3>
        <RepositoryInput value={repositoryUrl} onChange={setRepositoryUrl} />
        <button onClick={handleCloneRepository} disabled={isCloning || !repositoryUrl} style={primaryButtonStyle}>
          {isCloning ? (
            `Repository laden... (${cloneSeconds}s)`
          ) : (
            <>Repository laden <br />& vorbereiten</>
          )}
        </button>
        <div style={statusPillStyle(workspaceId ? "#065f46" : "#991b1b", workspaceId ? "#ecfdf5" : "#fef2f2")}>
          {workspaceId ? `Workspace: ${workspaceId}` : "Kein Workspace aktiv"}
        </div>
      </section>

      <section style={{ ...topSectionStyle, height: "300px" }}>
        <h3 style={panelTitleStyle}>Dokumentation</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }} >
          <input
            type="file"
            ref={docFileInputRef}
            onChange={(e) => handleUploadDocumentation(e.target.files)}
            style={{ display: "none" }}
          />
          <button
            onClick={() => docFileInputRef.current?.click()}
            disabled={isUploading || !workspaceId}
            style={secondaryButtonStyle}
          >
            {isUploading ? "Wird hochgeladen..." : "Dokument hochladen"}
          </button>

          <div style={{ borderTop: "1px solid rgba(0,0,0,0.08)", paddingTop: "10px", display: "flex", flexDirection: "column", gap: "10px" }}>
            <input
              type="url"
              placeholder="https://example.com/"
              value={crawlUrl}
              onChange={(event) => setCrawlUrl(event.target.value)}
              disabled={!workspaceId || isCrawling}
              style={inputStyle}
            />
            <button onClick={handleCrawlDocumentationAndUmapUpdate} disabled={isCrawling || !workspaceId || !crawlUrl} style={secondaryButtonStyle}>
              {isCrawling ? "Spiegele..." : "Dokumentation per URL spiegeln"}
            </button>
          </div>
        </div>
        <div style={{ marginTop: "12px", fontSize: "13px", color: "#4b5563" }}>
          {hasDocument ? "Dokumentation ist im Workspace verfügbar." : "Noch keine Dokumentation im Workspace erkannt."}
        </div>
      </section>

      <section style={{ ...topSectionStyle, height: "300px" }}>
        <h3 style={panelTitleStyle}>Architektur-Treiber</h3>
        {hasDriversFromDIC ? (
          <div style={{ padding: "12px", borderRadius: "8px", background: "#ecfdf5", color: "#065f46" }}>
            Architektur-Treiber aus dem DIC-Schritt vorhanden.
          </div>
        ) : (
          <>
            <input
              type="file"
              ref={dicFileInputRef}
              onChange={(e) => handleUploadDrivers(e.target.files)}
              style={{ display: "none" }}
            />
            <button
              onClick={() => dicFileInputRef.current?.click()}
              disabled={isUploading || !workspaceId}
              style={secondaryButtonStyle}
            >
              {isUploading ? "Wird hochgeladen..." : "Treiber hochladen"}
            </button>
          </>
        )}
      </section>

      <section style={{ ...topSectionStyle, height: "300px" }}>
        <h3 style={panelTitleStyle}>RAG-Übersicht</h3>
        {overview ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={metricRowStyle}>
              <span>Repository-Dateien</span>
              <strong>{overview.repository_files.length}</strong>
            </div>
            <div style={metricRowStyle}>
              <span>Hochgeladene Dateien</span>
              <strong>{overview.uploaded_files.length}</strong>
            </div>
            <div style={metricRowStyle}>
              <span>Repo-Chunks</span>
              <strong>{overview.repository_chunk_count}</strong>
            </div>
            <div style={metricRowStyle}>
              <span>Doc-Chunks</span>
              <strong>{overview.documentation_chunk_count}</strong>
            </div>
            <div style={metricRowStyle}>
              <span>Gesamt-Chunks</span>
              <strong>{overview.total_chunk_count}</strong>
            </div>
            {/* <div style={{ fontSize: "13px", color: "#4b5563" }}>
              <strong>Collections:</strong>
              <ul style={{ margin: "8px 0 0 18px", padding: 0 }}>
                {overview.collections.map((collection) => (
                  <li key={collection.name}>{collection.name}: {collection.count}</li>
                ))}
              </ul>
            </div> */}
          </div>
        ) : (
          <div style={{ color: "#6b7280", fontSize: "13px" }}>Noch kein Workspace oder RAG-Index verfügbar.</div>
        )}
      </section>

      <section style={{ ...topSectionStyle, gridColumn: "span 2" }}>
        <h3 style={panelTitleStyle}>Aktive Schritte</h3>
        {workflowMessages.length > 0 ? (
          <div ref={logContainerRef} style={logWindowStyle}>
            {workflowMessages.map((message, index) => (
              <div key={`${message}-${index}`} style={{ fontFamily: "monospace", fontSize: "12px", color: index === workflowMessages.length - 1 ? "#0f766e" : "#6b7280" }}>
                {message}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ color: "#6b7280", fontSize: "13px" }}>Noch keine Logs vorhanden.</div>
        )}
      </section>

      <section style={{ ...topSectionStyle, gridColumn: "span 2" }}>
        <h3 style={panelTitleStyle}>Status</h3>
        {currentStep ? (
          <div style={{ fontWeight: 600, color: workflowStatus === "error" ? "#991b1b" : workflowStatus === "success" ? "#166534" : "#1d4ed8" }}>
            {currentStep}
          </div>
        ) : (
          <div style={{ color: "#6b7280", fontSize: "13px" }}>Noch kein Status vorhanden.</div>
        )}
      </section>

      {workspaceId && !isCloning && workflowStatus !== "running" && (
        <div style={{
          gridColumn: "1 / -1",
          marginTop: "20px",
          padding: "15px",
          background: "#f8f9fa",
          border: "1px solid #dee2e6",
          borderRadius: "8px"
        }}>
          <h3 style={{ marginTop: 0, fontSize: "14px", color: "#333" }}>
            RAG Visualisierung
          </h3>
          <p style={{ fontSize: "12px", color: "#666", margin: "0 0 10px 0" }}>
            Interaktive 2D-Karte der Code- und Dokumentations-Embeddings.
            Nahe beieinander liegende Punkte haben ähnliche Inhalte.
          </p>
          <UMAPMap
            ref={umapMapRef}
            workspaceId={workspaceId}
            height={500}
            workflowStatus={workflowStatus}
          />
        </div>
      )}
    </div>
  );

  const renderActivePage = () => {
    switch (pageIndex) {
      case 0:
        return (
          <DICPage
            workspaceId={workspaceId}
            setWorkspaceId={setWorkspaceId}
            docFiles={[]}
            setDocFiles={() => undefined}
            dicFiles={[]}
            setDicFiles={() => undefined}
            architectureDrivers={architectureDrivers}
            setArchitectureDrivers={setArchitectureDrivers}
            onPersistArchitectureDrivers={persistArchitectureDrivers}
            showWorkflowControls={false}
            showWorkflowLogs={false}
          />
        );
      case 1:
        return (
          <SACPage
            workspaceId={workspaceId}
            docFiles={[]}
            setDocFiles={() => undefined}
            dicFiles={[]}
            setDicFiles={() => undefined}
            architectureDrivers={architectureDrivers}
            setArchitectureDrivers={setArchitectureDrivers}
            onPersistArchitectureDrivers={persistArchitectureDrivers}
            hasDocument={hasDocument}
            showWorkflowControls={false}
            showWorkflowLogs={false}
          />
        );
      case 2:
        return <DQCPage />;
      case 3:
        return <ACCPage />;
      case 4:
        return <CQCPage />;
      default:
        return <div>Seite nicht gefunden</div>;
    }
  };

  return (
    <div style={{ minHeight: "100vh", padding: "20px", background: "linear-gradient(180deg, #f7f8fb 0%, #eef2f7 100%)", fontFamily: "sans-serif" }}>
      <div style={{ maxWidth: "1600px", margin: "0 auto" }}>
        <div style={{ marginBottom: "20px", paddingBottom: "16px", borderBottom: "1px solid rgba(0,0,0,0.08)" }}>
          <h1 style={{ margin: 0, color: "#1f2937" }}>RateMate - AI for Fraunhofer RATE</h1>
        </div>

        {workflowControls}

        <Navigation
          currentPage={pageIndex}
          totalPages={pageTitles.length}
          onPrevious={() => setPageIndex((previous) => Math.max(0, previous - 1))}
          onNext={() => setPageIndex((previous) => Math.min(pageTitles.length - 1, previous + 1))}
        />
        <main style={{ display: "flex", flexDirection: "column", gap: "20px", marginTop: "24px", paddingTop: "24px" }}>
          <div style={{ padding: "8px 0", color: "#6b7280" }}>
            <strong>{pageTitles[pageIndex]}</strong>
          </div>

          <div style={{ minHeight: "400px" }}>
            {renderActivePage()}
          </div>
        </main>
      </div>
    </div>
  );
}

const topPanelStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
  gap: "16px",
  alignItems: "start"
};

const topSectionStyle: CSSProperties = {
  background: "rgba(255,255,255,0.92)",
  border: "1px solid rgba(15,23,42,0.08)",
  borderRadius: "16px",
  padding: "16px",
  boxShadow: "0 10px 30px rgba(15,23,42,0.06)",
  backdropFilter: "blur(8px)"
};

const panelTitleStyle: CSSProperties = {
  margin: "0 0 12px 0",
  fontSize: "15px",
  color: "#111827"
};

const inputStyle: CSSProperties = {
  width: "95%",
  padding: "5px 5px",
  border: "1px solid #d1d5db",
  borderRadius: "10px",
  fontSize: "14px"
};

const primaryButtonStyle: CSSProperties = {
  width: "100%",
  padding: "5px 5px",
  margin: "5px 5px",
  border: "none",
  borderRadius: "10px",
  background: "#0f172a",
  color: "#fff",
  fontWeight: 700,
  cursor: "pointer"
};

const secondaryButtonStyle: CSSProperties = {
  width: "100%",
  padding: "5px 5px",
  border: "1px solid #cbd5e1",
  borderRadius: "10px",
  background: "#fff",
  color: "#111827",
  fontWeight: 600,
  cursor: "pointer"
};

const metricRowStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: "12px",
  padding: "8px 0",
  borderBottom: "1px solid rgba(15,23,42,0.08)"
};

const logWindowStyle: CSSProperties = {
  maxHeight: "220px",
  overflowY: "auto",
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  padding: "12px",
  borderRadius: "12px",
  background: "#0f172a"
};

function statusPillStyle(color: string, background: string): CSSProperties {
  return {
    marginTop: "10px",
    padding: "8px 12px",
    borderRadius: "999px",
    background,
    color,
    fontSize: "13px",
    fontWeight: 600,
    display: "inline-flex",
    alignSelf: "flex-start"
  };
}