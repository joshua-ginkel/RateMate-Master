import React, { useState, useMemo } from "react";

interface QualityReportPanelProps {
  reportText?: string | Record<string, any>;
}

interface DriverIntegrityFinding {
  driverId: string;
  driverName: string;
  deviations: string[];
  inconsistencies: string[];
  ambiguities: string[];
  severity: number;
  balance: number;
}

interface QualityReport {
  driverIntegrity: DriverIntegrityFinding[];
  averageSeverity: number;
  averageBalance: number;
  integrityRating: string;
}

// Adjusted parser that extracts JSON from ASCII frame
function parseQualityReport(reportText: string | Record<string, any>): QualityReport {
  const result: QualityReport = {
    driverIntegrity: [],
    averageSeverity: 0,
    averageBalance: 0,
    integrityRating: "N/A"
  };

  try {
    // If reportText is already an object, use it directly
    if (typeof reportText !== "string") {
      if (reportText.driverIntegrity) result.driverIntegrity = reportText.driverIntegrity;
      if (reportText.averageSeverity !== undefined) result.averageSeverity = reportText.averageSeverity;
      if (reportText.averageBalance !== undefined) result.averageBalance = reportText.averageBalance;
      if (reportText.integrityRating) result.integrityRating = reportText.integrityRating;
      return result;
    }

    const jsonStart = reportText.indexOf('{');
    const jsonEnd = reportText.lastIndexOf('}');

    if (jsonStart !== -1 && jsonEnd !== -1) {
      // 1. Extract JSON part
      // 2. Remove ASCII frame characters (│, ╭, ╰, etc.)
      const cleanedJson = reportText
        .slice(jsonStart, jsonEnd + 1)
        .split('\n')
        .map(line => line.replace(/[│╭╮╰╯─]/g, '').trim())
        .join(' '); // Join with spaces to prevent breaking JSON strings

      const parsedData: QualityReport = JSON.parse(cleanedJson);

      // Mapping der JSON-Daten auf das State-Objekt
      if (parsedData.driverIntegrity) result.driverIntegrity = parsedData.driverIntegrity;
      if (parsedData.averageSeverity !== undefined) result.averageSeverity = parsedData.averageSeverity;
      if (parsedData.averageBalance !== undefined) result.averageBalance = parsedData.averageBalance;
      if (parsedData.integrityRating) result.integrityRating = parsedData.integrityRating;
    }
  } catch (error) {
    console.error("Error processing crew report:", error);
  }

  return result;
}

export const QualityReportPanel: React.FC<QualityReportPanelProps> = ({ reportText }) => {
  if (!reportText) return null;

  // Parse the report text
  const parsedReport = useMemo(() => parseQualityReport(reportText), [reportText]);

  // Helper function to get rating color and label
  const getRatingInfo = (severity: number, balance: number) => {
    const product = severity * balance;
    const ratings: Record<string, { color: string; label: string; description: string; min: number; max: number }> = {
      "N/A": { color: "#a6a6a6", label: "N/A", description: "No evaluation performed", min: 0, max: 0 },
      "NO": { color: "#ff0000", label: "NO Driver Integrity", description: "Severe issues (1 - 4)", min: 1, max: 4 },
      "PARTIAL": { color: "#ff710d", label: "PARTIAL Driver Integrity", description: "Some issues (5 - 8)", min: 5, max: 8 },
      "LARGE": { color: "#fcde2c", label: "LARGE Driver Integrity", description: "Mostly OK (9 - 12)", min: 9, max: 12 },
      "FULL": { color: "#179c7d", label: "FULL Driver Integrity", description: "No issues (13 - 16)", min: 13, max: 16 }
    };
    
    if (product >= 13) return ratings["FULL"];
    if (product >= 9) return ratings["LARGE"];
    if (product >= 5) return ratings["PARTIAL"];
    if (product >= 1) return ratings["NO"];
    return ratings["N/A"];
  };

  const ratingInfo = getRatingInfo(parsedReport.averageSeverity, parsedReport.averageBalance);

  return (
    <div style={{ background: "rgba(255, 255, 255, 0.84)", border: "1px solid rgba(15, 23, 42, 0.1)", borderRadius: 14, padding: "16px", marginTop: "16px", boxShadow: "0 10px 22px rgba(15, 23, 42, 0.08)" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #cbd5e1", paddingBottom: "12px" }}>
        <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#1e293b" }}>
          📋 Report: Driver Integrity Check
        </h2>
      </div>
        <div>
          {/* Summary Card */}
          <div style={{ backgroundColor: "#f8fafc", padding: "16px", borderRadius: "8px", border: "1px solid #e2e8f0", marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <h4 style={{ margin: 0, color: "#1e293b" }}>Overall Assessment</h4>
              <span style={{
                backgroundColor: ratingInfo.color,
                color: "#fff",
                padding: "4px 12px",
                borderRadius: "12px",
                fontWeight: "bold",
                fontSize: "0.9rem"
              }}>
                {ratingInfo.label}
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px" }}>
              <div style={{ backgroundColor: "#fff", padding: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Average Severity</div>
                <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#1e293b" }}>
                  {parsedReport.averageSeverity.toFixed(2)}
                </div>
                <div style={{ fontSize: "0.75rem", color: "#64748b" }}>1=fatal, 4=no problem</div>
              </div>
              <div style={{ backgroundColor: "#fff", padding: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Average Balance</div>
                <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#1e293b" }}>
                  {parsedReport.averageBalance.toFixed(2)}
                </div>
                <div style={{ fontSize: "0.75rem", color: "#64748b" }}>1=fatal, 4=no problem</div>
              </div>
              <div style={{ backgroundColor: "#fff", padding: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "4px" }}>Driver Count</div>
                <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#1e293b" }}>
                  {parsedReport.driverIntegrity.length}
                </div>
                <div style={{ fontSize: "0.75rem", color: "#64748b" }}>Evaluated drivers</div>
              </div>
            </div>
          </div>

          {/* Driver List */}
          <div style={{ display: "grid", gap: "12px" }}>
            {parsedReport.driverIntegrity.length > 0 ? (
              parsedReport.driverIntegrity.map((driver, idx) => (
                <div key={idx} style={{ backgroundColor: "#fff", padding: "16px", borderRadius: "8px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                    <div>
                      <h4 style={{ margin: 0, color: "#1e293b", fontSize: "1rem" }}>{driver.driverName}</h4>
                      <span style={{ fontSize: "0.75rem", color: "#64748b" }}>{driver.driverId}</span>
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <span style={{
                        backgroundColor: driver.severity <= 2 ? "#fee2e2" : driver.severity === 3 ? "#fef9c3" : "#dcfce3",
                        color: driver.severity <= 2 ? "#991b1b" : driver.severity === 3 ? "#854d0e" : "#166534",
                        padding: "4px 8px",
                        borderRadius: "4px",
                        fontSize: "0.75rem",
                        fontWeight: "bold"
                      }}>
                        Severity: {driver.severity}
                      </span>
                      <span style={{
                        backgroundColor: driver.balance <= 2 ? "#fee2e2" : driver.balance === 3 ? "#fef9c3" : "#dcfce3",
                        color: driver.balance <= 2 ? "#991b1b" : driver.balance === 3 ? "#854d0e" : "#166534",
                        padding: "4px 8px",
                        borderRadius: "4px",
                        fontSize: "0.75rem",
                        fontWeight: "bold"
                      }}>
                        Balance: {driver.balance}
                      </span>
                    </div>
                  </div>
                  
                  {/* Issues */}
                  {(driver.deviations.length > 0 || driver.inconsistencies.length > 0 || driver.ambiguities.length > 0) && (
                    <div style={{ display: "grid", gap: "8px" }}>
                      {driver.deviations.length > 0 && (
                        <div style={{ backgroundColor: "#fef2f2", padding: "8px", borderRadius: "4px", borderLeft: "3px solid #ef4444" }}>
                          <div style={{ fontSize: "0.75rem", color: "#991b1b", fontWeight: "bold", marginBottom: "4px" }}>⚠️ Deviations ({driver.deviations.length})</div>
                          <ul style={{ margin: 0, paddingLeft: "20px", color: "#7f1d1d", fontSize: "0.85rem" }}>
                            {driver.deviations.map((dev, i) => <li key={i}>{dev}</li>)}
                          </ul>
                        </div>
                      )}
                      {driver.inconsistencies.length > 0 && (
                        <div style={{ backgroundColor: "#fef2f2", padding: "8px", borderRadius: "4px", borderLeft: "3px solid #f97316" }}>
                          <div style={{ fontSize: "0.75rem", color: "#9a3412", fontWeight: "bold", marginBottom: "4px" }}>⚠️ Inconsistencies ({driver.inconsistencies.length})</div>
                          <ul style={{ margin: 0, paddingLeft: "20px", color: "#7c2d12", fontSize: "0.85rem" }}>
                            {driver.inconsistencies.map((inc, i) => <li key={i}>{inc}</li>)}
                          </ul>
                        </div>
                      )}
                      {driver.ambiguities.length > 0 && (
                        <div style={{ backgroundColor: "#fffbeb", padding: "8px", borderRadius: "4px", borderLeft: "3px solid #eab308" }}>
                          <div style={{ fontSize: "0.75rem", color: "#854d0e", fontWeight: "bold", marginBottom: "4px" }}>⚠️ Ambiguities ({driver.ambiguities.length})</div>
                          <ul style={{ margin: 0, paddingLeft: "20px", color: "#78350f", fontSize: "0.85rem" }}>
                            {driver.ambiguities.map((amb, i) => <li key={i}>{amb}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                  
                  {driver.deviations.length === 0 && driver.inconsistencies.length === 0 && driver.ambiguities.length === 0 && (
                    <div style={{ backgroundColor: "#dcfce3", padding: "8px", borderRadius: "4px", borderLeft: "3px solid #22c55e" }}>
                      <div style={{ fontSize: "0.75rem", color: "#166534", fontWeight: "bold" }}>✅ No problems found</div>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div style={{ backgroundColor: "#f1f5f9", padding: "16px", borderRadius: "8px", textAlign: "center", color: "#64748b" }}>
                No driver integrity data found in report.
              </div>
            )}
          </div>
        </div>
    </div>
  );
};
