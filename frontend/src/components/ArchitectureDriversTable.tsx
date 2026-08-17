import { useState } from "react";

export interface ArchitectureDriver {
  driverName: string;
  driverId: string;
  status: string;
  supporter: string;
  sponsor: string;
  author: string;
  inspector: string;
  priority: string;
  environment: string;
  environmentQuantification: string;
  stimulus: string;
  stimulusQuantification: string;
  response: string;
  responseQuantification: string;
  qualityGoal?: string;
  scenario?: string;
}

interface Props {
  drivers: ArchitectureDriver[];
  onDriversChange?: (drivers: ArchitectureDriver[]) => Promise<void> | void;
}

export default function ArchitectureDriversTable({ drivers, onDriversChange }: Props) {
  // Speichert, welche Zelle gerade editiert wird { driverId, fieldKey }
  const [editingCell, setEditingCell] = useState<{ driverId: string; field: keyof ArchitectureDriver } | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  if (!drivers || drivers.length === 0) return null;

  const startEditingCell = (driver: ArchitectureDriver, field: keyof ArchitectureDriver, currentValue: string) => {
    if (isSaving) return;
    setEditingCell({ driverId: driver.driverId, field });
    setEditValue(currentValue || "");
  };

  const cancelEditingCell = () => {
    setEditingCell(null);
    setEditValue("");
  };

  const handleSaveField = async (index: number, field: keyof ArchitectureDriver, value: string) => {
    if (!editingCell || !onDriversChange) return;
    
    // UI sofort schließen, um doppelte Trigger (z. B. Enter + Blur) zu verhindern
    setEditingCell(null);

    // Wenn sich nichts geändert hat, abbrechen
    if (drivers[index][field] === value) return;

    const nextDrivers = [...drivers];
    nextDrivers[index] = {
      ...nextDrivers[index],
      [field]: value,
    };

    try {
      setIsSaving(true);
      await onDriversChange(nextDrivers);
    } catch (error) {
      console.error(error);
      alert("Speichern des Feldes fehlgeschlagen.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (index: number) => {
    if (!onDriversChange) return;

    const driver = drivers[index];
    const confirmed = window.confirm(`Driver "${driver.driverName}" wirklich entfernen?`);
    if (!confirmed) return;

    const nextDrivers = drivers.filter((_, currentIndex) => currentIndex !== index);

    try {
      setIsSaving(true);
      await onDriversChange(nextDrivers);
      cancelEditingCell();
    } catch (error) {
      console.error(error);
      alert("Löschen des Architekturtreibers fehlgeschlagen.");
    } finally {
      setIsSaving(false);
    }
  };

  // Hilfsfunktion zum Rendern der editierbaren Felder verringert Code-Duplizierung dramatisch
  const renderEditableField = (
    driver: ArchitectureDriver,
    index: number,
    field: keyof ArchitectureDriver,
    type: "input" | "textarea" | "select" = "input",
    placeholder = ""
  ) => {
    const isEditing = editingCell?.driverId === driver.driverId && editingCell?.field === field;
    const currentValue = driver[field] || "";

    if (isEditing) {
      if (type === "select") {
        return (
          <select
            value={editValue}
            onChange={(e) => {
              setEditValue(e.target.value);
              handleSaveField(index, field, e.target.value);
            }}
            onBlur={cancelEditingCell}
            autoFocus
            style={editorInputStyle}
          >
            {driverIntegrityOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        );
      }

      if (type === "textarea") {
        return (
          <textarea
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={() => handleSaveField(index, field, editValue)}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancelEditingCell();
            }}
            autoFocus
            placeholder={placeholder}
            style={editorTextareaStyle}
          />
        );
      }

      return (
        <input
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={() => handleSaveField(index, field, editValue)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSaveField(index, field, editValue);
            } else if (e.key === "Escape") {
              cancelEditingCell();
            }
          }}
          autoFocus
          placeholder={placeholder}
          style={editorInputStyle}
        />
      );
    }

    // Anzeige-Modus mit dezentem Hover-Effekt als visueller Hinweis für den Doppelklick
    return (
      <div
        onDoubleClick={() => startEditingCell(driver, field, currentValue)}
        title="Doppelklick zum Bearbeiten"
        style={{
          width: "100%",
          minHeight: type === "textarea" ? "60px" : "28px",
          cursor: "pointer",
          padding: "4px 6px",
          borderRadius: "4px",
          transition: "background-color 0.15s",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f1f5f9")}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
      >
        {field.endsWith("Quantification") || field === "responseQuantification" ? (
          renderQuantificationList(currentValue)
        ) : type === "textarea" ? (
          <div style={descriptionTextStyle}>
            {currentValue || <span style={{ color: "#9ca3af", fontStyle: "italic" }}>{placeholder || "Empty (Double click)"}</span>}
          </div>
        ) : (
          currentValue || <span style={{ color: "#9ca3af", fontStyle: "italic" }}>{placeholder || "Empty"}</span>
        )}
      </div>
    );
  };

  return (
    <div style={{ marginTop: "25px", display: "flex", flexDirection: "column", gap: "28px" }}>
      <h3 style={{ borderBottom: "2px solid #333", paddingBottom: "8px" }}>
        Generated iSAQB Architecture Drivers
      </h3>
      
      {drivers.map((driver, index) => (
        <div 
          key={driver.driverId || index} 
          style={{ 
            border: "1px solid #9ca3af",
            borderRadius: "0",
            overflow: "hidden",
            boxShadow: "none",
            background: "#fff"
          }}
        >
          {/* --- Header / Actions --- */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderBottom: "1px solid #9ca3af", background: "#f8fafc" }}>
            <div style={{ fontWeight: 700, color: "#111827" }}>
              {driver.driverName || "Unnamed Scenario"}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ fontSize: "13px", color: "#6b7280", fontStyle: "italic" }}>
                💡 Double click fields to edit inline
              </span>
              <span style={{ fontSize: "13px", color: "#4b5563", fontWeight: 600 }}>{driver.driverId}</span>
              {onDriversChange && (
                <button type="button" onClick={() => handleDelete(index)} disabled={isSaving} style={headerButtonStyle}>
                  Delete
                </button>
              )}
            </div>
          </div>

          {/* --- Categorization & Responsibilities --- */}
          <div style={{ width: "100%" }}>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", width: "100%" }}>
              <SectionTitle title="Categorization" />
              <SectionTitle title="Responsibilities" />
            </div>
            
            <div style={{ borderLeft: "1px solid #bdbdbd", borderRight: "1px solid #bdbdbd" }}>
              <CombinedTemplateRow 
                leftLabel="Driver Name"
                leftValue={renderEditableField(driver, index, "driverName", "input")}
                rightLabel="Supporter"
                rightValue={renderEditableField(driver, index, "supporter", "input", "Optional")}
                compact
              />
              <CombinedTemplateRow 
                leftLabel="Driver ID"
                leftValue={renderEditableField(driver, index, "driverId", "input")}
                rightLabel="Sponsor"
                rightValue={renderEditableField(driver, index, "sponsor", "input", "Optional")}
                compact
              />
              <CombinedTemplateRow 
                leftLabel="Status"
                leftValue={renderEditableField(driver, index, "status", "select")}
                rightLabel="Author"
                rightValue={renderEditableField(driver, index, "author", "input", "Optional")}
                compact
              />
              <CombinedTemplateRow 
                leftLabel="Priority"
                leftValue={renderEditableField(driver, index, "priority", "input")}
                rightLabel="Inspector"
                rightValue={renderEditableField(driver, index, "inspector", "input", "Optional")}
                compact
              />
            </div>
          </div>

          {/* --- Description & Quantification --- */}
          <div style={{ width: "100%", borderTop: "1px solid #9ca3af" }}>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", width: "100%" }}>
              <SectionTitle title="Description" />
              <SectionTitle title="Quantification" />
            </div>

            <div style={{ borderLeft: "1px solid #bdbdbd", borderRight: "1px solid #bdbdbd" }}>
              <CombinedTemplateRow
                leftLabel="Environment"
                leftValue={renderEditableField(driver, index, "environment", "textarea")}
                rightValue={renderEditableField(driver, index, "environmentQuantification", "input", "Optional")}
                tall
              />
              <CombinedTemplateRow
                leftLabel="Stimulus"
                leftValue={renderEditableField(driver, index, "stimulus", "textarea")}
                rightValue={renderEditableField(driver, index, "stimulusQuantification", "input", "Optional")}
                tall
              />
              <CombinedTemplateRow
                leftLabel="Response"
                leftValue={renderEditableField(driver, index, "response", "textarea")}
                rightValue={renderEditableField(driver, index, "responseQuantification", "textarea", "Optional")}
                tall
              />
            </div>
          </div>

        </div>
      ))}
    </div>
  );
}

// Inline Styles
const labelStyle: React.CSSProperties = {
  width: "22%",
  padding: "10px 12px",
  background: "#f5f5f5",
  fontWeight: "bold",
  borderRight: "1px solid #ddd",
  verticalAlign: "middle",
  color: "#444"
};

const valueStyle: React.CSSProperties = {
  padding: "10px 12px",
  verticalAlign: "middle",
  lineHeight: "1.5"
};

const quantificationListStyle: React.CSSProperties = {
  margin: 0,
  paddingLeft: "18px"
};

const descriptionTextStyle: React.CSSProperties = {
  whiteSpace: "pre-wrap",
  minHeight: "34px"
};

const headerButtonStyle: React.CSSProperties = {
  padding: "6px 10px",
  border: "1px solid #cbd5e1",
  borderRadius: "6px",
  background: "#fff",
  color: "#334155",
  fontSize: "12px",
  cursor: "pointer",
  fontWeight: 500
};

const editorInputStyle: React.CSSProperties = {
  width: "100%",
  padding: "6px 10px",
  border: "1px solid #cbd5e1",
  borderRadius: "6px",
  fontSize: "14px",
  boxSizing: "border-box",
  background: "#fff"
};

const editorTextareaStyle: React.CSSProperties = {
  ...editorInputStyle,
  minHeight: "72px",
  resize: "vertical"
};

const driverIntegrityOptions = [
  { value: "NO Driver Integrity", label: "NO Driver Integrity" },
  { value: "PARTIAL Driver Integrity", label: "PARTIAL Driver Integrity" },
  { value: "LARGE Driver Integrity", label: "LARGE Driver Integrity" },
  { value: "FULL Driver Integrity", label: "FULL Driver Integrity" },
  { value: "N/A", label: "N/A" },
];

function renderQuantificationList(value: string) {
  const items = value
    .split(/\r?\n|;|\u2022|\-/)
    .map((item) => item.trim())
    .filter(Boolean);

  if (items.length === 0) {
    return <span style={{ color: "#9ca3af", fontStyle: "italic" }}>Optional</span>;
  }

  return (
    <ul style={quantificationListStyle}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function SectionTitle({ title }: { title: string }) {
  return (
    <div style={{ background: "#7f7f7f", color: "#fff", fontWeight: 700, padding: "8px 10px", textTransform: "none" }}>
      {title}
    </div>
  );
}

type CombinedTemplateRowProps = {
  leftLabel: string;
  leftValue: React.ReactNode;
  rightLabel?: string;
  rightValue: React.ReactNode;
  compact?: boolean;
  tall?: boolean;
};

function CombinedTemplateRow({ leftLabel, leftValue, rightLabel, rightValue, compact = false, tall = false }: CombinedTemplateRowProps) {
  return (
    <div style={{ 
      display: "grid", 
      gridTemplateColumns: "2fr 1fr", 
      borderBottom: "1px solid #bdbdbd",
      minHeight: compact ? "36px" : tall ? "78px" : "54px"
    }}>
      {/* Linke Seite */}
      <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", borderRight: "1px solid #bdbdbd" }}>
        <div style={{ ...labelStyle, width: "auto", borderRight: "1px solid #bdbdbd", background: "#f4f4f4", display: "flex", alignItems: "center", justifyContent: "flex-start" }}>
          {leftLabel}
        </div>
        <div style={{ ...valueStyle, display: "flex", alignItems: "center", justifyContent: "flex-start", width: "100%" }}>
          <div style={{ width: "100%" }}>{leftValue}</div>
        </div>
      </div>
      
      {/* Rechte Seite */}
      <div style={{ display: "grid", gridTemplateColumns: rightLabel ? "140px 1fr" : "1fr" }}>
        {rightLabel && (
          <div style={{ ...labelStyle, width: "auto", borderRight: "1px solid #bdbdbd", background: "#f4f4f4", display: "flex", alignItems: "center", justifyContent: "flex-start" }}>
            {rightLabel}
          </div>
        )}
        <div style={{ ...valueStyle, display: "flex", alignItems: "center", justifyContent: "flex-start", width: "100%" }}>
          <div style={{ width: "100%" }}>{rightValue}</div>
        </div>
      </div>
    </div>
  );
}