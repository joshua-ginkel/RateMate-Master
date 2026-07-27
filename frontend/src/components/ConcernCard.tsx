import React, { useState } from "react";
import EditableField from "./EditableField";

export interface Concern {
  title: string;
  description: string;
  priority: string;
}

type ConcernCardProps = {
  concern: Concern;
  index: number;
  onSaveField: (index: number, field: keyof Concern, value: string) => Promise<void> | void;
  isEditable: boolean;
};

export default function ConcernCard({ concern, index, onSaveField, isEditable }: ConcernCardProps) {
  const getPriorityColor = (priority: string) => {
    switch (priority?.toLowerCase()) {
      case "high":
        return { background: "#ffebee", border: "#ef5350", badge: "#d32f2f" };
      case "medium":
        return { background: "#fff8e1", border: "#ffb300", badge: "#f57c00" };
      default:
        return { background: "#e8f5e9", border: "#66bb6a", badge: "#2e7d32" };
    }
  };

  const colors = getPriorityColor(concern.priority);

  const handleSaveField = async (field: keyof Concern, value: string) => {
    if (!isEditable) return;
    if (concern[field] === value) return;
    await onSaveField(index, field, value);
  };

  return (
    <div
      style={{
        background: colors.background,
        border: `2px solid ${colors.border}`,
        borderRadius: "12px",
        padding: "16px",
        boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      {/* Header: Title & Priority */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
        
        {/* TITLE */}
        <div style={{ fontWeight: 700, fontSize: "16px", color: "#222", flex: 1 }}>
          <EditableField
            value={concern.title}
            onSave={(value) => handleSaveField("title", value)}
            disabled={!isEditable}
          />
        </div>

        {/* PRIORITY */}
        <div>
          <EditableField
            value={concern.priority}
            onSave={(value) => handleSaveField("priority", value)}
            type="select"
            disabled={!isEditable}
            options={[
              { label: "LOW", value: "low" },
              { label: "MEDIUM", value: "medium" },
              { label: "HIGH", value: "high" }
            ]}
          />
        </div>
      </div>

      {/* Description */}
      <div style={{ color: "#444", lineHeight: 1.5, fontSize: "14px", whiteSpace: "pre-wrap" }}>
        <EditableField
          value={concern.description}
          onSave={(value) => handleSaveField("description", value)}
          type="textarea"
          minHeight="60px"
          disabled={!isEditable}
        />
      </div>
    </div>
  );
}

// Styles
const inlineInputStyle: React.CSSProperties = { width: "100%", padding: "4px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "16px", fontWeight: 700, background: "#fff" };
const inlineSelectStyle: React.CSSProperties = { padding: "3px 8px", border: "1px solid #cbd5e1", borderRadius: "999px", fontSize: "12px", fontWeight: "bold", background: "#fff", cursor: "pointer" };
const inlineTextareaStyle: React.CSSProperties = { width: "100%", minHeight: "80px", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "14px", resize: "vertical", background: "#fff" };