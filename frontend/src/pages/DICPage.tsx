import { useEffect, useState, useRef } from "react";

import RepositoryInput from "../components/RepositoryInput";
import FileUpload from "../components/FileUpload";
import StakeholderCard from "../components/StakeholderCard";
import ConcernList from "../components/ConcernList";
import ArchitectureDriversTable, { ArchitectureDriver } from "../components/ArchitectureDriversTable"; 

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

  const [generatedDrivers, setGeneratedDrivers] = useState<ArchitectureDriver[]>([]);
  const [isGeneratingDrivers, setIsGeneratingDrivers] = useState(false);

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

  const logContainerRef = useRef<HTMLDivElement>(null);

  const API_URL = "http://localhost:8000";

  useEffect(() => {
    if (!workspaceId) return;

    console.log(`Connecting to SSE Stream for workspace: ${workspaceId}`);
    const eventSource = new EventSource(`${API_URL}/api/progress/${workspaceId}`);

    eventSource.onmessage = (event) => {
      const message = event.data;
      
      setProgressMessages((previous) => {
        if (previous.includes(message)) return previous;
        return [...previous, message];
      });
      
      setCurrentStep(message);

      const msgLower = message.toLowerCase();
      if (msgLower.includes("error") || msgLower.includes("fehlgeschlagen")) {
        setIsCloning(false);
        setProcessStatus("error");
        eventSource.close();
      }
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

  useEffect(() => {
    if (!isCloning) return;
    const timer = setInterval(() => setCloneSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isCloning]);

  useEffect(() => {
    if (!isSimulating) return;
    const timer = setInterval(() => setSimulationSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isSimulating]);

  useEffect(() => {
    if (logContainerRef.current) {
      // Scrollt den Container sanft nach ganz unten
      logContainerRef.current.scrollTo({
        top: logContainerRef.current.scrollHeight,
        behavior: "smooth"
      });
    }
  }, [progressMessages]);

  const handleCloneRepository = async () => {
    try {
      setProgressMessages([]);
      setCurrentStep("Git-Repository wird vom Server geklont...");
      setCloneSeconds(0);
      setIsCloning(true);
      setProcessStatus("running");

      const result = await cloneRepository(repositoryUrl);

      if (result && result.workspace_id) {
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

  const handleGenerateArchitectureDrivers = async () => {
    if (!workspaceId) {
      alert("Workspace ID missing. Please clone a repository first.");
      return;
    }

    // 1. Extrahiere manuell eingetragene Concerns
    const manualConcerns = stakeholders
      .filter((s) => s.concerns.trim() !== "")
      .map((s) => ({
        stakeholder: s.name.toLowerCase().replace(/\s/g, "_"),
        statement: s.concerns
      }));

    // 2. KORREKTUR: Simulierter Concerns gruppiert mappen statt flachzuklopfen!
    const simulatedConcerns = stakeholders
      .filter((s) => s.simulatedConcerns && s.simulatedConcerns.length > 0)
      .map((s) => ({
        stakeholder: s.name.toLowerCase().replace(/\s/g, "_"),
        concerns: s.simulatedConcerns.map((concern: any) => ({
          title: concern.title || "untitled",
          description: concern.description || "",
          priority: concern.priority || "low"
        }))
      }));

    // 3. Validierung prüfen
    if (manualConcerns.length === 0 && simulatedConcerns.length === 0) {
      alert("Bitte trage zuerst manuelle Bedenken ein ODER starte die Stakeholder-Simulation.");
      return;
    }

    try {
      setIsGeneratingDrivers(true);
      setProcessStatus("running");
      setCurrentStep("Generiere iSAQB-Architekturtreiber aus allen Bedenken...");
      
      const response = await fetch(`${API_URL}/api/dic/generate-drivers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          manual_concerns: manualConcerns,
          simulated_concerns: simulatedConcerns // Struktur matched jetzt perfekt das Backend-Pydantic-Modell
        })
      });

      if (!response.ok) throw new Error("Failed to generate architecture drivers");
      
      const data = await response.json();
      setGeneratedDrivers(data.drivers || []);
      setProcessStatus("success");
      setCurrentStep("Architekturtreiber erfolgreich generiert und orthogonalisiert!");
    } catch (err) {
      console.error(err);
      setProcessStatus("error");
      setCurrentStep("Fehler bei der Treiber-Generierung.");
      alert("Transformation into architecture drivers failed.");
    } finally {
      setIsGeneratingDrivers(false);
    }
  };

  const handleExportJSON = () => {
    if (generatedDrivers.length === 0) {
      alert("Es gibt noch keine generierten Architekturtreiber zum Exportieren.");
      return;
    }

    const jsonString = JSON.stringify(generatedDrivers, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "architecture_drivers.json";
    document.body.appendChild(link);
    link.click();
    
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
        <div style={{
          marginTop: "15px", padding: "16px", borderRadius: "8px", fontWeight: "bold",
          display: "flex", flexDirection: "column", gap: "5px", background: 
            processStatus === "running" ? "#e3f2fd" : processStatus === "success" ? "#e8f5e9" : "#ffebee",
          color: processStatus === "running" ? "#0d47a1" : processStatus === "success" ? "#1b5e20" : "#b71c1c",
          border: `2px solid ${processStatus === "running" ? "#2196f3" : processStatus === "success" ? "#4caf50" : "#f44336"}`
        }}>
          <div style={{ fontWeight: "normal", fontSize: "14px", marginTop: "4px", fontStyle: "italic" }}>
            {currentStep}
          </div>
        </div>
      )}

      {/* CHRONOLOGISCHES LOG-FENSTER */}
      {progressMessages.length > 0 && (
        <div 
          ref={logContainerRef} // <--- HIER kommt das ref jetzt hin
          style={{ marginTop: "20px", padding: "16px", border: "1px solid #ddd", borderRadius: "8px", background: "#1e1e1e", color: "#fff", maxHeight: "220px", overflowY: "auto" }}
        >
          <h4 style={{ marginTop: 0, borderBottom: "1px solid #444", paddingBottom: "5px", color: "#aaa" }}>Vorbereitungs-Schritte</h4>
          {progressMessages.map((message, index) => {
            const isLatest = index === progressMessages.length - 1;
            const isError = message.toLowerCase().includes("error");
            return (
              <div key={index} style={{ fontFamily: "monospace", fontSize: "14px", padding: "4px 0", color: isLatest ? (isError ? "#ff6b6b" : "#69db7c") : "#777777", fontWeight: isLatest ? "bold" : "normal", display: "flex", gap: "8px" }}>
                <span>{isLatest ? "➔" : "✓"}</span>
                <span>{message}</span>
              </div>
            );
          })}
          {/* Das alte <div ref={logEndRef} /> hier unten kannst du komplett löschen! */}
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

      {/* AKTIONSTASTEN */}
      <div style={{ display: "flex", gap: "15px", marginTop: "20px" }}>
        <button disabled={isSimulating} onClick={handleRunSimulation}>
          {isSimulating ? `Running (${simulationSeconds}s)...` : "Run DIC Simulation"}
        </button>

        <button 
          disabled={isGeneratingDrivers || !workspaceId} 
          onClick={handleGenerateArchitectureDrivers}
          style={{ background: "#1976d2", color: "#fff", border: "none", cursor: "pointer" }}
        >
          {isGeneratingDrivers ? "Transforming & Judging..." : "Generate Architecture Drivers"}
        </button>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "30px", marginBottom: "10px" }}>
        <h3 style={{ margin: 0 }}>Generierte Architekturtreiber</h3>
        
        <button 
          onClick={handleExportJSON}
          disabled={generatedDrivers.length === 0}
          style={{ 
            background: generatedDrivers.length > 0 ? "#4caf50" : "#ccc", 
            color: "#fff", 
            border: "none", 
            cursor: generatedDrivers.length > 0 ? "pointer" : "not-allowed",
            padding: "8px 16px",
            borderRadius: "4px"
          }}
        >
          Als JSON exportieren
        </button>
      </div>

      <ArchitectureDriversTable drivers={generatedDrivers} />

      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </>
  );
}