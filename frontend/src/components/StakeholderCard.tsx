import { useState } from "react";
import { Stakeholder } from "../types/stakeholder";

interface StakeholderCardProps {
  stakeholder: Stakeholder;
  onModeChange: (mode: Stakeholder["mode"]) => void;
  onConcernChange: (concern: string) => void;
  onSimulatedConcernsChange: (concerns: Stakeholder["simulatedConcerns"]) => void;
  onSimulate: () => void;
}

export default function StakeholderCard({
  stakeholder,
  onModeChange,
  onSimulatedConcernsChange
}: StakeholderCardProps) {
  // Lokaler State für das Eingabeformular des "Present"-Modus
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPriority, setNewPriority] = useState<"low" | "medium" | "high">("low");

  // Helper für die dynamische Farbgebung basierend auf der Priorität
  const getPriorityStyle = (priority: "low" | "medium" | "high") => {
    switch (priority) {
      case "high":
        return {
          background: "#ffebee",
          color: "#c62828",
          borderColor: "#ef5350"
        };
      case "medium":
        return {
          background: "#fff3e0",
          color: "#ef6c00",
          borderColor: "#ffb74d"
        };
      case "low":
      default:
        return {
          background: "#e8f5e9",
          color: "#2e7d32",
          borderColor: "#81c784"
        };
    }
  };

  const handleAddConcern = () => {
    if (!newTitle.trim() || !newDescription.trim()) {
      alert("Bitte fülle Titel und Beschreibung aus.");
      return;
    }

    const newConcern = {
      title: newTitle,
      description: newDescription,
      priority: newPriority
    };

    const updatedConcerns = [...(stakeholder.simulatedConcerns || []), newConcern];
    onSimulatedConcernsChange(updatedConcerns);

    // Formular zurücksetzen
    setNewTitle("");
    setNewDescription("");
    setNewPriority("low");
  };

  const handleRemoveConcern = (indexToRemove: number) => {
    const updatedConcerns = stakeholder.simulatedConcerns.filter((_, idx) => idx !== indexToRemove);
    onSimulatedConcernsChange(updatedConcerns);
  };

  return (
    <div className="stakeholder-card" style={{ border: "1px solid #ddd", borderRadius: "8px", padding: "16px", background: "#fcfcfc" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
        <h4 style={{ margin: 0 }}>{stakeholder.name}</h4>

        <select
          value={stakeholder.mode}
          onChange={(e) => onModeChange(e.target.value as Stakeholder["mode"])}
          style={{ padding: "6px 12px", borderRadius: "4px", border: "1px solid #ccc" }}
        >
          <option value="present">Present</option>
          <option value="simulated">Simulated</option>
          <option value="ignored">Ignored</option>
        </select>
      </div>

      {stakeholder.mode === "present" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "12px", background: "#f1f3f5", borderRadius: "6px" }}>
          <div style={{ fontSize: "14px", fontWeight: "bold", color: "#495057" }}>Bedenken (Template) manuell erfassen:</div>
          
          <div style={{ display: "flex", gap: "10px" }}>
            <input
              type="text"
              placeholder="Titel des Bedenkens"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              style={{ flex: 2, padding: "8px", borderRadius: "4px", border: "1px solid #ccc" }}
            />
            
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as "low" | "medium" | "high")}
              style={{ 
                flex: 1, 
                padding: "8px", 
                borderRadius: "4px", 
                fontWeight: "bold",
                border: "1px solid",
                ...getPriorityStyle(newPriority)
              }}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>

          <textarea
            rows={3}
            placeholder="Detaillierte Beschreibung der Architektur-Bedenken..."
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            style={{ width: "100%", padding: "8px", borderRadius: "4px", border: "1px solid #ccc", boxSizing: "border-box", fontFamily: "sans-serif" }}
          />

          <button 
            onClick={handleAddConcern}
            style={{ padding: "8px 12px", background: "#212529", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }}
          >
            + Bedenken hinzufügen
          </button>

          {stakeholder.simulatedConcerns && stakeholder.simulatedConcerns.length > 0 && (
            <div style={{ marginTop: "8px" }}>
              <div style={{ fontSize: "13px", fontWeight: "bold", marginBottom: "6px", color: "#6c757d" }}>Hinzugefügte Bedenken:</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {stakeholder.simulatedConcerns.map((concern, idx) => (
                  <div 
                    key={idx} 
                    style={{ 
                      padding: "10px 12px", 
                      borderRadius: "6px", 
                      border: "1px solid", 
                      display: "flex", 
                      justifyContent: "space-between", 
                      alignItems: "flex-start",
                      ...getPriorityStyle(concern.priority as any)
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: "bold", fontSize: "14px" }}>{concern.title}</div>
                      <div style={{ fontSize: "13px", marginTop: "4px", opacity: 0.9 }}>{concern.description}</div>
                    </div>
                    <button 
                      onClick={() => handleRemoveConcern(idx)}
                      style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer", fontWeight: "bold", marginLeft: "10px", fontSize: "14px" }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}