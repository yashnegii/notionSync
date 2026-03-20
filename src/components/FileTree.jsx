import { useState } from "react";
import { ChevronRight, ChevronDown, Folder, FolderOpen, FileCode } from "lucide-react";

const statusStyle = {
  pending:   { color: "var(--text-dim)",      dot: "○", pulse: false },
  uploading: { color: "var(--warning)",        dot: "◌", pulse: true  },
  done:      { color: "var(--success)",        dot: "●", pulse: false },
  skipped:   { color: "var(--text-muted)",     dot: "–", pulse: false },
  error:     { color: "var(--error)",          dot: "✕", pulse: false },
};

function FileNode({ node, fileStatuses, depth = 0 }) {
  const [open, setOpen] = useState(true);
  const st = statusStyle[fileStatuses[node.path] || "pending"];

  if (node.kind === "file") {
    return (
      <div className={st.pulse ? "pulse" : ""} style={{
        display: "flex", alignItems: "center", gap: "7px",
        padding: "3px 12px 3px", paddingLeft: `${depth * 16 + 12}px`,
        fontSize: "12px", fontFamily: "var(--font-mono)",
        color: st.color, transition: "color 0.3s",
        borderRadius: "6px", margin: "0 6px",
      }}>
        <span style={{ fontSize: "8px", width: "10px", textAlign: "center", flexShrink: 0 }}>{st.dot}</span>
        <FileCode size={11} style={{ flexShrink: 0, opacity: 0.5 }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{node.name}</span>
      </div>
    );
  }

  const fileCount = node.children.filter(c => c.kind === "file").length;
  const doneCount = node.children.filter(c => c.kind === "file" && (fileStatuses[c.path] === "done" || fileStatuses[c.path] === "skipped")).length;

  return (
    <div>
      <div
        onClick={() => setOpen(!open)}
        style={{
          display: "flex", alignItems: "center", gap: "7px",
          padding: "4px 12px", paddingLeft: `${depth * 16 + 12}px`,
          fontSize: "12px", cursor: "pointer", fontWeight: 600,
          color: "var(--text-secondary)", userSelect: "none",
          borderRadius: "7px", margin: "1px 6px",
          transition: "background 0.15s",
        }}
        onMouseEnter={e => e.currentTarget.style.background = "var(--panel-hover)"}
        onMouseLeave={e => e.currentTarget.style.background = "transparent"}
      >
        {open
          ? <ChevronDown  size={11} style={{ flexShrink: 0, color: "var(--text-muted)" }} />
          : <ChevronRight size={11} style={{ flexShrink: 0, color: "var(--text-muted)" }} />
        }
        {open
          ? <FolderOpen size={12} style={{ flexShrink: 0, color: "#f59e0b" }} />
          : <Folder     size={12} style={{ flexShrink: 0, color: "#f59e0b" }} />
        }
        <span style={{ flex: 1 }}>{node.name}</span>
        <span style={{
          fontSize: "10px", fontFamily: "var(--font-mono)",
          color: doneCount === fileCount && fileCount > 0 ? "var(--success)" : "var(--text-dim)",
          background: "var(--panel)", padding: "1px 7px",
          borderRadius: "10px", border: "1px solid var(--border)",
        }}>
          {doneCount}/{fileCount}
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
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: "10px", color: "var(--text-dim)" }}>
      <FileCode size={28} strokeWidth={1.2} />
      <span style={{ fontSize: "12px", fontFamily: "var(--font-mono)" }}>no folder selected</span>
    </div>
  );
  return (
    <div style={{ padding: "8px 0" }}>
      {tree.map((node, i) => <FileNode key={i} node={node} fileStatuses={fileStatuses} depth={0} />)}
    </div>
  );
}
