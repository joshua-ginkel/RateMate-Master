import React, { useState } from "react";
import { DriverTemplate } from "./types";
import EditableField from "../../components/EditableField";

interface QualityAttributeCardProps {
    template: DriverTemplate;
    isSelected: boolean;
    onSelect?: (driverId: string) => void;
    onUpdate?: (updatedTemplate: DriverTemplate) => void;
    disabled?: boolean;
    description?: string;
}

export default function QualityAttributeCard({
    template,
    isSelected,
    onSelect,
    onUpdate,
    disabled = false,
    description = ""
}: QualityAttributeCardProps) {
    const [isModalOpen, setIsModalOpen] = useState(false);

    const handleFieldChange = (field: keyof DriverTemplate, value: string) => {
        if (onUpdate) {
            onUpdate({ ...template, [field]: value });
        }
    };

    const handleContainerClick = () => {
        if (!disabled && onSelect) {
            onSelect(template.driverId || "");
        }
        if (!disabled) {
            setIsModalOpen(true);
        }
    };

    const closeModal = () => {
        setIsModalOpen(false);
    };

    return (
        <>
            {/* --- KLICKBARER TITELBEREICH --- */}
            <div
                style={{
                    marginBottom: "12px",
                    border: isSelected ? "2px solid #009688" : "1px solid #e5e7eb",
                    borderRadius: "6px",
                    background: isSelected ? "#e8f5e9" : "#fafafa",
                    cursor: "pointer",
                    transition: "all 0.2s",
                    opacity: disabled ? 0.6 : 1,
                    pointerEvents: "auto",
                    boxShadow: isSelected ? "0 2px 4px rgba(0,150,136,0.1)" : "none",
                    overflow: "hidden"
                }}
                onClick={handleContainerClick}
            >
                <div
                    style={{
                        padding: "12px 16px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderBottom: "1px solid #e5e7eb"
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: "600", fontSize: "15px", color: isSelected ? "#065f46" : "#1f2937", marginBottom: "4px" }}>
                            <EditableField
                                value={template.qualityAttribute || "Quality Attribute"}
                                onSave={(val) => handleFieldChange("qualityAttribute", val)}
                                disabled={disabled}
                                placeholder="Quality Attribute"
                            />
                        </div>
                        <div style={{ fontSize: "12px", color: isSelected ? "#0d6e4f" : "#6b7280", fontFamily: "monospace" }}>
                            ID: {template.driverId || "N/A"}
                        </div>
                    </div>
                </div>
                
                {description && (
                    <div
                        style={{
                            padding: "8px 16px",
                            backgroundColor: "#f9fafb",
                            borderTop: "1px solid #e5e7eb"
                        }}
                        dangerouslySetInnerHTML={{ __html: description }}
                    />
                )}
            </div>

            {/* --- MODAL FÜR TEMPLATE --- */}
            {isModalOpen && (
                <div
                    style={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        background: "rgba(0, 0, 0, 0.5)",
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 1000
                    }}
                    onClick={closeModal}
                >
                    <div
                        style={{
                            background: "#fff",
                            borderRadius: "8px",
                            padding: "24px",
                            maxWidth: "1000px",
                            width: "95%",
                            maxHeight: "90vh",
                            overflow: "auto",
                            boxShadow: "0 4px 20px rgba(0, 0, 0, 0.3)"
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginBottom: "20px",
                                borderBottom: "1px solid #e5e7eb",
                                paddingBottom: "16px"
                            }}
                        >
                            <h2 style={{ margin: 0, fontSize: "20px", color: "#1f2937" }}>
                                {template.qualityAttribute || "Quality Attribute"}
                            </h2>
                            <button
                                type="button"
                                onClick={closeModal}
                                style={{
                                    background: "none",
                                    border: "none",
                                    fontSize: "24px",
                                    cursor: "pointer",
                                    color: "#6b7280",
                                    padding: "0 4px"
                                }}
                            >
                                ×
                            </button>
                        </div>

                        <QualityAttributeTemplate
                            template={template}
                            onUpdate={handleFieldChange}
                            disabled={disabled}
                        />
                    </div>
                </div>
            )}
        </>
    );
}

// --- TEMPLATE (Fokussiert auf das Layout im Bild) ---
function QualityAttributeTemplate({
    template,
    onUpdate,
    disabled = false
}: {
    template: DriverTemplate;
    onUpdate?: (field: keyof DriverTemplate, value: string) => void;
    disabled?: boolean;
}) {
    const handleFieldChange = (field: keyof DriverTemplate, value: string) => {
        if (onUpdate) {
            onUpdate(field, value);
        }
    };

    const colors = {
        headerBg: "#808080",
        headerText: "#ffffff",
        cellBgRight: "#ffffff",
        border: "#8c8c8c",
        text: "#000000",
    };

    const blockStyle: React.CSSProperties = {
        border: `1px solid ${colors.border}`,
        display: "flex",
        flexDirection: "column",
        marginBottom: "16px",
    };

    const rowStyle = (isLast: boolean = false): React.CSSProperties => ({
        display: "flex",
        borderBottom: isLast ? "none" : `1px solid ${colors.border}`,
    });

    const labelStyle: React.CSSProperties = {
        width: "240px",
        minWidth: "240px",
        backgroundColor: colors.headerBg,
        color: colors.headerText,
        fontWeight: "bold",
        padding: "8px 12px",
        borderRight: `1px solid ${colors.border}`,
        display: "flex",
        alignItems: "flex-start",
        fontSize: "14px",
        boxSizing: "border-box"
    };

    const valueStyle: React.CSSProperties = {
        flex: 1,
        backgroundColor: colors.cellBgRight,
        color: colors.text,
        padding: "8px 12px",
        fontSize: "14px",
        whiteSpace: "pre-wrap",
        boxSizing: "border-box"
    };

    const splitContainerStyle: React.CSSProperties = {
        display: "flex",
        gap: "16px",
        marginBottom: "16px",
    };

    const splitBoxStyle: React.CSSProperties = {
        flex: 1,
        border: `1px solid ${colors.border}`,
        display: "flex",
        flexDirection: "column",
    };

    const splitBoxHeaderStyle: React.CSSProperties = {
        backgroundColor: colors.headerBg,
        color: colors.headerText,
        fontWeight: "bold",
        padding: "8px 12px",
        borderBottom: `1px solid ${colors.border}`,
        fontSize: "14px",
    };

    const splitBoxContentStyle: React.CSSProperties = {
        backgroundColor: colors.cellBgRight,
        color: colors.text,
        padding: "8px 12px",
        flex: 1,
        fontSize: "14px",
        whiteSpace: "pre-wrap",
    };

    return (
        <div style={{ padding: "8px", background: "#ffffff" }}>
            
            {/* --- BLOCK 1: Name & ID --- */}
            <div style={blockStyle}>
                <div style={rowStyle()}>
                    <div style={labelStyle}>Driver Name</div>
                    <div style={valueStyle}>
                        <EditableField value={template.driverName || ""} onSave={(val) => handleFieldChange("driverName", val)} disabled={disabled} />
                    </div>
                </div>
                <div style={rowStyle(true)}>
                    <div style={labelStyle}>Driver ID</div>
                    <div style={valueStyle}>{template.driverId || "N/A"}</div>
                </div>
            </div>

            {/* --- BLOCK 2: Steps & Decisions --- */}
            <div style={blockStyle}>
                <div style={rowStyle()}>
                    <div style={labelStyle}>Steps</div>
                    <div style={valueStyle}>
                        <EditableField
                            value={template.steps || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("steps", val)}
                            placeholder="Schritte eintragen..."
                            disabled={disabled}
                        />
                    </div>
                </div>
                <div style={rowStyle(true)}>
                    <div style={labelStyle}>Related Design Decisions</div>
                    <div style={valueStyle}>
                        <EditableField
                            value={template.relatedDesignDecisions || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("relatedDesignDecisions", val)}
                            placeholder="Design Decisions eintragen..."
                            disabled={disabled}
                        />
                    </div>
                </div>
            </div>

            {/* --- BLOCK 3: Pros & Cons --- */}
            <div style={splitContainerStyle}>
                <div style={splitBoxStyle}>
                    <div style={splitBoxHeaderStyle}>Pros & Opportunities</div>
                    <div style={splitBoxContentStyle}>
                        <EditableField
                            value={template.prosAndOpportunities || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("prosAndOpportunities", val)}
                            placeholder="Vorteile & Chancen..."
                            disabled={disabled}
                        />
                    </div>
                </div>
                <div style={splitBoxStyle}>
                    <div style={splitBoxHeaderStyle}>Cons & Risks</div>
                    <div style={splitBoxContentStyle}>
                        <EditableField
                            value={template.consAndRisks || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("consAndRisks", val)}
                            placeholder="Nachteile & Risiken..."
                            disabled={disabled}
                        />
                    </div>
                </div>
            </div>

            {/* --- BLOCK 4: Assumptions & Trade-Offs --- */}
            <div style={{ ...splitContainerStyle, marginBottom: "0" }}>
                <div style={splitBoxStyle}>
                    <div style={splitBoxHeaderStyle}>Assumptions & Quantifications</div>
                    <div style={splitBoxContentStyle}>
                        <EditableField
                            value={template.assumptionsAndQuantifications || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("assumptionsAndQuantifications", val)}
                            placeholder="Annahmen eintragen..."
                            disabled={disabled}
                        />
                    </div>
                </div>
                <div style={splitBoxStyle}>
                    <div style={splitBoxHeaderStyle}>Trade-Offs</div>
                    <div style={splitBoxContentStyle}>
                        <EditableField
                            value={template.tradeOffs || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("tradeOffs", val)}
                            placeholder="Trade-Offs eintragen..."
                            disabled={disabled}
                        />
                    </div>
                </div>
            </div>

        </div>
    );
}