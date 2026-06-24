import React from "react";

export interface ArchitectureDriver {
  driverName: string;
  driverId: string;
  status: string;
  priority: string;
  environment: string;
  environmentQuantification: string;
  stimulus: string;
  stimulusQuantification: string;
  response: string;
  responseQuantification: string;
}

interface Props {
  drivers: ArchitectureDriver[];
}

export default function ArchitectureDriversTable({ drivers }: Props) {
  if (!drivers || drivers.length === 0) return null;

  return (
    <div style={{ marginTop: "25px", display: "flex", flexDirection: "column", gap: "30px" }}>
      <h3 style={{ borderBottom: "2px solid #333", paddingBottom: "8px" }}>
        Generated iSAQB Architecture Drivers
      </h3>
      
      {drivers.map((driver, index) => (
        <div 
          key={driver.driverId || index} 
          style={{ 
            border: "2px solid #222", 
            borderRadius: "6px", 
            overflow: "hidden",
            boxShadow: "0 4px 6px rgba(0,0,0,0.05)"
          }}
        >
          {/* Header des Szenarios */}
          <div style={{ background: "#222", color: "#fff", padding: "10px 15px", fontWeight: "bold", display: "flex", justifyContent: "space-between" }}>
            <span>{driver.driverName || "Unnamed Scenario"}</span>
            <span style={{ fontSize: "14px", opacity: 0.8 }}>{driver.driverId}</span>
          </div>

          {/* Tabellen-Struktur */}
          <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontSize: "14px" }}>
            <tbody>
              {/* Meta-Zeilen */}
              <tr style={{ borderBottom: "1px solid #ddd" }}>
                <td style={labelStyle}>Status</td>
                <td style={valueStyle}>
                  <span style={{ padding: "3px 8px", borderRadius: "4px", background: "#e8f5e9", color: "#2e7d32", fontWeight: "bold" }}>
                    {driver.status}
                  </span>
                </td>
              </tr>
              <tr style={{ borderBottom: "1px solid #ddd" }}>
                <td style={labelStyle}>Priority</td>
                <td style={valueStyle}>
                  <span style={{ 
                    padding: "3px 8px", 
                    borderRadius: "4px", 
                    background: driver.priority?.toLowerCase() === "high" ? "#ffebee" : "#fff3e0", 
                    color: driver.priority?.toLowerCase() === "high" ? "#c62828" : "#ef6c00", 
                    fontWeight: "bold" 
                  }}>
                    {driver.priority}
                  </span>
                </td>
              </tr>

              {/* Environment */}
              <tr style={{ borderBottom: "1px solid #ddd" }}>
                <td style={labelStyle}>Environment</td>
                <td style={valueStyle}>
                  <div>{driver.environment}</div>
                  {driver.environmentQuantification && (
                    <div style={quantificationBox}>
                      <strong>Quantification:</strong> {driver.environmentQuantification}
                    </div>
                  )}
                </td>
              </tr>

              {/* Stimulus */}
              <tr style={{ borderBottom: "1px solid #ddd" }}>
                <td style={labelStyle}>Stimulus</td>
                <td style={valueStyle}>
                  <div>{driver.stimulus}</div>
                  {driver.stimulusQuantification && (
                    <div style={quantificationBox}>
                      <strong>Quantification:</strong> {driver.stimulusQuantification}
                    </div>
                  )}
                </td>
              </tr>

              {/* Response */}
              <tr>
                <td style={labelStyle}>Response</td>
                <td style={valueStyle}>
                  <div>{driver.response}</div>
                  {driver.responseQuantification && (
                    <div style={quantificationBox}>
                      <strong>Quantification:</strong> {driver.responseQuantification}
                    </div>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

// Inline Styles für das tabellarische Template
const labelStyle: React.CSSProperties = {
  width: "25%",
  padding: "12px",
  background: "#f5f5f5",
  fontWeight: "bold",
  borderRight: "1px solid #ddd",
  verticalAlign: "top",
  color: "#444"
};

const valueStyle: React.CSSProperties = {
  padding: "12px",
  verticalAlign: "top",
  lineHeight: "1.5"
};

const quantificationBox: React.CSSProperties = {
  marginTop: "8px",
  padding: "6px 10px",
  background: "#f0f4f8",
  borderLeft: "4px solid #1976d2",
  borderRadius: "0 4px 4px 0",
  fontSize: "13px"
};