import { useState } from "react";
import { ChevronRight, ChevronDown, Folder, FolderOpen, FileCode } from "lucide-react";

const statusStyle = {
  pending:   { color: "var(--text-dim)",       dot: "○" },
  uploading: { color: "var(--warning)",         dot: "◌", pulse: true },
  done:      { color: "var(--success)",         dot: "●" },
  skipped:   { color: "var(--text-muted)",      dot: "–" },
  error:     { color: "var(--error)",           dot: "✕" },
};

function FileNode({ node, fileStatuses, depth = 0 }) {
  const [open, setOpen] = useState(true);
  const st = statusStyle[fileStatuses[node.path] || "pending"];

  if (node.kind === "file") {
    return (
      <div style={{
        display: "flex", alignItems: "center", gap: "7px",
        padding: "4px 14px", paddingLeft: `${depth * 18 + 14}px`,
        fontSize: "12px", fontFamily: "var(--font-mono)",
        color: st.color, transition: "color 0.2s",
        animation: st.pulse ? "pulse 1.2s ease-in-out infinite" : "none",
      }}>
        <span style={{ fontSize: "9px", width: "10px", textAlign: "center", flexShrink: 0 }}>{st.dot}</span>
        <FileCode size={12} style={{ flexShrink: 0, opacity: 0.6 }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{node.name}</span>
      </div>
    );
  }

  return (
    <div>
      <div
        onClick={() => setOpen(!open)}
        style={{
          display: "flex", alignItems: "center", gap: "7px",
          padding: "5px 14px", paddingLeft: `${depth * 18 + 14}px`,
          fontSize: "13px", cursor: "pointer", fontWeight: 500,
          color: "var(--text)", userSelect: "none",
          borderRadius: "8px", margin: "0 8px",
          transition: "background 0.15s",
        }}
        onMouseEnter={(e) => e.currentTarget.style.background = "rgba(150,160,200,0.08)"}
        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
      >
        {open ? <ChevronDown size={12} style={{ flexShrink: 0, color: "var(--text-muted)" }} /> : <ChevronRight size={12} style={{ flexShrink: 0, color: "var(--text-muted)" }} />}
        {open
          ? <FolderOpen size={13} style={{ flexShrink: 0, color: "#ff9f0a" }} />
          : <Folder     size={13} style={{ flexShrink: 0, color: "#ff9f0a" }} />
        }
        <span>{node.name}</span>
        <span style={{ marginLeft: "auto", fontSize: "10px", color: "var(--text-dim)", fontFamily: "var(--font-mono)", background: "rgba(150,160,200,0.1)", padding: "1px 6px", borderRadius: "10px" }}>
          {node.children.filter((c) => c.kind === "file").length}
        </span>
      </div>
      {open && node.children.map((child, i) => (
        <FileNode key={i} node={child} fileStatuses={fileStatuses} depth={depth + 1} />
      ))}
    </div>
  );
}

export default function FileTree({ tree, fileStatuses }) {
  if (!tree?.length) return (
    <div style={{ textAlign: "center", padding: "32px", color: "var(--text-dim)", fontSize: "12px", fontFamily: "var(--font-mono)" }}>
      no files loaded
    </div>
  );
  return (
    <div style={{ padding: "6px 0 10px" }}>
      {tree.map((node, i) => <FileNode key={i} node={node} fileStatuses={fileStatuses} depth={0} />)}
    </div>
  );
}
