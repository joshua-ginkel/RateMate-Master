import React, { useEffect, useState, useCallback, forwardRef, useImperativeHandle } from "react";
import { UMAPPoint, getUMAPVisualization } from "../services/api";
import Plot from 'react-plotly.js';

export interface UMAPMapRef {
  fetchUMAP: (isRefresh: boolean) => Promise<void>;
}

interface UMAPMapProps {
  workspaceId: string;
  nNeighbors?: number;
  maxPoints?: number;
  height?: number;
  workflowStatus?: "idle" | "running" | "success" | "error";
}

const UMAPMap = forwardRef<UMAPMapRef, UMAPMapProps>(function UMAPMap({
  workspaceId,
  nNeighbors = 15,
  maxPoints = 500,
  height = 600,
  workflowStatus
}: UMAPMapProps, ref) {
  const [points, setPoints] = useState<UMAPPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchUMAP = useCallback(async (isRefresh = false) => {
    if (!workspaceId) return;
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const data = await getUMAPVisualization(workspaceId, nNeighbors, maxPoints);
      setPoints(data.points);
    } catch (err: any) {
      setError(err.message || "Fehler beim Laden der UMAP-Karte");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [workspaceId, nNeighbors, maxPoints]);

  useImperativeHandle(ref, () => ({
    fetchUMAP
  }), [fetchUMAP]);

  // TRIGGERN DEN NEUSTART, SOBALD DER WORKFLOW FERTIG (ODER INITIAL IDLE) IST
  useEffect(() => {
    if (workflowStatus !== "running") {
      fetchUMAP(false);
    }
  }, [fetchUMAP, workflowStatus]);

  // DEBUG-LOG: Zeigt dir in der Browser-Konsole, welche "source"-Werte ankommen
  useEffect(() => {
    if (points.length > 0) {
      const uniqueSources = Array.from(new Set(points.map(p => p.source)));
      console.log("Empfangene Point-Sources vom Backend:", uniqueSources);
    }
  }, [points]);

  // ==========================================
  // 1. ROBUSTE GRUPPIERUNG
  // ==========================================
  const repositoryPoints = points.filter(p => p.source === "repository");
  const documentationPoints = points.filter(p => p.source !== "repository");

  // ==========================================
  // 2. DYNAMISCHE TRACES (Verhindert Plotly-Abstürze bei leeren Arrays)
  // ==========================================
  const traces = [];

  // Code-Trace nur hinzufügen, wenn Punkte existieren
  if (repositoryPoints.length > 0) {
    traces.push({
      x: repositoryPoints.map(p => p.x),
      y: repositoryPoints.map(p => p.y),
      mode: "markers" as const,
      type: "scatter" as const,
      name: `Code (${repositoryPoints.length} Chunks)`,
      marker: {
        size: 8,
        color: "#009688", // Grün
        opacity: 0.7
      },
      hovertemplate: "<b>%{text}</b><br><br>%{customdata}<extra></extra>",
      // Sicheres Auslesen des Dateinamens (Verhindert .split()-Fehler bei undefined)
      text: repositoryPoints.map(p => {
        const path = p.file_path || p.source || "Code-Chunk";
        return path.includes("/") ? path.split("/").pop() : path;
      }),
      customdata: repositoryPoints.map(p => p.content_preview || "Keine Vorschau verfügbar")
    });
  }

  // Dokumentations-Trace (HTML, PDFs etc.) nur hinzufügen, wenn Punkte existieren
  if (documentationPoints.length > 0) {
    traces.push({
      x: documentationPoints.map(p => p.x),
      y: documentationPoints.map(p => p.y),
      mode: "markers" as const,
      type: "scatter" as const,
      name: `Dokumentation (${documentationPoints.length} Chunks)`,
      marker: {
        size: 8,
        color: "#4a90e2", // Blau
        opacity: 0.7
      },
      hovertemplate: "<b>%{text}</b><br><br>%{customdata}<extra></extra>",
      // PDF-sicherer Fallback für den Dateinamen
      text: documentationPoints.map(p => {
        const path = p.file_path || p.source || "PDF-Dokument";
        return path.includes("/") ? path.split("/").pop() : path;
      }),
      customdata: documentationPoints.map(p => p.content_preview || "Keine Vorschau verfügbar")
    });
  }

  const layout = {
    /* title: {
      text: "Stabile RAG-Vektor-Karte",
      font: { size: 18 }
    }, */
    xaxis: { title: "Dimension 1" },
    yaxis: { title: "Dimension 2" },
    hovermode: "closest" as const,
    showlegend: true,
    height: height,
    margin: { l: 50, r: 50, t: 50, b: 50 }
  };

  const config = {
    responsive: true,
    displayModeBar: true,
    modeBarButtonsToRemove: ["pan2d", "lasso2d", "select2d"]
  };

  if (loading) {
    return (
      <div style={{
        padding: "20px",
        border: "1px solid #ddd",
        borderRadius: "8px",
        textAlign: "center",
        minHeight: height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center"
      }}>
        <p>Generiere UMAP-Vektorkarte...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        padding: "20px",
        border: "1px solid #f44336",
        borderRadius: "8px",
        backgroundColor: "#ffebee",
        color: "#c62828"
      }}>
        <p>Fehler: {error}</p>
        <button
          onClick={() => fetchUMAP(false)}
          style={{
            marginTop: "10px",
            padding: "6px 12px",
            backgroundColor: "#c62828",
            color: "#fff",
            border: "none",
            borderRadius: "4px",
            cursor: "pointer"
          }}
        >
          Erneut versuchen
        </button>
      </div>
    );
  }

  if (points.length === 0) {
    return (
      <div style={{
        padding: "20px",
        border: "1px solid #ddd",
        borderRadius: "8px",
        textAlign: "center"
      }}>
        <p>Keine Daten im RAG vorhanden. Bitte klone zuerst ein Repository.</p>
      </div>
    );
  }

  return (
    <div style={{
      padding: "15px",
      border: "1px solid #eee",
      borderRadius: "12px",
      backgroundColor: "#fff",
      boxShadow: "0 2px 8px rgba(0,0,0,0.05)"
    }}>
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "10px",
        padding: "0 5px"
      }}>
        <span style={{ fontSize: "12px", color: "#666" }}>
          Visualisierte Chunks: <strong>{points.length}</strong>
        </span>
        <button
          onClick={() => fetchUMAP(true)}
          disabled={refreshing}
          style={{
            padding: "8px 16px",
            backgroundColor: refreshing ? "#ccc" : "#009688",
            color: "#fff",
            border: "none",
            borderRadius: "6px",
            cursor: refreshing ? "not-allowed" : "pointer",
            fontSize: "13px",
            fontWeight: 600,
            transition: "all 0.2s ease",
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)"
          }}
        >
          {refreshing ? "Aktualisiere Karte..." : "Karte aktualisieren"}
        </button>
      </div>

      <div style={{ position: "relative" }}>
        {refreshing && (
          <div style={{
            position: "absolute",
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: "rgba(255,255,255,0.6)",
            zIndex: 10,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            fontSize: "14px",
            fontWeight: "bold",
            color: "#009688"
          }}>
            Neuprojektion läuft...
          </div>
        )}
        <Plot
          data={traces}
          layout={layout}
          config={config}
          useResizeHandler
          style={{ width: "100%", height: "100%" }}
        />
      </div>

      <div style={{ marginTop: "10px", fontSize: "12px", color: "#666", padding: "0 5px" }}>
        <p>
          Hover über die Punkte für Code-Details. Neue Dokumente werden stabil in denselben Koordinatenraum projiziert.
        </p>
      </div>
    </div>
  );
}
);

export default UMAPMap;

