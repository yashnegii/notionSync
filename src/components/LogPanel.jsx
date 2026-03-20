import { useEffect, useRef } from "react";

const typeStyle = {
  success: "var(--log-success)",
  warning: "var(--log-warning)",
  error:   "var(--log-error)",
  info:    "var(--log-info)",
  muted:   "var(--log-muted)",
  default: "var(--log-text)",
};

export default function LogPanel({ logs }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: "smooth" }); }, [logs]);

  return (
    <div style={{
      background: "var(--log-bg)",
      backdropFilter: "blur(20px)",
      borderRadius: "var(--radius-sm)",
      padding: "14px 16px",
      height: "220px",
      overflowY: "auto",
      fontFamily: "var(--font-mono)",
      fontSize: "11.5px",
      lineHeight: "1.8",
      border: "1px solid rgba(255,255,255,0.06)",
    }}>
      {logs.length === 0 ? (
        <span style={{ color: "var(--log-muted)" }}>— waiting for sync —</span>
      ) : (
        logs.map((log, i) => (
          <div key={i} style={{ color: typeStyle[log.type] || typeStyle.default, display: "flex", gap: "10px" }}>
            <span style={{ color: "var(--log-muted)", flexShrink: 0, userSelect: "none" }}>
              {String(i + 1).padStart(3, "0")}
            </span>
            <span>{log.text}</span>
          </div>
        ))
      )}
      <div ref={ref} />
    </div>
  );
}
