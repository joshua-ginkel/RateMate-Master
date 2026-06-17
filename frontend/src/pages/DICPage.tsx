import { useEffect, useState, useRef } from "react";

import RepositoryInput from "../components/RepositoryInput";
import FileUpload from "../components/FileUpload";
import StakeholderCard from "../components/StakeholderCard";
import ConcernList from "../components/ConcernList";

import {
  cloneRepository,
  simulateDIC,
  uploadFiles
} from "../services/api";

import { Stakeholder } from "../types/stakeholder";
import { stakeholderNames } from "../data/stakeholders";

export default function DICPage() {
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [progressMessages, setProgressMessages] = useState<string[]>([]);
  
  const [processStatus, setProcessStatus] = useState<"idle" | "running" | "success" | "error">("idle");
  const [currentStep, setCurrentStep] = useState<string>("");

  const [stakeholders, setStakeholders] = useState<Stakeholder[]>(
    stakeholderNames.map((name) => ({
      name,
      mode: "ignored",
      concerns: "",
      simulatedConcerns: []
    }))
  );

  const [isCloning, setIsCloning] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  const [cloneSeconds, setCloneSeconds] = useState(0);
  const [uploadSeconds, setUploadSeconds] = useState(0);
  const [simulationSeconds, setSimulationSeconds] = useState(0);

  const logEndRef = useRef<HTMLDivElement>(null);

  const API_URL = "http://localhost:8000";

  // Automatisches Scrollen zum neuesten Log-Eintrag
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [progressMessages]);

  // ----------------------------------
  // Progress Stream (SSE)
  // ----------------------------------
  useEffect(() => {
    if (!workspaceId) return;

    console.log(`Connecting to SSE Stream for workspace: ${workspaceId}`);
    const eventSource = new EventSource(`${API_URL}/api/progress/${workspaceId}`)

    eventSource.onmessage = (event) => {
      const message = event.data;
      
      // Verhindert doppelte identische Log-Einträge im UI
      setProgressMessages((previous) => {
        if (previous.includes(message)) return previous;
        return [...previous, message];
      });
      
      setCurrentStep(message);

      const msgLower = message.toLowerCase();
      if (msgLower.includes("bereit") || msgLower.includes("erfolgreich")) {
        setIsCloning(false);
        setProcessStatus("success");
        eventSource.close();
      }
      
      if (msgLower.includes("error") || msgLower.includes("fehlgeschlagen")) {
        setIsCloning(false);
        setProcessStatus("error");
        eventSource.close();      }
    };

    eventSource.onerror = (err) => {
      console.error("SSE Error:", err);
      setProcessStatus("error");
      setIsCloning(false);
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [workspaceId]);

  // ----------------------------------
  // Timers
  // ----------------------------------
  useEffect(() => {
    if (!isCloning) return;
    const timer = setInterval(() => {
      setCloneSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isCloning]);

  useEffect(() => {
    if (!isUploading) return;
    const timer = setInterval(() => {
      setUploadSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isUploading]);

  useEffect(() => {
    if (!isSimulating) return;
    const timer = setInterval(() => {
      setSimulationSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isSimulating]);

  // ----------------------------------
  // Handlers
  // ----------------------------------
  const handleCloneRepository = async () => {
    try {
      setProgressMessages([]);
      setCurrentStep("Git-Repository wird vom Server geklont...");
      setCloneSeconds(0);
      setIsCloning(true);
      setProcessStatus("running");

      const result = await cloneRepository(repositoryUrl);

      if (result && result.workspace_id) {
        // Sofortige visuelle Rückmeldung nach dem HTTP 200 OK des Clones
        setCurrentStep("Klonen abgeschlossen! Starte Code-Analyse und RAG-Indexierung...");
        setWorkspaceId(result.workspace_id);
      } else {
        throw new Error("No workspace_id returned from server");
      }

    } catch (err) {
      console.error(err);
      setProcessStatus("error");
      setCurrentStep("Fehler beim Starten des Klon-Prozesses.");
      setIsCloning(false);
    }
  };

  const handleRunSimulation = async () => {
    if (!workspaceId) {
      alert("Clone a repository first");
      return;
    }

    try {
      setSimulationSeconds(0);
      setIsSimulating(true);

      const payload = stakeholders.map((s) => ({
        role: s.name.toLowerCase().replace(/\s/g, "_"),
        mode: s.mode,
        manual_concerns: s.concerns ? [s.concerns] : []
      }));

      const result = await simulateDIC(workspaceId, payload);

      setStakeholders((prevStakeholders) => {
        const updated = [...prevStakeholders];
        result.results.forEach((r: any) => {
          const index = updated.findIndex(
            (s) => s.name.toLowerCase().replace(/\s/g, "_") === r.stakeholder
          );
          if (index !== -1) {
            updated[index] = {
              ...updated[index],
              simulatedConcerns: Array.isArray(r.concerns) ? r.concerns : []
            };
          }
        });
        return updated;
      });

    } catch (err) {
      console.error(err);
      alert("Simulation failed");
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <>
      <h3>Repository</h3>
      <RepositoryInput value={repositoryUrl} onChange={setRepositoryUrl} />

      <button disabled={isCloning} onClick={handleCloneRepository}>
        {isCloning ? `Verarbeite... (${cloneSeconds}s)` : "Repository laden & vorbereiten"}
      </button>

      {/* STATUS-BANNER */}
      {processStatus !== "idle" && (
        <div
          style={{
            marginTop: "15px",
            padding: "16px",
            borderRadius: "8px",
            fontWeight: "bold",
            display: "flex",
            flexDirection: "column",
            gap: "5px",
            transition: "all 0.3s ease",
            background: 
              processStatus === "running" ? "#e3f2fd" : 
              processStatus === "success" ? "#e8f5e9" : "#ffebee",
            color: 
              processStatus === "running" ? "#0d47a1" : 
              processStatus === "success" ? "#1b5e20" : "#b71c1c",
            border: `2px solid ${
              processStatus === "running" ? "#2196f3" : 
              processStatus === "success" ? "#4caf50" : "#f44336"
            }`
          }}
        >
          <div style={{ fontSize: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
            {processStatus === "running" && <div className="spinner-small" style={{ border: "2px solid #0d47a1", borderTop: "2px solid transparent", borderRadius: "50%", width: "16px", height: "16px", animation: "spin 1s linear infinite" }} />}
            {processStatus === "running" && `ANALYSIS IN PROGRESS (${cloneSeconds}s)...`}
            {processStatus === "success" && `READY: Repository erfolgreich vorbereitet in ${cloneSeconds}s!`}
            {processStatus === "error" && "ERROR: Die Bearbeitung wurde abgebrochen!"}
          </div>
          <div style={{ fontWeight: "normal", fontSize: "14px", marginTop: "4px", fontStyle: "italic" }}>
            {currentStep}
          </div>
        </div>
      )}

      {/* CHRONOLOGISCHES LOG-FENSTER (ALTE AUSGABEN AUSGEGRAUT) */}
      {progressMessages.length > 0 && (
        <div
          style={{
            marginTop: "20px",
            padding: "16px",
            border: "1px solid #ddd",
            borderRadius: "8px",
            background: "#1e1e1e",
            color: "#fff",
            maxHeight: "220px",
            overflowY: "auto"
          }}
        >
          <h4 style={{ marginTop: 0, borderBottom: "1px solid #444", paddingBottom: "5px", color: "#aaa" }}>Vorbereitungs-Schritte</h4>
          {progressMessages.map((message, index) => {
            const isLatest = index === progressMessages.length - 1;
            const isError = message.toLowerCase().includes("error");
            
            return (
              <div 
                key={index} 
                style={{ 
                  fontFamily: "monospace", 
                  fontSize: "14px", 
                  padding: "4px 0",
                  // Aktueller Schritt leuchtet hell, alte Schritte verblassen auf ein unaufdringliches Grau
                  color: isLatest ? (isError ? "#ff6b6b" : "#69db7c") : "#777777",
                  fontWeight: isLatest ? "bold" : "normal",
                  transition: "color 0.3s ease",
                  display: "flex",
                  gap: "8px"
                }}
              >
                <span>{isLatest ? "➔" : "✓"}</span>
                <span>{message}</span>
              </div>
            );
          })}
          <div ref={logEndRef} />
        </div>
      )}

      <h3>File Upload</h3>
      <FileUpload files={files} onChange={setFiles} />

      <h3>Stakeholders</h3>
      {stakeholders.map((stakeholder, index) => (
        <div key={stakeholder.name} style={{ marginBottom: "15px" }}>
          <StakeholderCard
            stakeholder={stakeholder}
            onModeChange={(mode) => {
              setStakeholders((prev) => {
                const copy = [...prev];
                copy[index] = { ...copy[index], mode };
                return copy;
              });
            }}
            onConcernChange={(concern) => {
              setStakeholders((prev) => {
                const copy = [...prev];
                copy[index] = { ...copy[index], concerns: concern };
                return copy;
              });
            }}
            onSimulate={() => {}}
          />
          <ConcernList concerns={stakeholder.simulatedConcerns} />
        </div>
      ))}

      <button disabled={isSimulating} onClick={handleRunSimulation}>
        {isSimulating ? `Running (${simulationSeconds}s)...` : "Run DIC Simulation"}
      </button>

      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </>
  );
}