import React from "react";
import { ArchitectureDriver } from "./ArchitectureDriversTable";
import EditableField from "./EditableField";

interface CollapsibleArchitectureDriverProps {
  driver: ArchitectureDriver;
  isSelected: boolean;
  isExpanded: boolean;
  onSelect: (driverId: string) => void;
  onToggleExpand: (driverId: string) => void;
  onDelete?: (driverId: string) => void;
  onUpdate?: (updatedDriver: ArchitectureDriver) => void;
  disabled?: boolean;
}

export default function CollapsibleArchitectureDriver({
  driver,
  isSelected,
  isExpanded,
  onSelect,
  onToggleExpand,
  onDelete,
  onUpdate,
  disabled = false
}: CollapsibleArchitectureDriverProps) {
  
  const handleToggleExpand = (e: React.MouseEvent) => {
    e.stopPropagation(); 
    if (!disabled) {
      onToggleExpand(driver.driverId);
    }
  };

  const handleContainerClick = () => {
    if (!disabled) {
      onSelect(driver.driverId);
    }
  };

  const handleFieldChange = (field: keyof ArchitectureDriver, value: string) => {
    if (onUpdate) {
      onUpdate({ ...driver, [field]: value });
    }
  };

  // --- STYLES ---
  const colors = {
    headerBg: "#737373",
    headerText: "#ffffff",
    cellBgLeft: "#8c8c8c",
    cellTextLeft: "#ffffff",
    cellBgRight: "#ffffff",
    border: "#b3b3b3",
    text: "#000000",
  };

  const boxHeaderStyle: React.CSSProperties = {
    background: colors.headerBg,
    color: colors.headerText,
    fontWeight: "bold",
    padding: "8px 12px",
    fontSize: "14px",
    borderRight: `1px solid ${colors.border}`,
    borderBottom: `1px solid ${colors.border}`,
  };

  const cellNameStyle: React.CSSProperties = {
    background: colors.cellBgLeft,
    color: colors.cellTextLeft,
    padding: "8px 12px",
    fontSize: "13px",
    borderRight: `1px solid ${colors.border}`,
    borderBottom: `1px solid ${colors.border}`,
    display: "flex",
    alignItems: "center",
  };

  const cellValueStyle: React.CSSProperties = {
    background: colors.cellBgRight,
    color: colors.text,
    padding: "8px 12px",
    fontSize: "13px",
    borderRight: `1px solid ${colors.border}`,
    borderBottom: `1px solid ${colors.border}`,
    display: "flex",
    alignItems: "center",
    wordBreak: "break-word" as const,
  };

  const cellQuantifyValueStyle: React.CSSProperties = {
    ...cellValueStyle,
    display: "block",
    alignItems: "flex-start",
  };

  const listStyle: React.CSSProperties = {
    margin: "0",
    paddingLeft: "16px",
    listStyleType: "square",
  };

  return (
    <div
      style={{
        marginBottom: "12px",
        border: isSelected ? "2px solid #009688" : "1px solid #e5e7eb",
        borderRadius: "6px",
        background: isSelected ? "#e8f5e9" : "#fafafa",
        cursor: "pointer",
        transition: "all 0.2s",
        opacity: disabled ? 0.6 : 1,
        pointerEvents: disabled ? "none" : "auto",
        boxShadow: isSelected ? "0 2px 4px rgba(0,150,136,0.1)" : "none",
        overflow: "hidden" 
      }}
      onClick={handleContainerClick}
    >
      {/* --- KLICKBARER TITELBEREICH --- */}
      <div
        style={{
          padding: "12px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: isExpanded ? (isSelected ? "2px solid #009688" : "1px solid #e5e7eb") : "none"
        }}
        onClick={handleToggleExpand}
      >
        <div style={{ flex: 1 }} onClick={(e) => e.stopPropagation()}>
          <div style={{ fontWeight: "600", fontSize: "15px", color: isSelected ? "#065f46" : "#1f2937", marginBottom: "4px" }}>
            <EditableField 
              value={driver.driverName} 
              onSave={(val) => handleFieldChange("driverName", val)} 
              disabled={disabled}
              placeholder="Driver Name"
            />
          </div>
          {/* ID ist hier reiner Text (nicht bearbeitbar) */}
          <div style={{ fontSize: "12px", color: isSelected ? "#0d6e4f" : "#6b7280", fontFamily: "monospace" }}>
            ID: {driver.driverId}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span
            style={{
              fontSize: "14px",
              transition: "transform 0.2s",
              transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
              color: isSelected ? "#065f46" : "#6b7280"
            }}
          >
            ▼
          </span>
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!disabled) {
                  const confirmed = window.confirm(`Driver "${driver.driverName}" wirklich entfernen?`);
                  if (!confirmed) return;
                  onDelete(driver.driverId);
                }
              }}
              disabled={disabled}
              style={{
                padding: "6px 12px",
                border: isSelected ? "1px solid #6ee7b7" : "1px solid #d1d5db",
                borderRadius: "4px",
                background: "#fff",
                color: "#ef4444",
                fontSize: "12px",
                cursor: "pointer",
                fontWeight: "500"
              }}
            >
              Delete
            </button>
          )}
        </div>
      </div>

      {/* --- AUSGEKLAPPTES TEMPLATE --- */}
      {isExpanded && (
        <div style={{ padding: "16px", background: "#ffffff" }} onClick={(e) => e.stopPropagation()}>
          
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            {/* Categorization Table */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2.5fr", borderTop: `1px solid ${colors.border}`, borderLeft: `1px solid ${colors.border}` }}>
              <div style={{ ...boxHeaderStyle, gridColumn: "1 / 3" }}>Categorization</div>
              
              <div style={cellNameStyle}>Driver Name</div>
              <div style={cellValueStyle}>
                <EditableField value={driver.driverName} onSave={(val) => handleFieldChange("driverName", val)} disabled={disabled} />
              </div>
              
              <div style={cellNameStyle}>Driver ID</div>
              {/* ID ist hier ebenfalls reiner Text */}
              <div style={cellValueStyle}>{driver.driverId}</div>
              
              <div style={cellNameStyle}>Status</div>
              <div style={cellValueStyle}>
                <EditableField value={driver.status || "Draft"} onSave={(val) => handleFieldChange("status", val)} disabled={disabled} />
              </div>
              
              <div style={cellNameStyle}>Priority</div>
              <div style={cellValueStyle}>
                <EditableField value={driver.priority || "Medium"} onSave={(val) => handleFieldChange("priority", val)} disabled={disabled} />
              </div>
            </div>

            {/* Responsibilities Table */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2.5fr", borderTop: `1px solid ${colors.border}`, borderLeft: `1px solid ${colors.border}`, alignContent: "start" }}>
              <div style={{ ...boxHeaderStyle, gridColumn: "1 / 3" }}>Responsibilities</div>
              <div style={cellNameStyle}>Supporter</div><div style={cellValueStyle}><EditableField value={driver.supporter || ""} onSave={(val) => handleFieldChange("supporter", val)} disabled={disabled} /></div>
              <div style={cellNameStyle}>Sponsor</div><div style={cellValueStyle}><EditableField value={driver.sponsor || ""} onSave={(val) => handleFieldChange("sponsor", val)} disabled={disabled} /></div>
              <div style={cellNameStyle}>Author</div><div style={cellValueStyle}><EditableField value={driver.author || ""} onSave={(val) => handleFieldChange("author", val)} disabled={disabled} /></div>
              <div style={cellNameStyle}>Inspector</div><div style={cellValueStyle}><EditableField value={driver.inspector || ""} onSave={(val) => handleFieldChange("inspector", val)} disabled={disabled} /></div>
            </div>
          </div>

          {/* Description & Quantification */}
          <div style={{ marginTop: "16px", display: "grid", gridTemplateColumns: "1fr 2.5fr 2.5fr", borderTop: `1px solid ${colors.border}`, borderLeft: `1px solid ${colors.border}` }}>
            
            <div style={{ ...boxHeaderStyle, gridColumn: "1 / 3" }}>Description</div>
            <div style={{ ...boxHeaderStyle }}>Quantification</div>

            {/* Row 1: Environment */}
            <div style={cellNameStyle}>Environment</div>
            <div style={{ ...cellValueStyle, whiteSpace: "pre-wrap" as const }}>
              <EditableField 
                value={driver.environment || ""} 
                type="textarea"
                onSave={(val) => handleFieldChange("environment", val)} 
                placeholder="Keine Information verfügbar."
                disabled={disabled} 
              />
            </div>
            <div style={cellQuantifyValueStyle}>
              <ul style={listStyle}>
                <li><EditableField value={driver.environmentQuantification || ""} onSave={(val) => handleFieldChange("environmentQuantification", val)} disabled={disabled} /></li>
              </ul>
            </div>

            {/* Row 2: Stimulus */}
            <div style={cellNameStyle}>Stimulus</div>
            <div style={{ ...cellValueStyle, whiteSpace: "pre-wrap" as const }}>
              <EditableField 
                value={driver.stimulus || ""} 
                type="textarea"
                onSave={(val) => handleFieldChange("stimulus", val)} 
                placeholder="Keine Information verfügbar."
                disabled={disabled} 
              />
            </div>
            <div style={cellQuantifyValueStyle}>
              <ul style={listStyle}>
                <li><EditableField value={driver.stimulusQuantification || ""} onSave={(val) => handleFieldChange("stimulusQuantification", val)} disabled={disabled} /></li>
              </ul>
            </div>

            {/* Row 3: Response */}
            <div style={cellNameStyle}>Response</div>
            <div style={{ ...cellValueStyle, whiteSpace: "pre-wrap" as const }}>
              <EditableField 
                value={driver.response || ""} 
                type="textarea"
                onSave={(val) => handleFieldChange("response", val)} 
                placeholder="Keine Information verfügbar."
                disabled={disabled} 
              />
            </div>
            <div style={cellQuantifyValueStyle}>
              <ul style={listStyle}>
                <li><EditableField value={driver.responseQuantification || ""} onSave={(val) => handleFieldChange("responseQuantification", val)} disabled={disabled} /></li>
              </ul>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}