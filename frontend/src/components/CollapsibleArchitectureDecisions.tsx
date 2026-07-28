import React from "react";
import EditableField from "./EditableField";
import mermaid from "mermaid";

// SAC - Architecture Decision
export interface ArchitectureDecision {
  decisionId: string;
  title: string;
  description: string;
  context: string;
  consequences: string;
  mermaidDiagram: string;
  relevantCodePassages: string[];
  relevantDocumentation: string[];
}

interface CollapsibleArchitectureDecisionsProps {
    decisions: ArchitectureDecision[];
    isExpanded: boolean;
    onToggleExpand: () => void;
    onAddDecision: () => void;
    onDeleteDecision: (decisionId: string) => void;
    onUpdateDecision: (decisionId: string, field: keyof ArchitectureDecision, value: string) => void;
    onUpdateCodePassage: (decisionId: string, codePassageIndex: number, value: string) => void;
    onUpdateDocumentation: (decisionId: string, docIndex: number, value: string) => void;
    onAddCodePassage: (decisionId: string) => void;
    onAddDocumentation: (decisionId: string) => void;
    onDeleteCodePassage: (decisionId: string, codePassageIndex: number) => void;
    onDeleteDocumentation: (decisionId: string, docIndex: number) => void;
    disabled?: boolean;
}

export default function CollapsibleArchitectureDecisions({
    decisions,
    isExpanded,
    onToggleExpand,
    onAddDecision,
    onDeleteDecision,
    onUpdateDecision,
    onUpdateCodePassage,
    onUpdateDocumentation,
    onAddCodePassage,
    onAddDocumentation,
    onDeleteCodePassage,
    onDeleteDocumentation,
    disabled = false,
}: CollapsibleArchitectureDecisionsProps) {

    const colors = {
        headerBg: "#737373",
        headerText: "#ffffff",
        cellBgLeft: "#8c8c8c",
        cellTextLeft: "#ffffff",
        cellBgRight: "#ffffff",
        border: "#b3b3b3",
        text: "#000000",
    };

    // Verwendet das Mermaid-Diagramm aus dem LLM-Ergebnis
    const getMermaidDiagram = (decision: ArchitectureDecision): string => {
        return decision.mermaidDiagram || "";
    };

    // Öffnet einen Editor für das Mermaid-Diagramm
    const editMermaidDiagram = (decision: ArchitectureDecision, event: React.MouseEvent) => {
        event.stopPropagation();
        const currentDiagram = getMermaidDiagram(decision);
        const newDiagram = prompt("Mermaid-Diagramm bearbeiten:", currentDiagram);
        if (newDiagram !== null) {
            onUpdateDecision(decision.decisionId, "mermaidDiagram", newDiagram);
        }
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
        wordBreak: "break-word",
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

    const docPassageStyle: React.CSSProperties = {
        ...cellValueStyle,
        display: "block",
        alignItems: "flex-start",
        background: "#f0fdf4",
        border: "1px solid #86efac",
        borderRadius: "4px",
        padding: "12px",
        fontSize: "12px",
        fontFamily: "monospace",
        whiteSpace: "pre-wrap",
        wordBreak: "break-all",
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
            {/* Header mit Toggle-Button und Hinzufügen-Button */}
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
                onClick={() => onToggleExpand()}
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
                        background: "#e0e7ff",
                        color: "#3730a3",
                    }}
                >
                    Architektur-Entscheidungen ({decisions.length})
                </span>
                <span style={{ color: "#666", fontSize: "12px", flex: 1 }}>
                    {isExpanded ? "Verbergen" : "Anzeigen"}
                </span>
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onAddDecision();
                    }}
                    disabled={disabled}
                    style={{
                        padding: "6px 12px",
                        background: "#3b82f6",
                        color: "#fff",
                        border: "none",
                        borderRadius: "4px",
                        fontSize: "12px",
                        cursor: "pointer",
                        fontWeight: "500",
                    }}
                >
                    + Entscheidung
                </button>
            </div>

            {/* Inhalt */}
            {isExpanded && (
                <div style={{ padding: "16px", background: "#fafafa" }}>
                    {decisions.length === 0 ? (
                        <div style={{ textAlign: "center", color: "#666", padding: "20px" }}>
                            Noch keine Architektur-Entscheidungen identifiziert.
                        </div>
                    ) : (
                        decisions.map((decision, decisionIndex) => (
                            <div
                                key={decisionIndex}
                                style={{
                                    border: "1px solid #e5e7eb",
                                    borderRadius: "6px",
                                    background: "#fff",
                                    marginBottom: "16px",
                                    overflow: "hidden",
                                }}
                            >
                                {/* Entscheidungs-Header */}
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "1fr 4fr",
                                        borderTop: `1px solid ${colors.border}`,
                                        borderLeft: `1px solid ${colors.border}`,
                                        marginBottom: "12px",
                                    }}
                                >
                                    <div style={cellNameStyle}>ID</div>
                                    <div style={cellValueStyle}>
                                        <EditableField
                                            value={decision.decisionId}
                                            onSave={(val) => onUpdateDecision(decision.decisionId, "decisionId", val)}
                                            disabled={disabled}
                                        />
                                    </div>

                                    <div style={cellNameStyle}>Titel</div>
                                    <div style={cellValueStyle}>
                                        <EditableField
                                            value={decision.title}
                                            onSave={(val) => onUpdateDecision(decision.decisionId, "title", val)}
                                            disabled={disabled}
                                        />
                                    </div>
                                </div>

                                {/* Beschreibung */}
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "1fr 4fr",
                                        borderTop: `1px solid ${colors.border}`,
                                        borderLeft: `1px solid ${colors.border}`,
                                        marginBottom: "12px",
                                    }}
                                >
                                    <div style={cellNameStyle}>Beschreibung</div>
                                    <div style={{ ...cellValueStyle, alignItems: "flex-start" }}>
                                        <EditableField
                                            value={decision.description}
                                            onSave={(val) => onUpdateDecision(decision.decisionId, "description", val)}
                                            disabled={disabled}
                                            type="textarea"
                                            minHeight="80px"
                                        />
                                    </div>
                                </div>

                                {/* Kontext */}
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "1fr 4fr",
                                        borderTop: `1px solid ${colors.border}`,
                                        borderLeft: `1px solid ${colors.border}`,
                                        marginBottom: "12px",
                                    }}
                                >
                                    <div style={cellNameStyle}>Kontext</div>
                                    <div style={{ ...cellValueStyle, alignItems: "flex-start" }}>
                                        <EditableField
                                            value={decision.context}
                                            onSave={(val) => onUpdateDecision(decision.decisionId, "context", val)}
                                            disabled={disabled}
                                            type="textarea"
                                            minHeight="80px"
                                        />
                                    </div>
                                </div>

                                {/* Folgen */}
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "1fr 4fr",
                                        borderTop: `1px solid ${colors.border}`,
                                        borderLeft: `1px solid ${colors.border}`,
                                        marginBottom: "12px",
                                    }}
                                >
                                    <div style={cellNameStyle}>Folgen</div>
                                    <div style={{ ...cellValueStyle, alignItems: "flex-start" }}>
                                        <EditableField
                                            value={decision.consequences}
                                            onSave={(val) => onUpdateDecision(decision.decisionId, "consequences", val)}
                                            disabled={disabled}
                                            type="textarea"
                                            minHeight="80px"
                                        />
                                    </div>
                                </div>

                                {/* Mermaid Diagramm */}
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "1fr",
                                        borderTop: `1px solid ${colors.border}`,
                                        borderLeft: `1px solid ${colors.border}`,
                                        marginBottom: "12px",
                                    }}
                                >
                                    <div 
                                        style={{ ...boxHeaderStyle, cursor: "pointer" }}
                                        onClick={(e) => editMermaidDiagram(decision, e)}
                                        title="Klicken zum Bearbeiten"
                                    >
                                        Architektur-Diagramm (Mermaid) - Klicken zum Bearbeiten
                                    </div>
                                    <div style={{ ...cellValueStyle, alignItems: "flex-start", padding: "12px" }}>
                                        <div
                                            ref={(el) => {
                                                if (el && decision.decisionId) {
                                                    const diagram = getMermaidDiagram(decision);
                                                    if (diagram) {
                                                        // Eine eindeutige ID für das Diagramm erzeugen (Punkte/Sonderzeichen entfernen)
                                                        const graphId = `mermaid-${decision.decisionId.replace(/[^a-zA-Z0-9]/g, '')}`;

                                                        mermaid.render(graphId, diagram)
                                                            .then(({ svg }) => {
                                                                el.innerHTML = svg;
                                                            })
                                                            .catch((error) => {
                                                                console.error("Fehler beim Rendern des Mermaid-Diagramms:", error);
                                                                el.innerHTML = `<span style="color: red;">Fehler beim Rendern des Diagramms</span><br><pre>${diagram}</pre>`;
                                                            });
                                                    } else {
                                                        el.innerHTML = "Kein Diagramm verfügbar";
                                                    }
                                                }
                                            }}
                                            style={{
                                                width: "100%",
                                                overflowX: "auto",
                                                padding: "8px",
                                                background: "#fafafa",
                                                border: "1px solid #e5e7eb",
                                                borderRadius: "4px"
                                            }}
                                        />
                                    </div>
                                </div>

                                {/* Relevant Code Passages */}
                                {decision.relevantCodePassages && decision.relevantCodePassages.length > 0 && (
                                    <div
                                        style={{
                                            display: "grid",
                                            gridTemplateColumns: "1fr",
                                            borderTop: `1px solid ${colors.border}`,
                                            borderLeft: `1px solid ${colors.border}`,
                                            marginBottom: "12px",
                                        }}
                                    >
                                        <div style={boxHeaderStyle}>
                                            Relevante Codepassagen ({decision.relevantCodePassages.length})
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onAddCodePassage(decision.decisionId);
                                                }}
                                                disabled={disabled}
                                                style={{
                                                    float: "right",
                                                    padding: "4px 8px",
                                                    background: "#10b981",
                                                    color: "#fff",
                                                    border: "none",
                                                    borderRadius: "4px",
                                                    fontSize: "10px",
                                                    cursor: "pointer",
                                                    marginLeft: "8px",
                                                }}
                                            >
                                                + Hinzufügen
                                            </button>
                                        </div>
                                        <div style={{ ...cellListValueStyle, background: "#fff" }}>
                                            {decision.relevantCodePassages.map((passage, idx) => {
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
                                                    <div key={idx} style={{ ...codePassageStyle, marginBottom: '12px', position: 'relative' }}>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onDeleteCodePassage(decision.decisionId, idx);
                                                            }}
                                                            disabled={disabled}
                                                            style={{
                                                                position: 'absolute',
                                                                top: '8px',
                                                                right: '8px',
                                                                background: '#ef4444',
                                                                color: '#fff',
                                                                border: 'none',
                                                                borderRadius: '4px',
                                                                width: '20px',
                                                                height: '20px',
                                                                fontSize: '10px',
                                                                cursor: 'pointer',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                            }}
                                                        >
                                                            ×
                                                        </button>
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
                                                            {content}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Relevant Documentation */}
                                {decision.relevantDocumentation && decision.relevantDocumentation.length > 0 && (
                                    <div
                                        style={{
                                            display: "grid",
                                            gridTemplateColumns: "1fr",
                                            borderTop: `1px solid ${colors.border}`,
                                            borderLeft: `1px solid ${colors.border}`,
                                            marginBottom: "12px",
                                        }}
                                    >
                                        <div style={boxHeaderStyle}>
                                            Relevante Dokumentation ({decision.relevantDocumentation.length})
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onAddDocumentation(decision.decisionId);
                                                }}
                                                disabled={disabled}
                                                style={{
                                                    float: "right",
                                                    padding: "4px 8px",
                                                    background: "#10b981",
                                                    color: "#fff",
                                                    border: "none",
                                                    borderRadius: "4px",
                                                    fontSize: "10px",
                                                    cursor: "pointer",
                                                    marginLeft: "8px",
                                                }}
                                            >
                                                + Hinzufügen
                                            </button>
                                        </div>
                                        <div style={{ ...cellListValueStyle, background: "#fff" }}>
                                            {decision.relevantDocumentation.map((doc, idx) => {
                                                // Trenne DOC und CONTENT
                                                const lines = doc.split('\n');
                                                let docPath = '';
                                                let content = '';
                                                let foundContent = false;

                                                for (const line of lines) {
                                                    if (line.startsWith('DOC:')) {
                                                        docPath = line.substring(4).trim();
                                                    } else if (line.startsWith('CONTENT:')) {
                                                        content = line.substring(8);
                                                        foundContent = true;
                                                    } else if (foundContent) {
                                                        content += '\n' + line;
                                                    }
                                                }

                                                return (
                                                    <div key={idx} style={{ ...docPassageStyle, marginBottom: '12px', position: 'relative' }}>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onDeleteDocumentation(decision.decisionId, idx);
                                                            }}
                                                            disabled={disabled}
                                                            style={{
                                                                position: 'absolute',
                                                                top: '8px',
                                                                right: '8px',
                                                                background: '#ef4444',
                                                                color: '#fff',
                                                                border: 'none',
                                                                borderRadius: '4px',
                                                                width: '20px',
                                                                height: '20px',
                                                                fontSize: '10px',
                                                                cursor: 'pointer',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                            }}
                                                        >
                                                            ×
                                                        </button>
                                                        {docPath && (
                                                            <div style={{
                                                                background: '#dcfce7',
                                                                color: '#166534',
                                                                padding: '6px 10px',
                                                                borderRadius: '4px',
                                                                fontSize: '11px',
                                                                fontWeight: 'bold',
                                                                marginBottom: '8px',
                                                                fontFamily: 'monospace',
                                                                whiteSpace: 'pre-wrap',
                                                                wordBreak: 'break-all',
                                                                border: '1px solid #86efac'
                                                            }}>
                                                                📄 {docPath}
                                                            </div>
                                                        )}
                                                        <div style={{
                                                            background: '#f0fdf4',
                                                            border: '1px solid #bbf7d0',
                                                            borderRadius: '4px',
                                                            padding: '10px',
                                                            fontSize: '11px',
                                                            fontFamily: 'monospace',
                                                            whiteSpace: 'pre-wrap',
                                                            wordBreak: 'break-all',
                                                            maxHeight: '200px',
                                                            overflowY: 'auto'
                                                        }}>
                                                            {content}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Delete Decision Button */}
                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "flex-end",
                                        borderTop: `1px solid ${colors.border}`,
                                        borderLeft: `1px solid ${colors.border}`,
                                        padding: "8px",
                                        background: "#f9fafb",
                                    }}
                                >
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onDeleteDecision(decision.decisionId);
                                        }}
                                        disabled={disabled}
                                        style={{
                                            padding: "6px 12px",
                                            background: "#ef4444",
                                            color: "#fff",
                                            border: "none",
                                            borderRadius: "4px",
                                            fontSize: "12px",
                                            cursor: "pointer",
                                        }}
                                    >
                                        Entscheidung entfernen
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}