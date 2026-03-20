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
      height: "100%", overflowY: "auto",
      fontFamily: "var(--font-mono)",
      fontSize: "11.5px", lineHeight: "1.9",
      padding: "12px 16px",
    }}>
      {logs.length === 0 ? (
        <div style={{ color: "var(--log-muted)", fontStyle: "italic" }}>— awaiting sync —</div>
      ) : (
        logs.map((log, i) => (
          <div key={i} className="slide-in" style={{ color: typeStyle[log.type] || typeStyle.default, display: "flex", gap: "12px", alignItems: "flex-start" }}>
            <span style={{ color: "var(--log-muted)", flexShrink: 0, userSelect: "none", paddingTop: "1px" }}>
              {String(i + 1).padStart(3, "0")}
            </span>
            <span style={{ wordBreak: "break-word" }}>{log.text}</span>
          </div>
        ))
      )}
      <div ref={ref} />
    </div>
  );
}
