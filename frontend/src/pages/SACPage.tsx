import React, { useEffect, useState, useRef } from "react";
import FileUpload from "../components/FileUpload";
import ArchitectureDriversTable, { ArchitectureDriver } from "../components/ArchitectureDriversTable";
import StakeholderModeSelector, { StakeholderMode } from "../components/StakeholderModeSelector";
import { evaluateWorkspace, evaluateDriverSolutions, getProgressStreamUrl, uploadWorkspaceFiles, getWorkspaceDrivers, getWorkspaceDocumentUrl, crawlDocumentUrl, chat, checkDocumentExists, getRepositoryFiles } from "../services/api";

interface SACPageProps {
  workspaceId: string;
  docFiles: File[];
  setDocFiles: (files: File[]) => void;
  dicFiles: File[];
  setDicFiles: (files: File[]) => void;
  architectureDrivers: ArchitectureDriver[];
  setArchitectureDrivers: (drivers: ArchitectureDriver[]) => void;
  onPersistArchitectureDrivers?: (drivers: ArchitectureDriver[]) => Promise<void> | void;
  hasDocument: boolean;
  showWorkflowControls?: boolean;
  showWorkflowLogs?: boolean;
}

interface SACStakeholder {
  id: string;
  name: string;
  mode: StakeholderMode;
  notes: string;
}

export default function SACPage({ 
  workspaceId, 
  docFiles, 
  setDocFiles, 
  dicFiles, 
  setDicFiles, 
  architectureDrivers, 
  setArchitectureDrivers,
  onPersistArchitectureDrivers,
  hasDocument,
  showWorkflowControls = true,
  showWorkflowLogs = true
}: SACPageProps) {
  const [localHasDocument, setHasDocument] = useState<boolean>(false);
  const [crawlUrl, setCrawlUrl] = useState<string>(
    ""
  );

  // Logging & Status
  const [progressMessages, setProgressMessages] = useState<string[]>([]);
  const [processStatus, setProcessStatus] = useState<"idle" | "running" | "success" | "error">("idle");
  const [currentStep, setCurrentStep] = useState<string>("");
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isCrawling, setIsCrawling] = useState(false);
  const [evaluationSeconds, setEvaluationSeconds] = useState(0);

  const logContainerRef = useRef<HTMLDivElement>(null);

  const hasDriversFromDIC = architectureDrivers.length > 0;
  const canUploadDrivers = !hasDriversFromDIC;

  const [stakeholders, setStakeholders] = useState<SACStakeholder[]>([
    { id: "architect", name: "Software Architect", mode: "ignored", notes: "" },
    { id: "developer", name: "Lead Developer", mode: "ignored", notes: "" },
    { id: "external_validator", name: "External Validator", mode: "ignored", notes: "" },
  ]);

  // Prüfen, ob mindestens ein Stakeholder simuliert ist
  const hasSimulatedStakeholders = stakeholders.some(s => s.mode === "simulated");

  // Timer für die SAC-Evaluierung
  useEffect(() => {
    if (!isEvaluating) return;
    const timer = setInterval(() => setEvaluationSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isEvaluating]);

  // Driver Solutions mit Solution Adequacy
  const [driverSolutions, setDriverSolutions] = useState<Array<{
    driverName: string;
    driverId: string;
    solutionAdequacy: "NO" | "PARTIAL" | "FULL";
    adequacyNotes: string;
    steps: string[];
    prosOpportunities: string[];
    consRisks: string[];
  }>>([]);
  
  // Iterative Evaluation State
  const [currentDriverIndex, setCurrentDriverIndex] = useState<number>(0);
  const [totalDrivers, setTotalDrivers] = useState<number>(0);
  const [feedbackText, setFeedbackText] = useState<string>("");
  const [isIterativeEvaluation, setIsIterativeEvaluation] = useState<boolean>(false);

  // Chat State
  const [chatInput, setChatInput] = useState<string>("");
  const [chatMessages, setChatMessages] = useState<Array<{role: "user" | "assistant", content: string, timestamp: string}>>([]);
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);

  // State für Dokumentationsanzeige (PDF vs HTML)
  const [docViewMode, setDocViewMode] = useState<"pdf" | "html">("pdf");
  const [hasHtmlFiles, setHasHtmlFiles] = useState<boolean>(false);

  // 1. INITIALER LOAD: Prüfen, ob bereits Daten im Workspace liegen
  useEffect(() => {
    if (!workspaceId) return;
    
    getWorkspaceDrivers(workspaceId).then((data) => {
      if (data && data.length > 0) setArchitectureDrivers(data);
    });

    // Prüfen, ob Dokumentation existiert (ohne Datei herunterzuladen)
    // und ob HTML-Dateien vorhanden sind
    Promise.all([
      checkDocumentExists(workspaceId),
      getRepositoryFiles(workspaceId)
    ]).then(([docExists, repoData]) => {
      setHasDocument(docExists);
      
      const hasHtml = (repoData.uploaded_files || []).some((f: string) => f.toLowerCase().endsWith(".html"));
      setHasHtmlFiles(hasHtml);
      
      // Wenn nur HTML vorhanden ist, auf HTML-View umstellen
      if (hasHtml && !docExists) {
        setDocViewMode("html");
      }
    });
  }, [workspaceId, setArchitectureDrivers]);

  // 2. AUTOMATISCHER UPLOAD BEI DATEIAUSWAHL (Nutzt jetzt die globalen Props)
  useEffect(() => {
    if (!workspaceId || (docFiles.length === 0 && dicFiles.length === 0)) return;

    const performAutoUpload = async () => {
      try {
        setIsUploading(true);
        setCurrentStep("Dateien werden hochgeladen...");
        setProcessStatus("running");

        await uploadWorkspaceFiles(workspaceId, docFiles[0], hasDriversFromDIC ? undefined : dicFiles[0]);
        
        // Prüfen, ob Dokumentation existiert
        const docExists = await checkDocumentExists(workspaceId);
        setHasDocument(docExists);
        const freshDrivers = await getWorkspaceDrivers(workspaceId);
        setArchitectureDrivers(freshDrivers);

        setProcessStatus("idle");
        setCurrentStep("Upload abgeschlossen. Dokumente bereit zur Analyse.");
      } catch (err: any) {
        setProcessStatus("error");
        setCurrentStep("Automatischer Upload fehlgeschlagen: " + err.message);
      } finally {
        setIsUploading(false);
      }
    };

    performAutoUpload();
  }, [docFiles, dicFiles, workspaceId, hasDriversFromDIC, setArchitectureDrivers]);

  // 3. SSE Log-Stream Verbindung
  useEffect(() => {
    if (!workspaceId || processStatus !== "running" || isUploading) return;

    const eventSource = new EventSource(getProgressStreamUrl(workspaceId));

    eventSource.onmessage = (event) => {
      const message = event.data;
      setProgressMessages((previous) => {
        if (previous.includes(message)) return previous;
        return [...previous, message];
      });
      setCurrentStep(message);

      const msgLower = message.toLowerCase();
      if (msgLower.includes("error") || msgLower.includes("fehlgeschlagen")) {
        setProcessStatus("error");
        setIsEvaluating(false);
        eventSource.close();
      }
    };

    eventSource.onerror = () => {
      setProcessStatus("error");
      setIsEvaluating(false);
      eventSource.close();
    };

    return () => eventSource.close();
  }, [workspaceId, processStatus, isUploading, isCrawling]);

  // Timer & Auto-Scroll
  useEffect(() => {
    if (!isEvaluating) return;
    const timer = setInterval(() => setEvaluationSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isEvaluating]);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTo({ top: logContainerRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [progressMessages]);

  // 4. CRAWLER-AUFRUF
  const handleWebCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !crawlUrl) return;

    try {
      setIsCrawling(true);
      setProcessStatus("running");
      setCurrentStep("Dokumentation wird via Web-Crawler gespiegelt und im RAG-System indexiert...");

      await crawlDocumentUrl(workspaceId, crawlUrl);

      setHasDocument(true);
      setProcessStatus("success");
      setCurrentStep("Dokumentation erfolgreich gespiegelt und indexiert! Bereit zur Analyse.");
      setCrawlUrl("");
    } catch (err: any) {
      setProcessStatus("error");
      setCurrentStep("Netzwerkfehler beim Crawling: " + err.message);
    } finally {
      setIsCrawling(false);
    }
  };

  // 7. CHAT-FUNKTION
  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !workspaceId || isChatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput("");
    
    // Benutzer-Nachricht hinzufügen
    const now = new Date();
    const timestamp = now.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    
    setChatMessages(prev => [...prev, {
      role: "user",
      content: userMessage,
      timestamp
    }]);

    setIsChatLoading(true);

    try {
      const response = await chat(workspaceId, userMessage);
      
      setChatMessages(prev => [...prev, {
        role: "assistant",
        content: response.answer,
        timestamp: new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
      }]);
    } catch (err: any) {
      setChatMessages(prev => [...prev, {
        role: "assistant",
        content: `Fehler: ${err.message}`,
        timestamp
      }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // 5. EVALUIERUNG STARTEN
  const handleRunAdequacyCheck = async () => {
    if (!workspaceId || !documentReady) return;

    // Prüfen, ob mindestens ein Stakeholder auf "simulated" steht
    const simulatedStakeholders = stakeholders.filter(s => s.mode === "simulated");
    if (simulatedStakeholders.length === 0) {
      alert("Bitte wählen Sie mindestens einen Stakeholder im Modus 'Simulated' aus, um die SAC-Evaluierung zu starten.");
      return;
    }

    try {
      setIsEvaluating(true);
      setEvaluationSeconds(0);
      setProcessStatus("running");
      setCurrentStep("Agenten analysieren Code & Dokumentation. Bitte warten (Dauer ca. 30-60s)...");
      
      // Zuerst die traditionelle Evaluierung - nur für simulated Stakeholder
      const data = await evaluateWorkspace(workspaceId, simulatedStakeholders.map(s => ({ id: s.id, mode: s.mode })));

      console.log("[SAC] Evaluation result:", data);
      
      setStakeholders((prev) =>
        prev.map((s) => {
          const notes = data[`${s.id}_notes`];
          console.log(`Setting notes for ${s.id}:`, notes);
          if (notes) return { ...s, notes: String(notes) };
          return s;
        })
      );

      // Driver Solutions mit Solution Adequacy abrufen - nur für simulated Stakeholder
      try {
        const driverSolutionsData = await evaluateDriverSolutions(workspaceId, simulatedStakeholders.map(s => ({ id: s.id, mode: s.mode })));
        setDriverSolutions(driverSolutionsData.driver_solutions.map(ds => ({
          driverName: ds.driverName,
          driverId: ds.driverId,
          solutionAdequacy: ds.solutionAdequacy,
          adequacyNotes: ds.adequacyNotes,
          steps: ds.steps,
          prosOpportunities: ds.prosOpportunities,
          consRisks: ds.consRisks
        })));
        setTotalDrivers(driverSolutionsData.total_drivers);
        setCurrentDriverIndex(driverSolutionsData.current_driver_index);
        
        // Wenn nicht alle Treiber verarbeitet wurden, iterative Evaluation starten
        if (!driverSolutionsData.completed && driverSolutionsData.total_drivers > 0) {
          setIsIterativeEvaluation(true);
          setCurrentStep(`Treiber ${driverSolutionsData.current_driver_index + 1} von ${driverSolutionsData.total_drivers} verarbeitet. Weitere Iterationen möglich.`);
        } else {
          setProcessStatus("success");
          setCurrentStep("Solution Adequacy Check erfolgreich beendet!");
        }
      } catch (err) {
        console.warn("Driver Solutions evaluation failed:", err);
        setProcessStatus("error");
        setCurrentStep("Fehler bei der Treiber-Evaluierung.");
      }

    } catch (err: any) {
      console.error(err);
      setProcessStatus("error");
      setCurrentStep(err.message || "Fehler während des Adequacy Checks.");
    } finally {
      setIsEvaluating(false);
    }
  };
  
  // 6. ITERATIVE EVALUATION FÜR NÄCHSTEN TREIBER
  const handleIterativeEvaluation = async () => {
    if (!workspaceId) return;

    try {
      setIsEvaluating(true);
      setProcessStatus("running");
      setCurrentStep(`Evaluiere Treiber ${currentDriverIndex + 1} von ${totalDrivers}...`);
      
      // Bei Iterationen (driver_index > 0) keine Stakeholder übergeben,
      // damit im Backend nur judge_agent verwendet wird
      const driverSolutionsData = await evaluateDriverSolutions(
        workspaceId, 
        currentDriverIndex === 0 ? stakeholders.filter(s => s.mode === "simulated").map(s => ({ id: s.id, mode: s.mode })) : undefined, 
        currentDriverIndex
      );
      
      // Neue Lösungen hinzufügen (oder aktualisieren)
      const newSolutions = driverSolutionsData.driver_solutions.map(ds => ({
        driverName: ds.driverName,
        driverId: ds.driverId,
        solutionAdequacy: ds.solutionAdequacy,
        adequacyNotes: ds.adequacyNotes,
        steps: ds.steps,
        prosOpportunities: ds.prosOpportunities,
        consRisks: ds.consRisks
      }));
      
      setDriverSolutions(prev => {
        const updated = [...prev];
        // Ersetze oder füge hinzu
        const existingIndex = updated.findIndex(s => s.driverId === newSolutions[0]?.driverId);
        if (existingIndex >= 0) {
          updated[existingIndex] = newSolutions[0];
        } else {
          updated.push(...newSolutions);
        }
        return updated;
      });
      
      setCurrentDriverIndex(driverSolutionsData.current_driver_index + 1);
      setTotalDrivers(driverSolutionsData.total_drivers);
      
      if (driverSolutionsData.completed) {
        setIsIterativeEvaluation(false);
        setProcessStatus("success");
        setCurrentStep("Alle Treiber erfolgreich evaluiert!");
      } else {
        setCurrentStep(`Treiber ${driverSolutionsData.current_driver_index + 1} von ${driverSolutionsData.total_drivers} verarbeitet. Weitere Iterationen möglich.`);
      }
    } catch (err: any) {
      console.error("Iterative evaluation failed:", err);
      setProcessStatus("error");
      setCurrentStep("Fehler bei der iterativen Evaluierung.");
    } finally {
      setIsEvaluating(false);
    }
  };

  const documentReady = hasDocument || localHasDocument;

  return (
    <div style={{ padding: "10px" }}>
      <div style={{ borderBottom: "1px solid #eee", paddingBottom: "10px", marginBottom: "20px" }}>
        <p style={{ margin: 0, fontSize: "14px", color: "#666" }}>
          Automatischer Daten-Import aktiv. Workspace:{" "}
          <code style={{ background: "#f5f5f5", padding: "2px 6px", borderRadius: "4px", color: workspaceId ? "#009688" : "#cc0000", fontWeight: "bold", fontFamily: "monospace" }}>
            {workspaceId || "Kein aktiver Workspace!"}
          </code>
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "30px", alignItems: "start" }}>
        
        {/* LINKE SPALTE: DOKUMENTATION & TREIBER */}
        <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
          
          {/* PDF/HTML Viewer */}
          <div style={{ border: "1px solid #ddd", borderRadius: "8px", padding: "15px", background: "#fdfdfd" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px" }}>
              <h3 style={{ marginTop: 0 }}>System-Dokumentation</h3>
              {hasDocument && hasHtmlFiles && (
                <div style={{ display: "flex", gap: "5px" }}>
                  <button
                    onClick={() => setDocViewMode("pdf")}
                    style={{
                      padding: "5px 12px",
                      border: docViewMode === "pdf" ? "2px solid #007bff" : "1px solid #ddd",
                      borderRadius: "4px",
                      background: docViewMode === "pdf" ? "#007bff" : "#fff",
                      color: docViewMode === "pdf" ? "#fff" : "#333",
                      cursor: "pointer",
                      fontSize: "12px"
                    }}
                  >
                    PDF
                  </button>
                  <button
                    onClick={() => setDocViewMode("html")}
                    style={{
                      padding: "5px 12px",
                      border: docViewMode === "html" ? "2px solid #007bff" : "1px solid #ddd",
                      borderRadius: "4px",
                      background: docViewMode === "html" ? "#007bff" : "#fff",
                      color: docViewMode === "html" ? "#fff" : "#333",
                      cursor: "pointer",
                      fontSize: "12px"
                    }}
                  >
                    HTML
                  </button>
                </div>
              )}
            </div>
            
            {hasHtmlFiles && docViewMode === "html" ? (
              // HTML Viewer
              <iframe 
                src={`${getWorkspaceDocumentUrl(workspaceId, "html")}#toolbar=0`} 
                title="Architecture Documentation (HTML)"
                style={{ width: "100%", height: "500px", border: "1px solid #ccc", borderRadius: "4px" }}
              />
            ) : documentReady ? (
              // PDF Viewer
              <iframe 
                src={`${getWorkspaceDocumentUrl(workspaceId)}#toolbar=0`} 
                title="Architecture Documentation"
                style={{ width: "100%", height: "500px", border: "1px solid #ccc", borderRadius: "4px" }}
              />
            ) : (
              <div style={{ height: "200px", display: "flex", alignItems: "center", justifyContent: "center", background: "#f5f5f5", border: "1px dashed #ccc", borderRadius: "4px", color: "#888", fontStyle: "italic" }}>
                Noch kein Dokument hochgeladen. Nutzen Sie den Upload oder Crawler auf der rechten Seite.
              </div>
            )}
          </div>

          {/* iSAQB Treiber Tabelle (Greift auf die ge-lifteten architectureDrivers zu) */}
          <div style={{ border: "1px solid #ddd", borderRadius: "8px", padding: "15px", background: "#fdfdfd" }}>
            {architectureDrivers.length > 0 ? (
              <ArchitectureDriversTable drivers={architectureDrivers} onDriversChange={onPersistArchitectureDrivers} />
            ) : (
              <div style={{ padding: "20px", textAlign: "center", color: "#999", fontStyle: "italic" }}>
                Keine iSAQB Architektur-Treiber im System gefunden.
              </div>
            )}
          </div>
        </div>

        {/* RECHTE SPALTE: STEUERUNG, LOGS & EXPERTEN-MUTATION */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          
          {/* INPUT CENTER (UPLOAD & CRAWLER) */}
          {showWorkflowControls && (
            <div style={{ background: "#fafafa", padding: "15px", borderRadius: "8px", border: "1px solid #eee", display: "flex", flexDirection: "column", gap: "15px" }}>
              <div>
                <h3 style={{ marginTop: 0 }}>1a. Architektur-Dokumentation hochladen</h3>
                <FileUpload files={docFiles} onChange={setDocFiles} />
              </div>

              <div style={{ borderTop: "1px solid #e9ecef", paddingTop: "15px" }}>
                <h3 style={{ fontSize: "15px", marginBottom: "5px", marginTop: 0 }}>1b. Oder Dokumentations-URL spiegeln (Web-Crawler)</h3>
                <form onSubmit={handleWebCrawl} style={{ display: "flex", gap: "10px" }}>
                  <input
                    type="url"
                    value={crawlUrl}
                    onChange={(e) => setCrawlUrl(e.target.value)}
                    disabled={isEvaluating || isUploading || isCrawling || !workspaceId}
                    style={{
                      flex: 1,
                      padding: "8px 12px",
                      border: "1px solid #ccc",
                      borderRadius: "4px",
                      fontSize: "14px",
                      outline: "none"
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isEvaluating || isUploading || isCrawling || !crawlUrl || !workspaceId}
                    style={{
                      background: (crawlUrl && !isEvaluating && !isUploading && !isCrawling) ? "#4a90e2" : "#ccc",
                      color: "#fff",
                      border: "none",
                      padding: "8px 16px",
                      borderRadius: "4px",
                      fontSize: "14px",
                      fontWeight: "bold",
                      cursor: (crawlUrl && !isEvaluating && !isUploading && !isCrawling) ? "pointer" : "not-allowed"
                    }}
                  >
                    {isCrawling ? "Spiegele..." : "Crawl"}
                  </button>
                </form>
                <p style={{ fontSize: "11px", color: "#999", margin: "4px 0 0 0" }}>
                  Liest rekursiv alle HTML-Unterseiten ein und speichert sie im RAG-System.
                </p>
              </div>

              <div style={{ borderTop: "1px solid #e9ecef", paddingTop: "15px" }}>
                <h3 style={{ fontSize: "15px", marginBottom: "5px", marginTop: 0 }}>1c. Treiber-Upload nur ohne DIC-Ergebnis</h3>
                {canUploadDrivers ? (
                  <FileUpload files={dicFiles} onChange={setDicFiles} />
                ) : (
                  <div style={{ padding: "12px", border: "1px solid #d8e2dc", borderRadius: "4px", background: "#f1f8f4", color: "#2f6b3d", fontSize: "13px" }}>
                    Architektur-Treiber wurden bereits im DIC-Schritt bereitgestellt. Manueller Upload ist deaktiviert.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* START-BUTTON */}
          <div>
            <button 
              disabled={isEvaluating || isUploading || isCrawling || !documentReady || !workspaceId || !hasSimulatedStakeholders} 
              onClick={handleRunAdequacyCheck}
              style={{ 
                  width: "100%", 
                  background: (documentReady && workspaceId && !isEvaluating && !isCrawling && hasSimulatedStakeholders) ? "#009688" : "#ccc", 
                  color: "#fff", 
                  border: "none", 
                  padding: "14px", 
                  borderRadius: "4px", 
                  fontSize: "16px",
                  cursor: (documentReady && workspaceId && !isEvaluating && !isCrawling && hasSimulatedStakeholders) ? "pointer" : "not-allowed", 
                  fontWeight: "bold"
              }}
            >
              {isEvaluating ? `Prüfe Eignung... (${evaluationSeconds}s)` : "Solution Adequacy Check starten"}
            </button>
            <p style={{ fontSize: "11px", color: "#666", marginTop: "8px", textAlign: "center" }}>
              {hasSimulatedStakeholders 
                ? "Mindestens ein Stakeholder im Modus 'Simulated' ausgewählt." 
                : "Bitte wählen Sie mindestens einen Stakeholder im Modus 'Simulated' aus."}
            </p>
          </div>

          {/* STATUS- & LIVE-LOG-FENSTER */}
          {processStatus !== "idle" && (
            <div style={{
              padding: "12px", borderRadius: "6px", fontWeight: "bold", fontSize: "14px",
              background: processStatus === "running" ? "#e3f2fd" : processStatus === "success" ? "#e8f5e9" : "#ffebee",
              color: processStatus === "running" ? "#0d47a1" : processStatus === "success" ? "#1b5e20" : "#b71c1c",
              border: `1px solid ${processStatus === "running" ? "#2196f3" : processStatus === "success" ? "#4caf50" : "#f44336"}`
            }}>
              {currentStep}
            </div>
          )}

          {showWorkflowLogs && progressMessages.length > 0 && !isUploading && (
            <div 
              ref={logContainerRef}
              style={{ padding: "12px", border: "1px solid #ddd", borderRadius: "6px", background: "#1e1e1e", color: "#fff", maxHeight: "180px", overflowY: "auto" }}
            >
              <h4 style={{ marginTop: 0, color: "#aaa", fontSize: "12px" }}>Prüf-Schritte</h4>
              {progressMessages.map((message, index) => (
                <div key={index} style={{ fontFamily: "monospace", fontSize: "12px", color: index === progressMessages.length - 1 ? "#69db7c" : "#777" }}>
                  ➔ {message}
                </div>
              ))}
            </div>
          )}

          {/* DIE 3 AGENTEN NOTIZEN-KARTEN */}
          <h3>2. Ergebnisse der Prüf-Experten</h3>
          {stakeholders.map((stakeholder, index) => (
            <StakeholderModeSelector
              key={stakeholder.id}
              stakeholder={stakeholder}
              onModeChange={(mode) => {
                setStakeholders((prev) => {
                  console.log(`Mode Change: ${mode}`);
                  const copy = [...prev];
                  copy[index] = { ...copy[index], mode };
                  return copy;
                });
                console.log(`Stakeholder ${stakeholder.name} mode changed to ${stakeholder.mode}`);
              }}
              onNotesChange={(notes) => {
                setStakeholders((prev) => {
                  const copy = [...prev];
                  copy[index] = { ...copy[index], notes };
                  return copy;
                });
              }}
            />
          ))}

          {/* DRIVER SOLUTIONS MIT AMPEL */}
          {driverSolutions.length > 0 && (
            <div style={{ marginTop: "20px" }}>
              <h3>3. Driver Solution Templates (nach Priorität sortiert)</h3>
              {driverSolutions.map((solution, index) => (
                <div key={solution.driverId} style={{ 
                  border: "1px solid #ddd", 
                  borderRadius: "8px", 
                  padding: "15px", 
                  background: "#fff",
                  marginBottom: "15px"
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                    <span style={{ 
                      fontWeight: "bold", 
                      fontSize: "14px",
                      background: solution.solutionAdequacy === "FULL" ? "#d1fae5" : solution.solutionAdequacy === "PARTIAL" ? "#fef3c7" : "#fee2e2",
                      color: solution.solutionAdequacy === "FULL" ? "#065f46" : solution.solutionAdequacy === "PARTIAL" ? "#92400e" : "#991b1b",
                      padding: "4px 12px",
                      borderRadius: "999px"                    }}>
                      {solution.solutionAdequacy} Solution Adequacy
                    </span>
                    <span style={{ color: "#666", fontSize: "12px" }}>
                      {solution.driverName} ({solution.driverId})
                    </span>
                  </div>
                  
                  <div style={{ marginTop: "10px" }}>
                    <h4 style={{ fontSize: "13px", color: "#333", margin: "0 0 5px 0" }}>Bewertung</h4>
                    <p style={{ fontSize: "13px", color: "#555", margin: 0, whiteSpace: "pre-wrap" }}>
                      {solution.adequacyNotes}
                    </p>
                  </div>

                  {solution.steps.length > 0 && (
                    <div style={{ marginTop: "10px" }}>
                      <h4 style={{ fontSize: "13px", color: "#333", margin: "0 0 5px 0" }}>Lösungsschritte</h4>
                      <ul style={{ fontSize: "12px", color: "#555", margin: "5px 0", paddingLeft: "20px" }}>
                        {solution.steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(solution.prosOpportunities.length > 0 || solution.consRisks.length > 0) && (
                    <div style={{ 
                      display: "grid", 
                      gridTemplateColumns: "1fr 1fr", 
                      gap: "10px", 
                      marginTop: "10px" 
                    }}>
                      {solution.prosOpportunities.length > 0 && (
                        <div style={{ background: "#f0fdf4", padding: "8px", borderRadius: "6px" }}>
                          <h4 style={{ fontSize: "12px", color: "#166534", margin: "0 0 5px 0" }}>Vorteile & Chancen</h4>
                          <ul style={{ fontSize: "11px", color: "#15803d", margin: 0, paddingLeft: "16px" }}>
                            {solution.prosOpportunities.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {solution.consRisks.length > 0 && (
                        <div style={{ background: "#fef2f2", padding: "8px", borderRadius: "6px" }}>
                          <h4 style={{ fontSize: "12px", color: "#991b1b", margin: "0 0 5px 0" }}>Risiken & Nachteile</h4>
                          <ul style={{ fontSize: "11px", color: "#b91c1c", margin: 0, paddingLeft: "16px" }}>
                            {solution.consRisks.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ITERATIVE EVALUATION UI */}
          {isIterativeEvaluation && (
            <div style={{ 
              marginTop: "20px", 
              padding: "15px", 
              background: "#fff8e1", 
              border: "1px solid #ffe082", 
              borderRadius: "8px"
            }}>
              <h3 style={{ marginTop: 0, fontSize: "14px", color: "#e65100" }}>
                Iterative Evaluation
              </h3>
              <p style={{ fontSize: "12px", color: "#666", margin: "0 0 10px 0" }}>
                Treiber {currentDriverIndex + 1} von {totalDrivers} verarbeitet.
                Sie können jetzt Feedback geben oder zur nächsten Iteration übergehen.
              </p>
              
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Geben Sie Feedback zum aktuellen Treiber ein (optional)..."
                style={{
                  width: "100%",
                  padding: "10px",
                  border: "1px solid #ccc",
                  borderRadius: "4px",
                  fontSize: "13px",
                  minHeight: "60px",
                  resize: "vertical",
                  marginBottom: "10px"
                }}
              />
              
              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  onClick={handleIterativeEvaluation}
                  disabled={isEvaluating}
                  style={{
                    flex: 1,
                    background: isEvaluating ? "#ccc" : "#ff9800",
                    color: "#fff",
                    border: "none",
                    padding: "10px 16px",
                    borderRadius: "4px",
                    fontSize: "14px",
                    fontWeight: "bold",
                    cursor: isEvaluating ? "not-allowed" : "pointer"
                  }}
                >
                  {isEvaluating ? "Evaluiere..." : "Nächste Iteration"}
                </button>
                
                <button
                  onClick={() => {
                    setIsIterativeEvaluation(false);
                    setFeedbackText("");
                    setCurrentDriverIndex(0);
                    setTotalDrivers(0);
                  }}
                  disabled={isEvaluating}
                  style={{
                    background: isEvaluating ? "#ccc" : "#757575",
                    color: "#fff",
                    border: "none",
                    padding: "10px 16px",
                    borderRadius: "4px",
                    fontSize: "14px",
                    fontWeight: "bold",
                    cursor: isEvaluating ? "not-allowed" : "pointer"
                  }}
                >
                  Fertig
                </button>
              </div>
            </div>
          )}

          {/* CHAT INTERFACE */}
          <div style={{ 
            marginTop: "20px", 
            padding: "15px", 
            background: "#f8f9fa", 
            border: "1px solid #dee2e6", 
            borderRadius: "8px"
          }}>
            <h3 style={{ marginTop: 0, fontSize: "14px", color: "#333" }}>
              💬 Chat - Fragen zu Code & Dokumentation
            </h3>
            <p style={{ fontSize: "12px", color: "#666", margin: "0 0 10px 0" }}>
              Stellen Sie Fragen zum Code, zur Architektur oder zur Dokumentation. 
              Das System nutzt RAG für kontextbasierte Antworten.
            </p>
            
            <div style={{ 
              display: "flex", 
              flexDirection: "column", 
              gap: "10px",
              maxHeight: "400px",
              overflowY: "auto"
            }}>
              {/* Chat Messages */}
              <div style={{ 
                display: "flex", 
                flexDirection: "column", 
                gap: "8px",
                flex: 1,
                overflowY: "auto"
              }}>
                {chatMessages.map((msg, index) => (
                  <div 
                    key={index} 
                    style={{ 
                      padding: "10px 12px",
                      borderRadius: "8px",
                      maxWidth: "90%",
                      fontSize: "13px",
                      lineHeight: "1.5"
                    }}
                    className={msg.role === "user" ? "self-end" : "self-start"}
                  >
                    <div style={{
                      background: msg.role === "user" ? "#009688" : "#e9ecef",
                      color: msg.role === "user" ? "#fff" : "#333",
                      padding: "8px 12px",
                      borderRadius: "12px",
                      wordWrap: "break-word"
                    }}>
                      {msg.content}
                    </div>
                    <div style={{ 
                      fontSize: "10px", 
                      color: "#999", 
                      marginTop: "4px",
                      textAlign: msg.role === "user" ? "right" : "left"
                    }}>
                      {msg.role === "user" ? "Sie" : "System"} • {msg.timestamp}
                    </div>
                  </div>
                ))}
                {isChatLoading && (
                  <div style={{ 
                    padding: "10px 12px",
                    background: "#e9ecef",
                    borderRadius: "12px",
                    maxWidth: "90%",
                    fontSize: "13px",
                    color: "#666"
                  }}>
                    🤔 Antwort wird generiert...
                  </div>
                )}
              </div>
              
              {/* Chat Input */}
              <form onSubmit={handleChatSubmit} style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Stellen Sie eine Frage zum Code oder zur Dokumentation..."
                  disabled={isChatLoading || !workspaceId}
                  style={{
                    flex: 1,
                    padding: "10px 12px",
                    border: "1px solid #ced4da",
                    borderRadius: "6px",
                    fontSize: "13px",
                    outline: "none"
                  }}
                />
                <button
                  type="submit"
                  disabled={isChatLoading || !chatInput.trim() || !workspaceId}
                  style={{
                    background: (chatInput.trim() && !isChatLoading && workspaceId) ? "#009688" : "#ccc",
                    color: "#fff",
                    border: "none",
                    padding: "10px 16px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: "bold",
                    cursor: (chatInput.trim() && !isChatLoading && workspaceId) ? "pointer" : "not-allowed"
                  }}
                >
                  {isChatLoading ? "..." : "Senden"}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}