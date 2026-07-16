import { useState } from "react";

export type StakeholderMode = "ignored" | "present" | "simulated";

export interface Stakeholder {
  id: string;
  name: string;
  mode: StakeholderMode;
  notes?: string;
  concerns?: string;
}

interface StakeholderModeSelectorProps {
  stakeholder: Stakeholder;
  onModeChange: (mode: StakeholderMode) => void;
  onNotesChange?: (notes: string) => void;
  onConcernsChange?: (concerns: string) => void;
  onSimulate?: () => void;
  showSimulateButton?: boolean;
}

export default function StakeholderModeSelector({
  stakeholder,
  onModeChange,
  onNotesChange,
  onConcernsChange,
  onSimulate,
  showSimulateButton = false
}: StakeholderModeSelectorProps) {
  // Helper für die dynamische Farbgebung
  const getModeStyle = (mode: StakeholderMode) => {
    switch (mode) {
      case "simulated":
        return {
          background: "#e8f5e9",
          color: "#2e7d32",
          borderColor: "#81c784"
        };
      case "present":
        return {
          background: "#fff3e0",
          color: "#ef6c00",
          borderColor: "#ffb74d"
        };
      case "ignored":
      default:
        return {
          background: "#f5f5f5",
          color: "#757575",
          borderColor: "#e0e0e0"
        };
    }
  };

  return (
    <div className="stakeholder-mode-selector" style={{ border: "1px solid #ddd", borderRadius: "8px", padding: "16px", background: "#fcfcfc" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
        <h4 style={{ margin: 0 }}>{stakeholder.name}</h4>

        <select
          value={stakeholder.mode}
          onChange={(e) => onModeChange(e.target.value as StakeholderMode)}
          style={{ padding: "6px 12px", borderRadius: "4px", border: "1px solid #ccc" }}
        >
          <option value="ignored">Ignored</option>
          <option value="present">Present</option>
          <option value="simulated">Simulated</option>
        </select>
      </div>

      {stakeholder.mode === "present" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "12px", background: "#f1f3f5", borderRadius: "6px" }}>
          <div style={{ fontSize: "14px", fontWeight: "bold", color: "#495057" }}>Notizen / Bedenken manuell erfassen:</div>
          
          <textarea
            rows={4}
            placeholder="Detaillierte Notizen oder Bedenken hier eingeben..."
            value={stakeholder.notes || stakeholder.concerns || ""}
            onChange={(e) => {
              if (onNotesChange) onNotesChange(e.target.value);
              if (onConcernsChange) onConcernsChange(e.target.value);
            }}
            style={{ width: "100%", padding: "8px", borderRadius: "4px", border: "1px solid #ccc", boxSizing: "border-box", fontFamily: "sans-serif" }}
          />
        </div>
      )}
    </div>
  );
}