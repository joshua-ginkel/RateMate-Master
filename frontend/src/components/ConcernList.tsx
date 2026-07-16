import React, { useState } from "react";
import ConcernCard, { Concern } from "./ConcernCard";

interface Props {
  concerns: Concern[];
  onConcernsChange?: (concerns: Concern[]) => Promise<void> | void;
}

export default function ConcernList({ concerns, onConcernsChange }: Props) {
  const [isSaving, setIsSaving] = useState(false);

  if (!concerns || concerns.length === 0) return null;

  const handleSaveField = async (index: number, field: keyof Concern, value: string) => {
    if (!onConcernsChange) return;

    const nextConcerns = [...concerns];
    nextConcerns[index] = {
      ...nextConcerns[index],
      [field]: value,
    };

    try {
      setIsSaving(true);
      await onConcernsChange(nextConcerns);
    } catch (error) {
      console.error(error);
      alert("Speichern fehlgeschlagen.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "15px" }}>
      {onConcernsChange && (
        <span style={{ fontSize: "13px", color: "#6b7280", fontStyle: "italic", marginBottom: "4px" }}>
          💡 Doppelklick auf ein Feld in den Karten zum Bearbeiten
        </span>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
          gap: "16px",
          opacity: isSaving ? 0.7 : 1,
          pointerEvents: isSaving ? "none" : "auto"
        }}
      >
        {concerns.map((concern, index) => (
          <ConcernCard
            key={index}
            concern={concern}
            index={index}
            onSaveField={handleSaveField}
            isEditable={!!onConcernsChange}
          />
        ))}
      </div>
    </div>
  );
}