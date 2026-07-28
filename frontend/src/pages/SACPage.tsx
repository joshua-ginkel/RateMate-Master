import React, { useEffect, useState, useRef } from "react";
import FileUpload from "../components/FileUpload";
import { ArchitectureDriver } from "../components/ArchitectureDriversTable";
import StakeholderModeSelector, { StakeholderMode } from "../components/StakeholderModeSelector";
import CollapsibleArchitectureDriver from "../components/CollapsibleArchitectureDriver";
import { evaluateWorkspace, evaluateDriverSolutions, getProgressStreamUrl, uploadWorkspaceFiles, getWorkspaceDrivers, getWorkspaceDocumentUrl, crawlDocumentUrl, chat, checkDocumentExists, getRepositoryFiles, getCrawlUrl, getProxyWebsiteUrl, identifyArchitectureDecisions } from "../services/api";
import CollapsibleDriverSolution from "../components/CollapsibleDriverSolution";
import CollapsibleArchitectureDecisions, { ArchitectureDecision } from "../components/CollapsibleArchitectureDecisions";
import ChatInterface from "../components/Chat";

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

  // State für Crawl-URL (für direkte Anzeige der Website)
  const [crawlUrl, setCrawlUrl] = useState<string>("");
  const [displayUrl, setDisplayUrl] = useState<string>("");
  const [proxyUrl, setProxyUrl] = useState<string>("");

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
    relevantCodePassages: string[];
  }>>([]);

  // Iterative Evaluation State
  const [currentDriverIndex, setCurrentDriverIndex] = useState<number>(0);
  const [totalDrivers, setTotalDrivers] = useState<number>(0);
  const [feedbackText, setFeedbackText] = useState<string>("");
  const [isIterativeEvaluation, setIsIterativeEvaluation] = useState<boolean>(false);

  // Expand/Collapse State for Driver Solutions
  const [expandedDrivers, setExpandedDrivers] = useState<Set<string>>(new Set());

  // State für Architektur-Entscheidungen
  const [architectureDecisions, setArchitectureDecisions] = useState<ArchitectureDecision[]>([]);
  const [expandedArchitectureDecisions, setExpandedArchitectureDecisions] = useState<boolean>(false);
  const [isIdentifyingDecisions, setIsIdentifyingDecisions] = useState<boolean>(false);

  const toggleDriverExpansion = (driverId: string) => {
    setExpandedDrivers(prev => {
      const next = new Set(prev);
      if (next.has(driverId)) {
        next.delete(driverId);
      } else {
        next.add(driverId);
      }
      return next;
    });
  };

  // State für ausgewählten iSAQB Treiber
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);

  // Chat State
  const [chatInput, setChatInput] = useState<string>("");
  const [chatMessages, setChatMessages] = useState<Array<{ role: "user" | "assistant", content: string, timestamp: string }>>([]);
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
      getRepositoryFiles(workspaceId),
      getCrawlUrl(workspaceId)
    ]).then(([docExists, repoData, crawlUrl]) => {
      setHasDocument(docExists);

      const hasHtml = (repoData.uploaded_files || []).some((f: string) => f.toLowerCase().endsWith(".html"));
      setHasHtmlFiles(hasHtml);

      // Wenn nur HTML vorhanden ist, auf HTML-View umstellen
      if (hasHtml && !docExists) {
        setDocViewMode("html");
      }

      // Crawl-URL setzen für direkte Anzeige
      if (crawlUrl) {
        console.log("[SAC] Crawl-URL geladen:", crawlUrl);
        setCrawlUrl(crawlUrl);
        setDisplayUrl(crawlUrl);
        // Proxy-URL setzen für iframe-Anzeige
        setProxyUrl(getProxyWebsiteUrl(workspaceId));
      }
    });
  }, [workspaceId, setArchitectureDrivers]);

  // 1b. RELOAD CRAWL-URL BEIM BETRETEN DER SEITE (z.B. nach Wechsel von DIC zu SAC)
  useEffect(() => {
    if (!workspaceId) return;

    // Crawl-URL neu laden, falls sie nachträglich verfügbar ist
    getCrawlUrl(workspaceId).then((crawlUrl) => {
      if (crawlUrl) {
        console.log("[SAC] Crawl-URL nachgeladen:", crawlUrl);
        setCrawlUrl(crawlUrl);
        setDisplayUrl(crawlUrl);
        // Proxy-URL setzen für iframe-Anzeige
        setProxyUrl(getProxyWebsiteUrl(workspaceId));
      }
    });
  }, []);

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

  // Handler zum Aktualisieren von Driver Solutions
  const updateDriverSolution = (driverId: string, field: string, value: string) => {
    if (isEvaluating || isUploading || isCrawling) return;

    const nextSolutions = [...driverSolutions];
    const driverIndex = nextSolutions.findIndex(ds => ds.driverId === driverId);
    if (driverIndex === -1) return;

    // Support for nested fields like steps.0, prosOpportunities.1, etc.
    if (field.includes(".")) {
      const [arrayField, index] = field.split(".");
      const driverSolution = nextSolutions[driverIndex];
      const arrayValue = driverSolution[arrayField as keyof typeof driverSolution] as string[];
      const newArray = [...arrayValue];
      newArray[parseInt(index)] = value;
      nextSolutions[driverIndex] = {
        ...driverSolution,
        [arrayField]: newArray
      };
    } else {
      nextSolutions[driverIndex] = {
        ...nextSolutions[driverIndex],
        [field]: value
      };
    }

    setDriverSolutions(nextSolutions);
  };

  // 4. CRAWLER-AUFRUF
  const handleWebCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !crawlUrl) return;

    try {
      setIsCrawling(true);
      setProcessStatus("running");
      setCurrentStep("Dokumentation wird gespiegelt...");

      await crawlDocumentUrl(workspaceId, crawlUrl);

      setHasDocument(true);
      setHasHtmlFiles(true);
      setDocViewMode("html");
      setProcessStatus("success");
      setCurrentStep("Dokumentation erfolgreich gespiegelt! Bereit zur RAG-Indexierung.");
      // Crawl-URL behalten für Anzeige im iframe
      console.log("[SAC] Crawl abgeschlossen, URL setzen:", crawlUrl);
      setDisplayUrl(crawlUrl);
      // Proxy-URL setzen für iframe-Anzeige
      setProxyUrl(getProxyWebsiteUrl(workspaceId));
      // Eingabefeld leeren für nächste URL
      setCrawlUrl("");

      // Crawl-URL neu laden, um sicherzustellen, dass der Backend-Endpunkt verfügbar ist
      setTimeout(async () => {
        const freshCrawlUrl = await getCrawlUrl(workspaceId);
        if (freshCrawlUrl) {
          console.log("[SAC] Crawl-URL nach Crawl neu geladen:", freshCrawlUrl);
          setDisplayUrl(freshCrawlUrl);
          setProxyUrl(getProxyWebsiteUrl(workspaceId));
        }
      }, 1000);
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

  // 5b. ARCHITEKTUR-ENTSCHEIDUNGEN IDENTIFIZIEREN
  const handleIdentifyArchitectureDecisions = async () => {
    if (!workspaceId) return;

    try {
      setIsIdentifyingDecisions(true);
      setCurrentStep("Architektur-Entscheidungen werden identifiziert... (Dauer ca. 30-60s)");

      const result = await identifyArchitectureDecisions(workspaceId);
      console.log("[SAC] Architecture decisions result:", result);

      setArchitectureDecisions(result.decisions || []);

      setCurrentStep(`Identifiziert: ${result.total_decisions} Architektur-Entscheidung(en)`);
    } catch (err: any) {
      console.error("Identify architecture decisions failed:", err);
      setCurrentStep("Fehler bei der Identifizierung von Architektur-Entscheidungen.");
      alert("Fehler: " + (err.message || "Unbekannter Fehler"));
    } finally {
      setIsIdentifyingDecisions(false);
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
          consRisks: ds.consRisks,
          relevantCodePassages: ds.relevantCodePassages || []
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

      // Entscheiden, ob gleicher Driver (mit Feedback) oder nächster Driver
      const driverIndexToEvaluate = feedbackText.trim() ? currentDriverIndex : currentDriverIndex + 1;
      setCurrentStep(`Evaluiere Treiber ${driverIndexToEvaluate + 1} von ${totalDrivers}...`);

      // Bei Iterationen (driver_index > 0) keine Stakeholder übergeben,
      // damit im Backend nur judge_agent verwendet wird
      const driverSolutionsData = await evaluateDriverSolutions(
        workspaceId,
        currentDriverIndex === 0 ? stakeholders.filter(s => s.mode === "simulated").map(s => ({ id: s.id, mode: s.mode })) : undefined,
        driverIndexToEvaluate,
        feedbackText.trim() || undefined  // Feedback nur übergeben, wenn nicht leer
      );

      // Neue Lösungen hinzufügen (oder aktualisieren)
      const newSolutions = driverSolutionsData.driver_solutions.map(ds => ({
        driverName: ds.driverName,
        driverId: ds.driverId,
        solutionAdequacy: ds.solutionAdequacy,
        adequacyNotes: ds.adequacyNotes,
        steps: ds.steps,
        prosOpportunities: ds.prosOpportunities,
        consRisks: ds.consRisks,
        relevantCodePassages: ds.relevantCodePassages || []
      }));

      setDriverSolutions(prev => {
        const updated = [...prev];

        // Gehe jedes Element der neuen Lösungen einzeln durch
        newSolutions.forEach(newSol => {
          const existingIndex = updated.findIndex(s => s.driverId === newSol.driverId);

          if (existingIndex >= 0) {
            // Wenn der Treiber schon existiert -> aktualisieren (z.B. nach Feedback)
            updated[existingIndex] = newSol;
          } else {
            // Wenn der Treiber neu ist -> hinzufügen
            updated.push(newSol);
          }
        });

        return updated;
      });

      // Index aktualisieren: Wenn Feedback gegeben wurde, bleibt der Index gleich, sonst erhöhen
      const newIndex = feedbackText.trim() ? currentDriverIndex : driverIndexToEvaluate;
      setCurrentDriverIndex(newIndex);
      setTotalDrivers(driverSolutionsData.total_drivers);

      if (driverSolutionsData.completed) {
        setIsIterativeEvaluation(false);
        setProcessStatus("success");
        setCurrentStep("Alle Treiber erfolgreich evaluiert!");
      } else {
        setCurrentStep(`Treiber ${newIndex + 1} von ${driverSolutionsData.total_drivers} verarbeitet. Weitere Iterationen möglich.`);
      }

      // Feedback nach der Evaluation zurücksetzen
      setFeedbackText("");
    } catch (err: any) {
      console.error("Iterative evaluation failed:", err);
      setProcessStatus("error");
      setCurrentStep("Fehler bei der iterativen Evaluierung.");
    } finally {
      setIsEvaluating(false);
    }
  };

  // 6. UPDATE-FUNKTIONEN FÜR ARCHITEKTUR-ENTSCHEIDUNGEN
  const handleAddArchitectureDecision = () => {
    const newDecision: ArchitectureDecision = {
      decisionId: `DEC.${architectureDecisions.length + 1}`,
      title: "Neue Entscheidung",
      description: "",
      context: "",
      consequences: "",
      relevantCodePassages: [],
      relevantDocumentation: [],
      mermaidDiagram: ""
    };
    setArchitectureDecisions(prev => [...prev, newDecision]);
  };

  const handleDeleteArchitectureDecision = (decisionId: string) => {
    setArchitectureDecisions(prev => prev.filter(d => d.decisionId !== decisionId));
  };

  const handleUpdateArchitectureDecision = (decisionId: string, field: keyof ArchitectureDecision, value: string) => {
    setArchitectureDecisions(prev => prev.map(d => 
      d.decisionId === decisionId ? { ...d, [field]: value } : d
    ));
  };

  const handleUpdateCodePassage = (decisionId: string, codePassageIndex: number, value: string) => {
    setArchitectureDecisions(prev => prev.map(d => {
      if (d.decisionId !== decisionId) return d;
      const newPassages = [...d.relevantCodePassages];
      newPassages[codePassageIndex] = value;
      return { ...d, relevantCodePassages: newPassages };
    }));
  };

  const handleUpdateDocumentation = (decisionId: string, docIndex: number, value: string) => {
    setArchitectureDecisions(prev => prev.map(d => {
      if (d.decisionId !== decisionId) return d;
      const newDocs = [...d.relevantDocumentation];
      newDocs[docIndex] = value;
      return { ...d, relevantDocumentation: newDocs };
    }));
  };

  const handleAddCodePassage = (decisionId: string) => {
    setArchitectureDecisions(prev => prev.map(d => {
      if (d.decisionId !== decisionId) return d;
      return { ...d, relevantCodePassages: [...d.relevantCodePassages, "FILE: \n\nCONTENT: "] };
    }));
  };

  const handleAddDocumentation = (decisionId: string) => {
    setArchitectureDecisions(prev => prev.map(d => {
      if (d.decisionId !== decisionId) return d;
      return { ...d, relevantDocumentation: [...d.relevantDocumentation, "DOC: \n\nCONTENT: "] };
    }));
  };

  const handleDeleteCodePassage = (decisionId: string, codePassageIndex: number) => {
    setArchitectureDecisions(prev => prev.map(d => {
      if (d.decisionId !== decisionId) return d;
      const newPassages = d.relevantCodePassages.filter((_, idx) => idx !== codePassageIndex);
      return { ...d, relevantCodePassages: newPassages };
    }));
  };

  const handleDeleteDocumentation = (decisionId: string, docIndex: number) => {
    setArchitectureDecisions(prev => prev.map(d => {
      if (d.decisionId !== decisionId) return d;
      const newDocs = d.relevantDocumentation.filter((_, idx) => idx !== docIndex);
      return { ...d, relevantDocumentation: newDocs };
    }));
  };

  const documentReady = hasDocument || localHasDocument;
  console.log("Button State:", { isEvaluating, isUploading, isCrawling, documentReady, workspaceId, hasSimulatedStakeholders });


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
              {documentReady && hasHtmlFiles && (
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

            {/* Crawl-URL Anzeige */}
            {displayUrl ??
              <div>
                <div style={{
                  background: "#e3f2fd",
                  border: "1px solid #2196f3",
                  borderRadius: "4px",
                  padding: "8px 12px",
                  marginBottom: "12px",
                  fontSize: "12px",
                  color: "#0d47a1"
                }}>
                  <strong>Anzeige:</strong> {displayUrl}
                </div>
              </div>
            }

            {hasHtmlFiles && docViewMode === "html" ? (
              // HTML Viewer - nutzt Proxy wenn verfügbar
              proxyUrl ? (
                <iframe
                  src={proxyUrl}
                  title="Architecture Documentation (Website)"
                  style={{ width: "100%", height: "500px", border: "1px solid #ccc", borderRadius: "4px" }}
                />
              ) : displayUrl ? (
                <iframe
                  src={displayUrl}
                  title="Architecture Documentation (Website)"
                  style={{ width: "100%", height: "500px", border: "1px solid #ccc", borderRadius: "4px" }}
                />
              ) : (
                <iframe
                  src={`${getWorkspaceDocumentUrl(workspaceId, "html")}#toolbar=0`}
                  title="Architecture Documentation (HTML)"
                  style={{ width: "100%", height: "500px", border: "1px solid #ccc", borderRadius: "4px" }}
                />
              )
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

          {/* iSAQB Treiber Liste (nur Titel und ID) */}
          <div style={{ border: "1px solid #ddd", borderRadius: "8px", padding: "15px", background: "#fdfdfd" }}>
            {architectureDrivers.length > 0 ? (
              <div>
                <h3 style={{ borderBottom: "1px solid #ddd", paddingBottom: "8px", marginBottom: "15px" }}>
                  Generated iSAQB Architecture Drivers
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {architectureDrivers.map((driver) => {
                    const isSelected = selectedDriverId === driver.driverId;
                    const isExpanded = expandedDrivers.has(driver.driverId);
                    return (
                      <CollapsibleArchitectureDriver
                        key={driver.driverId}
                        driver={driver}
                        isSelected={isSelected}
                        isExpanded={isExpanded}
                        onSelect={(driverId: string) => {
                          // Wenn bereits ausgewählt, dann ausklappen/einklappen
                          // Wenn nicht ausgewählt, dann auswählen und expandieren
                          if (isSelected) {
                            toggleDriverExpansion(driverId);
                          } else {
                            setSelectedDriverId(driverId);
                            setExpandedDrivers(prev => new Set(prev).add(driverId));
                          }
                        }}
                        onToggleExpand={toggleDriverExpansion}
                        onDelete={(driverId: string) => {
                          const nextDrivers = architectureDrivers.filter(d => d.driverId !== driverId);
                          onPersistArchitectureDrivers?.(nextDrivers);
                          if (selectedDriverId === driverId) {
                            setSelectedDriverId(null);
                          }
                        }}
                        disabled={isEvaluating || isUploading || isCrawling}
                      />
                    );
                  })}
                </div>
              </div>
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
              disabled={isIdentifyingDecisions || isEvaluating || isUploading || isCrawling || !documentReady || !workspaceId}
              onClick={handleIdentifyArchitectureDecisions}
              style={{
                width: "100%",
                background: (!isIdentifyingDecisions && documentReady && workspaceId) ? "#3b82f6" : "#ccc",
                color: "#fff",
                border: "none",
                padding: "12px",
                borderRadius: "4px",
                fontSize: "14px",
                cursor: (!isIdentifyingDecisions && documentReady && workspaceId) ? "pointer" : "not-allowed",
                fontWeight: "bold",
                marginBottom: "12px"
              }}
            >
              {isIdentifyingDecisions ? "Architektur-Entscheidungen werden identifiziert..." : "Architektur-Entscheidungen identifizieren"}
            </button>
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

          {/* ARCHITEKTUR-ENTSCHEIDUNGEN */}
          {architectureDecisions.length > 0 && (
            <div style={{ marginTop: "20px" }}>
              <h3>2. Architektur-Entscheidungen (RAG-basiert)</h3>
              <CollapsibleArchitectureDecisions
                decisions={architectureDecisions}
                isExpanded={expandedArchitectureDecisions}
                onToggleExpand={() => setExpandedArchitectureDecisions(prev => !prev)}
                onAddDecision={handleAddArchitectureDecision}
                onDeleteDecision={handleDeleteArchitectureDecision}
                onUpdateDecision={handleUpdateArchitectureDecision}
                onUpdateCodePassage={handleUpdateCodePassage}
                onUpdateDocumentation={handleUpdateDocumentation}
                onAddCodePassage={handleAddCodePassage}
                onAddDocumentation={handleAddDocumentation}
                onDeleteCodePassage={handleDeleteCodePassage}
                onDeleteDocumentation={handleDeleteDocumentation}
                disabled={isIdentifyingDecisions || isEvaluating || isUploading || isCrawling}
              />
            </div>
          )}

          {/* DRIVER SOLUTIONS MIT AMPEL */}
          {driverSolutions.length > 0 && (
            <div style={{ marginTop: "20px" }}>
              <h3>3. Driver Solution Templates (nach Priorität sortiert)</h3>
              {driverSolutions.map((solution) => (
                <CollapsibleDriverSolution
                  key={solution.driverId}
                  solution={solution}
                  isExpanded={expandedDrivers.has(solution.driverId)}
                  onToggleExpand={toggleDriverExpansion}
                  onUpdate={(driverId, path, value) => updateDriverSolution(driverId, path, value)}
                  disabled={isEvaluating || isUploading || isCrawling}
                />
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
                    background: isEvaluating ? "#ccc" : feedbackText.trim() ? "#ff9800" : "#2196f3",
                    color: "#fff",
                    border: "none",
                    padding: "10px 16px",
                    borderRadius: "4px",
                    fontSize: "14px",
                    fontWeight: "bold",
                    cursor: isEvaluating ? "not-allowed" : "pointer"
                  }}
                >
                  {isEvaluating ? "Evaluiere..." : feedbackText.trim() ? "Driver erneut evaluieren" : "Nächsten Driver evaluieren"}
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
          <ChatInterface
            chatMessages={chatMessages}
            chatInput={chatInput}
            setChatInput={setChatInput}
            isChatLoading={isChatLoading}
            workspaceId={workspaceId}
            handleChatSubmit={handleChatSubmit}
          />
        </div>
      </div>
    </div>
  );
}