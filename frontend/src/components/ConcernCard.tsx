import React, { useState } from "react";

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
  const [editingField, setEditingField] = useState<keyof Concern | null>(null);
  const [editValue, setEditValue] = useState<string>("");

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

  const startEditing = (field: keyof Concern, currentValue: string) => {
    if (!isEditable) return;
    setEditingField(field);
    setEditValue(currentValue || "");
  };

  const handleBlurOrSave = async (field: keyof Concern, value: string) => {
    setEditingField(null);
    if (concern[field] === value) return;
    await onSaveField(index, field, value);
  };

  const renderClickableWrapper = (field: keyof Concern, currentValue: string, children: React.ReactNode, minHeight = "auto") => {
    if (!isEditable) return children;
    return (
      <div
        onDoubleClick={() => startEditing(field, currentValue)}
        title="Doppelklick zum Bearbeiten"
        style={{
          cursor: "pointer",
          borderRadius: "4px",
          padding: "2px 4px",
          margin: "-2px -4px",
          transition: "background-color 0.15s",
          minHeight,
          width: "100%"
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "rgba(0, 0, 0, 0.04)")}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
      >
        {children}
      </div>
    );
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
          {editingField === "title" ? (
            <input
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={() => handleBlurOrSave("title", editValue)}
              onKeyDown={(e) => e.key === "Enter" && handleBlurOrSave("title", editValue)}
              autoFocus
              style={inlineInputStyle}
            />
          ) : (
            renderClickableWrapper("title", concern.title, <span>{concern.title}</span>)
          )}
        </div>

        {/* PRIORITY */}
        <div>
          {editingField === "priority" ? (
            <select
              value={editValue.toLowerCase()}
              onChange={(e) => {
                setEditValue(e.target.value);
                handleBlurOrSave("priority", e.target.value);
              }}
              onBlur={() => setEditingField(null)}
              autoFocus
              style={inlineSelectStyle}
            >
              <option value="low">LOW</option>
              <option value="medium">MEDIUM</option>
              <option value="high">HIGH</option>
            </select>
          ) : (
            renderClickableWrapper(
              "priority",
              concern.priority,
              <div style={{ background: colors.badge, color: "white", padding: "4px 10px", borderRadius: "999px", fontSize: "12px", fontWeight: "bold", whiteSpace: "nowrap" }}>
                {concern.priority.toUpperCase()}
              </div>
            )
          )}
        </div>
      </div>

      {/* Description */}
      <div style={{ color: "#444", lineHeight: 1.5, fontSize: "14px", whiteSpace: "pre-wrap" }}>
        {editingField === "description" ? (
          <textarea
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={() => handleBlurOrSave("description", editValue)}
            autoFocus
            style={inlineTextareaStyle}
          />
        ) : (
          renderClickableWrapper(
            "description",
            concern.description,
            <div>{concern.description || <span style={{ color: "#9ca3af", fontStyle: "italic" }}>Keine Beschreibung.</span>}</div>,
            "34px"
          )
        )}
      </div>
    </div>
  );
}

// Styles
const inlineInputStyle: React.CSSProperties = { width: "100%", padding: "4px 6px", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "16px", fontWeight: 700, background: "#fff" };
const inlineSelectStyle: React.CSSProperties = { padding: "3px 8px", border: "1px solid #cbd5e1", borderRadius: "999px", fontSize: "12px", fontWeight: "bold", background: "#fff", cursor: "pointer" };
const inlineTextareaStyle: React.CSSProperties = { width: "100%", minHeight: "80px", padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "14px", resize: "vertical", background: "#fff" };