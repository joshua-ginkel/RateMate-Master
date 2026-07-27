import React from "react";
import EditableField from "./EditableField";

export interface DriverSolution {
  driverId: string;
  driverName: string;
  solutionAdequacy: "FULL" | "PARTIAL" | "NONE" | string;
  adequacyNotes?: string;
  steps: string[];
  relatedDesignDecisions?: string[];
  prosOpportunities: string[];
  consRisks: string[];
  assumptionsQuantifications?: string[];
  tradeOffs?: string[];
  relevantCodePassages?: string[];
}

interface CollapsibleDriverSolutionProps {
  solution: DriverSolution;
  isExpanded: boolean;
  onToggleExpand: (driverId: string) => void;
  onUpdate: (driverId: string, path: string, value: string) => void;
  disabled?: boolean;
}

export default function CollapsibleDriverSolution({
  solution,
  isExpanded,
  onToggleExpand,
  onUpdate,
  disabled = false,
}: CollapsibleDriverSolutionProps) {
  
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
    fontWeight: "bold",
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

  const cellListValueStyle: React.CSSProperties = {
    ...cellValueStyle,
    display: "block",
    alignItems: "flex-start",
  };

  const listStyle: React.CSSProperties = {
    margin: "0",
    paddingLeft: "20px",
  };

  const codePassageStyle: React.CSSProperties = {
    ...cellValueStyle,
    display: "block",
    alignItems: "flex-start",
    background: "#f0f9ff",
    border: "1px solid #bae6fd",
    borderRadius: "4px",
    padding: "12px",
    fontSize: "12px",
    fontFamily: "monospace",
    whiteSpace: "pre-wrap",
    wordBreak: "break-all",
  };

  const getBadgeStyle = (adequacy: string) => {
    switch (adequacy) {
      case "FULL":
        return { background: "#d1fae5", color: "#065f46" };
      case "PARTIAL":
        return { background: "#fef3c7", color: "#92400e" };
      case "NONE":
      default:
        return { background: "#fee2e2", color: "#991b1b" };
    }
  };

  return (
    <div
      style={{
        border: "1px solid #ddd",
        borderRadius: "8px",
        background: "#fff",
        marginBottom: "15px",
        overflow: "hidden",
      }}
    >
      {/* Header mit Toggle-Button */}
      <div
        style={{
          padding: "12px 15px",
          background: isExpanded ? "#f8f9fa" : "#fff",
          borderBottom: isExpanded ? "1px solid #e9ecef" : "none",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: "10px",
        }}
        onClick={() => onToggleExpand(solution.driverId)}
      >
        <span
          style={{
            fontSize: "16px",
            transition: "transform 0.2s",
            transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
          }}
        >
          ▼
        </span>
        <span
          style={{
            fontWeight: "bold",
            fontSize: "14px",
            padding: "4px 12px",
            borderRadius: "999px",
            ...getBadgeStyle(solution.solutionAdequacy),
          }}
        >
          {solution.solutionAdequacy} Solution Adequacy
        </span>
        <span style={{ color: "#666", fontSize: "12px", flex: 1 }}>
          {solution.driverName} ({solution.driverId})
        </span>
        <span style={{ fontSize: "12px", color: "#666", fontWeight: "500" }}>
          {isExpanded ? "Verbergen" : "Anzeigen"}
        </span>
      </div>

      {/* Inhalt: Exakt nach Template-Vorbild */}
      {isExpanded && (
        <div style={{ padding: "16px", background: "#fafafa" }}>
          
          {/* 1. Driver Name & Driver ID */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 4fr",
              borderTop: `1px solid ${colors.border}`,
              borderLeft: `1px solid ${colors.border}`,
              marginBottom: "16px",
            }}
          >
            <div style={cellNameStyle}>Driver Name</div>
            <div style={cellValueStyle}>
              <EditableField
                value={solution.driverName}
                onSave={(val) => onUpdate(solution.driverId, "driverName", val)}
                disabled={disabled}
              />
            </div>

            <div style={cellNameStyle}>Driver ID</div>
            <div style={cellValueStyle}>{solution.driverId}</div>
          </div>

          {/* 2. Steps & Related Design Decisions */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 4fr",
              borderTop: `1px solid ${colors.border}`,
              borderLeft: `1px solid ${colors.border}`,
              marginBottom: "16px",
            }}
          >
            <div style={cellNameStyle}>Steps</div>
            <div style={cellListValueStyle}>
              <ol style={{ ...listStyle, paddingLeft: "20px" }}>
                {solution.steps.map((step, i) => (
                  <li key={i} style={{ marginBottom: "4px" }}>
                    <EditableField
                      value={step}
                      onSave={(val) => onUpdate(solution.driverId, `steps.${i}`, val)}
                      disabled={disabled}
                    />
                  </li>
                ))}
              </ol>
            </div>

            <div style={cellNameStyle}>Related Design Decisions</div>
            <div style={cellListValueStyle}>
              <ul style={{ ...listStyle, listStyleType: "square" }}>
                {(solution.relatedDesignDecisions || [
                  "DD.01 Decoupled loading of search data",
                  "DD.12 Preprocessed index-structures of search data",
                ]).map((decision, i) => (
                  <li key={i} style={{ marginBottom: "4px" }}>
                    <EditableField
                      value={decision}
                      onSave={(val) => onUpdate(solution.driverId, `relatedDesignDecisions.${i}`, val)}
                      disabled={disabled}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 3. Pros & Opportunities / Cons & Risks */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "16px",
              marginBottom: "16px",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                borderTop: `1px solid ${colors.border}`,
                borderLeft: `1px solid ${colors.border}`,
              }}
            >
              <div style={boxHeaderStyle}>Pros & Opportunities</div>
              <div style={{ ...cellListValueStyle, background: "#fff" }}>
                <ul style={{ ...listStyle, listStyleType: "square", paddingLeft: "16px" }}>
                  {solution.prosOpportunities.map((item, i) => (
                    <li key={i} style={{ marginBottom: "4px" }}>
                      <EditableField
                        value={item}
                        onSave={(val) => onUpdate(solution.driverId, `prosOpportunities.${i}`, val)}
                        disabled={disabled}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                borderTop: `1px solid ${colors.border}`,
                borderLeft: `1px solid ${colors.border}`,
              }}
            >
              <div style={boxHeaderStyle}>Cons & Risks</div>
              <div style={{ ...cellListValueStyle, background: "#fff" }}>
                <ul style={{ ...listStyle, listStyleType: "square", paddingLeft: "16px" }}>
                  {solution.consRisks.map((item, i) => (
                    <li key={i} style={{ marginBottom: "4px" }}>
                      <EditableField
                        value={item}
                        onSave={(val) => onUpdate(solution.driverId, `consRisks.${i}`, val)}
                        disabled={disabled}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* 4. Assumptions & Quantifications / Trade-Offs */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "16px",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                borderTop: `1px solid ${colors.border}`,
                borderLeft: `1px solid ${colors.border}`,
              }}
            >
              <div style={boxHeaderStyle}>Assumptions & Quantifications</div>
              <div style={{ ...cellListValueStyle, background: "#fff" }}>
                <ul style={{ ...listStyle, listStyleType: "square", paddingLeft: "16px" }}>
                  {(solution.assumptionsQuantifications || [
                    "Data can be loaded in 5s",
                    "User rarely sends a search in less than 4s after start is completed",
                  ]).map((item, i) => (
                    <li key={i} style={{ marginBottom: "4px" }}>
                      <EditableField
                        value={item}
                        onSave={(val) => onUpdate(solution.driverId, `assumptionsQuantifications.${i}`, val)}
                        disabled={disabled}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                borderTop: `1px solid ${colors.border}`,
                borderLeft: `1px solid ${colors.border}`,
              }}
            >
              <div style={boxHeaderStyle}>Trade-Offs</div>
              <div style={{ ...cellListValueStyle, background: "#fff" }}>
                <ul style={{ ...listStyle, listStyleType: "square", paddingLeft: "16px" }}>
                  {(solution.tradeOffs || ["Maintainability, understandability"]).map((item, i) => (
                    <li key={i} style={{ marginBottom: "4px" }}>
                      <EditableField
                        value={item}
                        onSave={(val) => onUpdate(solution.driverId, `tradeOffs.${i}`, val)}
                        disabled={disabled}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* 5. Relevant Code Passages (RAG-Füllung) */}
          {solution.relevantCodePassages && solution.relevantCodePassages.length > 0 && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                borderTop: `1px solid ${colors.border}`,
                borderLeft: `1px solid ${colors.border}`,
                marginBottom: "16px",
              }}
            >
              <div style={boxHeaderStyle}>Relevant Code Passages (RAG)</div>
              <div style={{ ...cellListValueStyle, background: "#fff" }}>
                {solution.relevantCodePassages.map((passage, i) => {
                  // Trenne FILE und CONTENT
                  const lines = passage.split('\n');
                  let filePath = '';
                  let content = '';
                  let foundContent = false;
                  
                  for (const line of lines) {
                    if (line.startsWith('FILE:')) {
                      filePath = line.substring(5).trim();
                    } else if (line.startsWith('CONTENT:')) {
                      content = line.substring(8);
                      foundContent = true;
                    } else if (foundContent) {
                      content += '\n' + line;
                    }
                  }
                  
                  return (
                    <div key={i} style={{ ...codePassageStyle, marginBottom: '12px' }}>
                      {filePath && (
                        <div style={{
                          background: '#e0f2fe',
                          color: '#075985',
                          padding: '6px 10px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 'bold',
                          marginBottom: '8px',
                          fontFamily: 'monospace',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-all',
                          border: '1px solid #bae6fd'
                        }}>
                          📁 {filePath}
                        </div>
                      )}
                      <div style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '4px',
                        padding: '10px',
                        fontSize: '11px',
                        fontFamily: 'monospace',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-all',
                        maxHeight: '200px',
                        overflowY: 'auto'
                      }}>
                        {content || passage}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}