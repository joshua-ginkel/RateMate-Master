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

    const handleContainerClick = (e: React.MouseEvent) => {
        // Prüfen, ob der Klick auf einem interaktiven Element stattfand
        const target = e.target as HTMLElement;
        const isEditableField = target.closest('[data-editable-field="true"]');
        
        // Wenn auf einem interaktiven Element geklickt wurde, nicht öffnen
        if (isEditableField) {
            return;
        }
        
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
                >
                    <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: "600", fontSize: "15px", color: isSelected ? "#065f46" : "#1f2937", marginBottom: "4px" }}>
                            <EditableField
                                data-editable-field="true"
                                value={template.driverName || "Driver"}
                                onSave={(val) => handleFieldChange("driverName", val)}
                                disabled={disabled}
                                placeholder="Driver Name"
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
                                {template.driverName || "Driver Template"}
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

// --- TEMPLATE (Angepasst an das Layout der Grafik) ---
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
        width: "160px",
        minWidth: "160px",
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

    return (
        <div style={{ padding: "8px", background: "#ffffff" }}>
            
            {/* --- OBERER BEREICH: 2 Spalten (Categorization & Responsibilities) --- */}
            <div style={{ display: "flex", gap: "16px", marginBottom: "16px", flexWrap: "wrap" }}>
                
                {/* Spalte 1: Categorization */}
                <div style={{ flex: 1, minWidth: "300px", ...blockStyle, marginBottom: 0 }}>
                    <div style={{ backgroundColor: colors.headerBg, color: colors.headerText, fontWeight: "bold", padding: "8px 12px", borderBottom: `1px solid ${colors.border}`, fontSize: "14px" }}>
                        Categorization
                    </div>
                    <div style={rowStyle()}>
                        <div style={labelStyle}>Driver Name</div>
                        <div style={valueStyle}>
                            <EditableField data-editable-field="true" value={template.driverName || ""} onSave={(val) => handleFieldChange("driverName", val)} disabled={disabled} />
                        </div>
                    </div>
                    <div style={rowStyle()}>
                        <div style={labelStyle}>Driver ID</div>
                        <div style={valueStyle}>{template.driverId || "N/A"}</div>
                    </div>
                    <div style={rowStyle()}>
                        <div style={labelStyle}>Status</div>
                        <div style={valueStyle}>
                            <EditableField data-editable-field="true" value={template.status || ""} onSave={(val) => handleFieldChange("status", val)} disabled={disabled} />
                        </div>
                    </div>
                    <div style={rowStyle(true)}>
                        <div style={labelStyle}>Priority</div>
                        <div style={valueStyle}>
                            <EditableField data-editable-field="true" value={template.priority || ""} onSave={(val) => handleFieldChange("priority", val)} disabled={disabled} />
                        </div>
                    </div>
                </div>

                {/* Spalte 2: Responsibilities */}
                <div style={{ flex: 1, minWidth: "300px", ...blockStyle, marginBottom: 0 }}>
                    <div style={{ backgroundColor: colors.headerBg, color: colors.headerText, fontWeight: "bold", padding: "8px 12px", borderBottom: `1px solid ${colors.border}`, fontSize: "14px" }}>
                        Responsibilities
                    </div>
                    <div style={rowStyle()}>
                        <div style={labelStyle}>Supporter</div>
                        <div style={valueStyle}>
                            <EditableField data-editable-field="true" value={template.supporter || ""} onSave={(val) => handleFieldChange("supporter", val)} disabled={disabled} />
                        </div>
                    </div>
                    <div style={rowStyle()}>
                        <div style={labelStyle}>Sponsor</div>
                        <div style={valueStyle}>
                            <EditableField data-editable-field="true" value={template.sponsor || ""} onSave={(val) => handleFieldChange("sponsor", val)} disabled={disabled} />
                        </div>
                    </div>
                    <div style={rowStyle()}>
                        <div style={labelStyle}>Author</div>
                        <div style={valueStyle}>
                            <EditableField data-editable-field="true" value={template.author || ""} onSave={(val) => handleFieldChange("author", val)} disabled={disabled} />
                        </div>
                    </div>
                    <div style={rowStyle(true)}>
                        <div style={labelStyle}>Inspector</div>
                        <div style={valueStyle}>
                            <EditableField data-editable-field="true" value={template.inspector || ""} onSave={(val) => handleFieldChange("inspector", val)} disabled={disabled} />
                        </div>
                    </div>
                </div>

            </div>

            {/* --- UNTERER BEREICH: Matrix-Tabelle (Description & Quantification) --- */}
            <div style={blockStyle}>
                {/* Tabellen-Kopfzeile */}
                <div style={{ display: "flex", backgroundColor: colors.headerBg, color: colors.headerText, fontWeight: "bold", borderBottom: `1px solid ${colors.border}`, fontSize: "14px" }}>
                    <div style={{ flex: 1, padding: "8px 12px", borderRight: `1px solid ${colors.border}` }}>Description</div>
                    <div style={{ flex: 1, padding: "8px 12px" }}>Quantification</div>
                </div>

                {/* Zeile 1: Environment */}
                <div style={rowStyle()}>
                    <div style={{ ...labelStyle, width: "120px", minWidth: "120px" }}>Environment</div>
                    <div style={valueStyle}>
                        <EditableField
                            data-editable-field="true"
                            value={template.environmentDescription || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("environmentDescription", val)}
                            placeholder="Beschreibung der Umgebung..."
                            disabled={disabled}
                        />
                    </div>
                    <div style={valueStyle}>
                        <EditableField
                            data-editable-field="true"
                            value={template.environmentQuantification || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("environmentQuantification", val)}
                            placeholder="Quantifizierung..."
                            disabled={disabled}
                        />
                    </div>
                </div>

                {/* Zeile 2: Stimulus */}
                <div style={rowStyle()}>
                    <div style={{ ...labelStyle, width: "120px", minWidth: "120px" }}>Stimulus</div>
                    <div style={valueStyle}>
                        <EditableField
                            data-editable-field="true"
                            value={template.stimulusDescription || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("stimulusDescription", val)}
                            placeholder="Beschreibung des Stimulus..."
                            disabled={disabled}
                        />
                    </div>
                    <div style={valueStyle}>
                        <EditableField
                            data-editable-field="true"
                            value={template.stimulusQuantification || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("stimulusQuantification", val)}
                            placeholder="Quantifizierung..."
                            disabled={disabled}
                        />
                    </div>
                </div>

                {/* Zeile 3: Response */}
                <div style={rowStyle(true)}>
                    <div style={{ ...labelStyle, width: "120px", minWidth: "120px" }}>Response</div>
                    <div style={valueStyle}>
                        <EditableField
                            data-editable-field="true"
                            value={template.responseDescription || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("responseDescription", val)}
                            placeholder="Beschreibung der Response..."
                            disabled={disabled}
                        />
                    </div>
                    <div style={valueStyle}>
                        <EditableField
                            data-editable-field="true"
                            value={template.responseQuantification || ""}
                            type="textarea"
                            onSave={(val) => handleFieldChange("responseQuantification", val)}
                            placeholder="Quantifizierung..."
                            disabled={disabled}
                        />
                    </div>
                </div>
            </div>

        </div>
    );
}