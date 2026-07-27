import { useEffect, useState, useRef } from "react";

import RepositoryInput from "../components/RepositoryInput";
import FileUpload from "../components/FileUpload";
import StakeholderCard from "../components/StakeholderCard";
import ConcernList from "../components/ConcernList";
import ArchitectureDriversTable, { ArchitectureDriver } from "../components/ArchitectureDriversTable";
import CollapsibleArchitectureDriver from "../components/CollapsibleArchitectureDriver";

import {
  cloneRepository,
  simulateDIC,
  generateDrivers,
} from "../services/api";

import { Stakeholder } from "../types/stakeholder";
import { stakeholderNames } from "../data/stakeholders";

interface DICPageProps {
  workspaceId: string;
  setWorkspaceId: (id: string) => void;
  docFiles: File[];
  setDocFiles: (files: File[]) => void;
  dicFiles: File[];
  setDicFiles: (files: File[]) => void;
  architectureDrivers: ArchitectureDriver[];
  setArchitectureDrivers: (drivers: ArchitectureDriver[]) => void;
  onPersistArchitectureDrivers?: (drivers: ArchitectureDriver[]) => Promise<void> | void;
  showWorkflowControls?: boolean;
  showWorkflowLogs?: boolean;
}

export default function DICPage({ 
  workspaceId, 
  setWorkspaceId, 
  docFiles,
  setDocFiles,
  dicFiles,
  setDicFiles,
  architectureDrivers, 
  setArchitectureDrivers,
  onPersistArchitectureDrivers,
  showWorkflowControls = true,
  showWorkflowLogs = true
}: DICPageProps) {
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [progressMessages, setProgressMessages] = useState<string[]>([]);
  
  const [processStatus, setProcessStatus] = useState<"idle" | "running" | "success" | "error">("idle");
  const [currentStep, setCurrentStep] = useState<string>("");

  const [isGeneratingDrivers, setIsGeneratingDrivers] = useState(false);

  // Expand/Collapse State for Architecture Drivers (DIC Page)
  const [expandedDriverIds, setExpandedDriverIds] = useState<Set<string>>(new Set());

  const toggleDriverExpansion = (driverId: string) => {
    setExpandedDriverIds(prev => {
      const next = new Set(prev);
      if (next.has(driverId)) {
        next.delete(driverId);
      } else {
        next.add(driverId);
      }
      return next;
    });
  };

  const [stakeholders, setStakeholders] = useState<Stakeholder[]>(
    stakeholderNames.map((name) => ({
      name,
      mode: "ignored",
      concerns: "",
      simulatedConcerns: []
    }))
  );

  const [isCloning, setIsCloning] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  const [cloneSeconds, setCloneSeconds] = useState(0);
  const [simulationSeconds, setSimulationSeconds] = useState(0);

  const logContainerRef = useRef<HTMLDivElement>(null);

  const API_URL = "http://localhost:8000";

  // SSE Stream für den Klon- und Indexierungsprozess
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

  // Timer für den Git-Clone-Prozess
  useEffect(() => {
    if (!isCloning) return;
    const timer = setInterval(() => setCloneSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isCloning]);

  // Timer für die Stakeholder-Simulation
  useEffect(() => {
    if (!isSimulating) return;
    const timer = setInterval(() => setSimulationSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isSimulating]);

  // Automatisches Scrollen des Terminal-Logs nach unten
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTo({
        top: logContainerRef.current.scrollHeight,
        behavior: "smooth"
      });
    }
  }, [progressMessages]);

  // Handler: Repository klonen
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
        setIsCloning(false);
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

  // Handler: DIC Stakeholder Simulation starten
  const handleRunSimulation = async () => {
    if (!workspaceId) {
      alert("Bitte lade zuerst ein Repository.");
      return;
    }

    try {
      setSimulationSeconds(0);
      setIsSimulating(true);

      const stakeholdersToSimulate = stakeholders.filter(s => 
        s.mode === "simulated" || (s.concerns && s.concerns.trim() !== "")
      );
      
      const payload = stakeholdersToSimulate.map((s) => ({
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
      alert("Simulation fehlgeschlagen.");
    } finally {
      setIsSimulating(false);
    }
  };

  // Handler: Architekturtreiber generieren
  const handleGenerateArchitectureDrivers = async () => {
    if (!workspaceId) {
      alert("Workspace-ID fehlt. Bitte lade zuerst ein Repository.");
      return;
    }

    const manualConcerns = stakeholders
      .filter((s) => s.concerns.trim() !== "")
      .map((s) => ({
        stakeholder: s.name.toLowerCase().replace(/\s/g, "_"),
        statement: s.concerns
      }));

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

    if (manualConcerns.length === 0 && simulatedConcerns.length === 0) {
      alert("Bitte trage zuerst manuelle Bedenken ein ODER starte die Stakeholder-Simulation.");
      return;
    }

    try {
      setIsGeneratingDrivers(true);
      setProcessStatus("running");
      setCurrentStep("Generiere iSAQB-Architekturtreiber aus allen Bedenken...");
      
      const drivers = await generateDrivers(workspaceId, manualConcerns, simulatedConcerns);
      setArchitectureDrivers(drivers);
      setProcessStatus("success");
      setCurrentStep("Architekturtreiber erfolgreich generiert und orthogonalisiert!");
    } catch (err) {
      console.error(err);
      setProcessStatus("error");
      setCurrentStep("Fehler bei der Treiber-Generierung.");
      alert("Transformation in Architekturtreiber fehlgeschlagen.");
    } finally {
      setIsGeneratingDrivers(false);
    }
  };

  // Handler: Export der Architekturtreiber als JSON-Datei
  const handleExportJSON = () => {
    if (architectureDrivers.length === 0) {
      alert("Es gibt noch keine generierten Architekturtreiber zum Exportieren.");
      return;
    }

    const jsonString = JSON.stringify(architectureDrivers, null, 2);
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
      {showWorkflowControls && (
        <>
          <h3>Repository</h3>
          <RepositoryInput value={repositoryUrl} onChange={setRepositoryUrl} />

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
        </>
      )}

      {/* CHRONOLOGISCHES LOG-FENSTER */}
      {showWorkflowLogs && progressMessages.length > 0 && (
        <div 
          ref={logContainerRef} 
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
        </div>
      )}

      {showWorkflowControls && (
        <>
          <h3>File Upload</h3>
          <FileUpload files={dicFiles} onChange={setDicFiles} />
        </>
      )}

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
            onSimulate={() => { }} 
            // 1. FIXED: Reicht Änderungen aus der StakeholderCard sauber in den State weiter
            onSimulatedConcernsChange={(updatedConcerns) => {
              setStakeholders((prev) => {
                const copy = [...prev];
                copy[index] = { ...copy[index], simulatedConcerns: updatedConcerns };
                return copy;
              });
            }}
          />
          {/* 2. FIXED: onConcernsChange registriert, damit Doppelklick-Events hier verarbeitet werden */}
          <ConcernList 
            concerns={stakeholder.simulatedConcerns} 
            onConcernsChange={(updatedConcerns) => {
              setStakeholders((prev) => {
                const copy = [...prev];
                copy[index] = { ...copy[index], simulatedConcerns: updatedConcerns };
                return copy;
              });
            }}
          />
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
          disabled={architectureDrivers.length === 0}
          style={{ 
            background: architectureDrivers.length > 0 ? "#4caf50" : "#ccc", 
            color: "#fff", 
            border: "none", 
            cursor: architectureDrivers.length > 0 ? "pointer" : "not-allowed",
            padding: "8px 16px",
            borderRadius: "4px"
          }}
        >
          Als JSON exportieren
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {architectureDrivers.map((driver) => (
          <CollapsibleArchitectureDriver
            key={driver.driverId}
            driver={driver}
            isSelected={false}
            isExpanded={expandedDriverIds.has(driver.driverId)}
            onSelect={() => {}}
            onToggleExpand={() => toggleDriverExpansion(driver.driverId)}
            onDelete={(driverId) => {
              const nextDrivers = architectureDrivers.filter(d => d.driverId !== driverId);
              onPersistArchitectureDrivers?.(nextDrivers);
            }}
            disabled={isGeneratingDrivers}
          />
        ))}
      </div>

      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </>
  );
}