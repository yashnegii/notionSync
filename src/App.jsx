import { useState, useEffect, useCallback, useRef } from "react";
import {
  Moon,
  Sun,
  FolderOpen,
  Play,
  RotateCcw,
  Key,
  Link,
  CheckCircle,
  AlertCircle,
  Loader,
  Trash2,
  ExternalLink,
  FileCode,
  Zap,
  ChevronDown,
  RefreshCw,
} from "lucide-react";
import FileTree from "./components/FileTree.jsx";
import LogPanel from "./components/LogPanel.jsx";
import { syncToNotion, buildFileTreeFromInput } from "./notionSync.js";

const LS = {
  apiKey: "nfs_apiKey",
  pageId: "nfs_pageId",
  theme: "nfs_theme",
  proxySecret: "nfs_proxySecret",
  credOpen: "nfs_credOpen",
};

function getTrackerKey(p) {
  return `nfs_tracker_${p}`;
}
function loadTracker(p) {
  try {
    const r = localStorage.getItem(getTrackerKey(p));
    return r ? JSON.parse(r) : {};
  } catch {
    return {};
  }
}
function saveTracker(p, t) {
  localStorage.setItem(getTrackerKey(p), JSON.stringify(t));
}

// ── Toast ────────────────────────────────────────────────────────────────────
function Toast({ message, type, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, []);
  const colors = {
    success: "var(--success)",
    error: "var(--error)",
    info: "var(--accent)",
  };
  return (
    <div
      style={{
        position: "fixed",
        bottom: "24px",
        right: "24px",
        zIndex: 999,
        background: "var(--panel-solid)",
        border: `1px solid ${colors[type] || "var(--border)"}`,
        borderRadius: "var(--radius-sm)",
        padding: "12px 16px",
        boxShadow: "var(--shadow-lg)",
        display: "flex",
        alignItems: "center",
        gap: "10px",
        animation: "toastIn 0.3s ease forwards",
        backdropFilter: "blur(20px)",
        maxWidth: "320px",
      }}
    >
      {type === "success" && <CheckCircle size={15} color="var(--success)" />}
      {type === "error" && <AlertCircle size={15} color="var(--error)" />}
      {type === "info" && <Zap size={15} color="var(--accent)" />}
      <span style={{ fontSize: "13px", color: "var(--text)", fontWeight: 500 }}>
        {message}
      </span>
    </div>
  );
}

// ── Input ────────────────────────────────────────────────────────────────────
function Input({
  label,
  icon: Icon,
  type = "text",
  value,
  onChange,
  placeholder,
  suffix,
  hint,
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
      <label
        style={{
          fontSize: "10.5px",
          fontWeight: 600,
          color: "var(--text-muted)",
          letterSpacing: "0.07em",
          textTransform: "uppercase",
          display: "flex",
          alignItems: "center",
          gap: "4px",
        }}
      >
        {Icon && <Icon size={9} />}
        {label}
      </label>
      <div style={{ position: "relative" }}>
        <input
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            width: "100%",
            padding: "9px 12px",
            paddingRight: suffix ? "48px" : "12px",
            background: "var(--input-bg)",
            backdropFilter: "blur(12px)",
            border: `1px solid ${focused ? "var(--input-focus)" : "var(--input-border)"}`,
            borderRadius: "var(--radius-xs)",
            color: "var(--text)",
            fontSize: "12px",
            fontFamily: "var(--font-mono)",
            outline: "none",
            transition: "all 0.2s",
            boxShadow: focused ? "var(--shadow-glow)" : "none",
          }}
        />
        {suffix && (
          <div
            style={{
              position: "absolute",
              right: "10px",
              top: "50%",
              transform: "translateY(-50%)",
            }}
          >
            {suffix}
          </div>
        )}
      </div>
      {hint && (
        <div style={{ fontSize: "10px", color: "var(--text-dim)" }}>{hint}</div>
      )}
    </div>
  );
}

// ── Section header ────────────────────────────────────────────────────────────
function SectionLabel({ children, action }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: "10px",
      }}
    >
      <span
        style={{
          fontSize: "10px",
          fontWeight: 700,
          color: "var(--text-muted)",
          letterSpacing: "0.1em",
          textTransform: "uppercase",
        }}
      >
        {children}
      </span>
      {action}
    </div>
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem(LS.theme) || "light",
  );
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem(LS.apiKey) || "",
  );
  const [pageId, setPageId] = useState(
    () => localStorage.getItem(LS.pageId) || "",
  );
  const [proxySecret, setProxySecret] = useState(
    () => localStorage.getItem(LS.proxySecret) || "",
  );
  const [showKey, setShowKey] = useState(false);
  const [credOpen, setCredOpen] = useState(
    () => !localStorage.getItem(LS.apiKey),
  );
  const [fileTree, setFileTree] = useState([]);
  const [fileStatuses, setFileStatuses] = useState({});
  const [logs, setLogs] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [done, setDone] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState(null);
  const [saved, setSaved] = useState(false);
  const inputRef = useRef(null);

  // Theme
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(LS.theme, theme);
  }, [theme]);

  // Auto-save creds
  useEffect(() => {
    localStorage.setItem(LS.apiKey, apiKey);
    localStorage.setItem(LS.pageId, pageId);
    localStorage.setItem(LS.proxySecret, proxySecret);
    if (apiKey || pageId) {
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    }
  }, [apiKey, pageId, proxySecret]);

  // Keyboard shortcut Ctrl+S
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        handleSync();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [apiKey, pageId, fileTree, syncing]);

  const addLog = useCallback(
    (text, type = "default") => setLogs((p) => [...p, { text, type }]),
    [],
  );
  const setFileStatus = useCallback(
    (path, status) => setFileStatuses((p) => ({ ...p, [path]: status })),
    [],
  );
  const showToast = (message, type = "info") => setToast({ message, type });

  function countFiles(tree) {
    let c = 0;
    for (const n of tree) {
      if (n.kind === "file") c++;
      else c += countFiles(n.children);
    }
    return c;
  }

  async function handleFolderInput(e) {
    const files = e.target.files;
    if (!files?.length) return;
    setDone(false);
    setLogs([]);
    setFileStatuses({});
    const tree = await buildFileTreeFromInput(files);
    setFileTree(tree);
    const count = countFiles(tree);
    addLog(
      `📂 Loaded ${count} Java file(s) from ${tree.filter((n) => n.kind === "folder").length} folder(s)`,
      "info",
    );
    if (credOpen && apiKey) setCredOpen(false);
  }

  async function handleSync() {
    if (syncing) return;
    if (!apiKey.trim()) {
      showToast("API key is required", "error");
      return;
    }
    if (!pageId.trim()) {
      showToast("Page ID is required", "error");
      return;
    }
    if (!fileTree.length) {
      showToast("No folder selected", "error");
      return;
    }
    setSyncing(true);
    setDone(false);
    setLogs([]);
    setFileStatuses({});
    const tracker = loadTracker(pageId.trim());
    try {
      addLog("🚀 Starting sync...", "info");
      const updated = await syncToNotion({
        apiKey: apiKey.trim(),
        pageId: pageId.trim(),
        fileTree,
        tracker,
        onLog: addLog,
        onFileStatus: setFileStatus,
        proxySecret: proxySecret.trim(),
      });
      saveTracker(pageId.trim(), updated);
      addLog("🎉 Sync complete!", "success");
      setDone(true);
      showToast("Sync complete!", "success");
    } catch (err) {
      addLog(`❌ Error: ${err.message}`, "error");
      showToast(err.message, "error");
    } finally {
      setSyncing(false);
    }
  }

  function handleReset() {
    setFileTree([]);
    setFileStatuses({});
    setLogs([]);
    setDone(false);
  }

  function clearTracker() {
    if (!pageId.trim()) {
      showToast("Enter Page ID first", "error");
      return;
    }
    localStorage.removeItem(getTrackerKey(pageId.trim()));
    addLog("🗑️  Tracker cleared — next sync re-uploads everything", "warning");
    showToast("Tracker cleared", "info");
  }

  const totalFiles = countFiles(fileTree);
  const doneFiles = Object.values(fileStatuses).filter(
    (s) => s === "done" || s === "skipped",
  ).length;
  const progress =
    totalFiles > 0 ? Math.round((doneFiles / totalFiles) * 100) : 0;
  const isConnected = apiKey.trim().length > 10;
  const notionPageUrl = pageId.trim()
    ? `https://notion.so/${pageId.trim().replace(/-/g, "")}`
    : null;

  return (
    <div
      style={{
        position: "relative",
        zIndex: 1,
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Extra orb */}
      <div
        style={{
          position: "fixed",
          top: "30%",
          right: "30%",
          width: "350px",
          height: "350px",
          borderRadius: "50%",
          background: "var(--orb3)",
          filter: "blur(100px)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      {/* ── HEADER ────────────────────────────────────────────────────── */}
      <header
        className="glass"
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 24px",
          height: "56px",
          borderBottom: "1px solid var(--border)",
          flexShrink: 0,
        }}
      >
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "30px",
              height: "30px",
              borderRadius: "8px",
              background: "var(--accent-gradient)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 2px 8px var(--accent-glow)",
            }}
          >
            <FileCode size={15} color="#fff" />
          </div>
          <div>
            <div
              style={{
                fontSize: "14px",
                fontWeight: 700,
                letterSpacing: "-0.3px",
                lineHeight: 1,
              }}
            >
              NotionSync
            </div>
            <div
              style={{
                fontSize: "10px",
                color: "var(--text-muted)",
                lineHeight: 1,
                marginTop: "2px",
              }}
            >
              Java → Notion
            </div>
          </div>
        </div>

        {/* Center — status */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "var(--panel)",
              border: "1px solid var(--border)",
              borderRadius: "20px",
              padding: "4px 10px",
              fontSize: "11px",
              color: isConnected ? "var(--success)" : "var(--text-muted)",
            }}
          >
            <div
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "50%",
                background: isConnected ? "var(--success)" : "var(--text-dim)",
                boxShadow: isConnected ? "0 0 6px var(--success)" : "none",
              }}
            />
            {isConnected ? "API Connected" : "Not configured"}
          </div>
          {syncing && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: "var(--warning-bg)",
                border: "1px solid var(--warning)",
                borderRadius: "20px",
                padding: "4px 10px",
                fontSize: "11px",
                color: "var(--warning)",
              }}
            >
              <Loader size={10} className="spin" /> Syncing {progress}%
            </div>
          )}
          {done && !syncing && notionPageUrl && (
            <a
              href={notionPageUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "5px",
                background: "var(--success-bg)",
                border: "1px solid var(--success)",
                borderRadius: "20px",
                padding: "4px 10px",
                fontSize: "11px",
                color: "var(--success)",
                textDecoration: "none",
                transition: "opacity 0.15s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.8")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
            >
              <CheckCircle size={10} /> View in Notion <ExternalLink size={9} />
            </a>
          )}
        </div>

        {/* Right — links + theme */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <a
            href="https://developers.notion.com"
            target="_blank"
            rel="noreferrer"
            className="notion-link"
          >
            Notion API <ExternalLink size={9} />
          </a>
          <a
            href="https://notion.so"
            target="_blank"
            rel="noreferrer"
            className="notion-link"
          >
            notion.so <ExternalLink size={9} />
          </a>
          <div
            style={{
              width: "1px",
              height: "16px",
              background: "var(--border)",
            }}
          />
          <button
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            style={{
              background: "var(--panel)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              padding: "6px 8px",
              cursor: "pointer",
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
              transition: "all 0.15s",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.borderColor = "var(--border-strong)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.borderColor = "var(--border)")
            }
          >
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </header>

      {/* ── BODY ──────────────────────────────────────────────────────── */}
      <div
        style={{
          flex: 1,
          display: "flex",
          overflow: "hidden",
          position: "relative",
          zIndex: 1,
        }}
      >
        {/* ── LEFT PANEL ──────────────────────────────────────────────── */}
        <div
          style={{
            width: "320px",
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            borderRight: "1px solid var(--border)",
            background: "var(--panel)",
            backdropFilter: "var(--blur)",
            overflow: "hidden",
          }}
        >
          {/* Credentials */}
          <div
            style={{ borderBottom: "1px solid var(--divider)", flexShrink: 0 }}
          >
            <button
              onClick={() => setCredOpen((o) => !o)}
              style={{
                width: "100%",
                padding: "14px 18px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "var(--text)",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "var(--panel-hover)")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                <Key size={13} color="var(--text-muted)" />
                <span style={{ fontSize: "12px", fontWeight: 600 }}>
                  Credentials
                </span>
                {saved && (
                  <span
                    style={{
                      fontSize: "10px",
                      color: "var(--success)",
                      display: "flex",
                      alignItems: "center",
                      gap: "3px",
                    }}
                  >
                    <CheckCircle size={9} /> saved
                  </span>
                )}
              </div>
              <ChevronDown
                size={13}
                color="var(--text-muted)"
                style={{
                  transform: credOpen ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 0.2s",
                }}
              />
            </button>

            {credOpen && (
              <div
                style={{
                  padding: "0 18px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <Input
                  label="Notion API Key"
                  icon={Key}
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="secret_..."
                  suffix={
                    <button
                      onClick={() => setShowKey((s) => !s)}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: "var(--text-muted)",
                        fontSize: "10px",
                        fontFamily: "var(--font-mono)",
                      }}
                    >
                      {showKey ? "hide" : "show"}
                    </button>
                  }
                />
                <Input
                  label="Page ID"
                  icon={Link}
                  value={pageId}
                  onChange={(e) => setPageId(e.target.value)}
                  placeholder="32-char page ID"
                  hint={notionPageUrl ? undefined : "Find in Notion page URL"}
                  suffix={
                    notionPageUrl && (
                      <a
                        href={notionPageUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="Open Notion page"
                        style={{
                          color: "var(--text-muted)",
                          display: "flex",
                          transition: "color 0.15s",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.color = "var(--accent)")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.color = "var(--text-muted)")
                        }
                      >
                        <ExternalLink size={12} />
                      </a>
                    )
                  }
                />
                <Input
                  label="Proxy Secret"
                  icon={Key}
                  type="password"
                  value={proxySecret}
                  onChange={(e) => setProxySecret(e.target.value)}
                  placeholder="optional, if hosted"
                />
                <a
                  href="https://www.notion.so/my-integrations"
                  target="_blank"
                  rel="noreferrer"
                  className="notion-link"
                  style={{ fontSize: "10.5px", marginTop: "2px" }}
                >
                  Get your API key from Notion integrations{" "}
                  <ExternalLink size={9} />
                </a>
              </div>
            )}
          </div>

          {/* Folder picker */}
          <div
            style={{
              padding: "16px 18px",
              borderBottom: "1px solid var(--divider)",
              flexShrink: 0,
            }}
          >
            <SectionLabel>Folder</SectionLabel>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "12px 14px",
                border: `1.5px dashed ${dragOver ? "var(--accent)" : "var(--input-border)"}`,
                borderRadius: "var(--radius-sm)",
                cursor: "pointer",
                background: dragOver
                  ? "rgba(99,102,241,0.05)"
                  : "var(--input-bg)",
                transition: "all 0.2s",
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
            >
              <div
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "9px",
                  background: fileTree.length
                    ? "rgba(245,158,11,0.1)"
                    : "var(--panel)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <FolderOpen
                  size={16}
                  style={{
                    color: fileTree.length ? "#f59e0b" : "var(--text-dim)",
                  }}
                />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: fileTree.length
                      ? "var(--text)"
                      : "var(--text-secondary)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {fileTree.length
                    ? `${totalFiles} files · ${fileTree.filter((n) => n.kind === "folder").length} folders`
                    : "Select Java folder"}
                </div>
                <div
                  style={{
                    fontSize: "10px",
                    color: "var(--text-muted)",
                    marginTop: "1px",
                  }}
                >
                  {fileTree.length ? "Click to change" : "Click or drag & drop"}
                </div>
              </div>
              <input
                ref={inputRef}
                type="file"
                webkitdirectory="true"
                directory="true"
                multiple
                style={{ display: "none" }}
                onChange={handleFolderInput}
              />
            </label>
          </div>

          {/* Progress */}
          {(syncing || done) && (
            <div
              style={{
                padding: "12px 18px",
                borderBottom: "1px solid var(--divider)",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "7px",
                }}
              >
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  Progress
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    fontFamily: "var(--font-mono)",
                    color: done ? "var(--success)" : "var(--warning)",
                  }}
                >
                  {doneFiles}/{totalFiles} · {progress}%
                </span>
              </div>
              <div
                style={{
                  height: "4px",
                  background: "var(--divider)",
                  borderRadius: "2px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${progress}%`,
                    background: done
                      ? "var(--success)"
                      : "var(--accent-gradient)",
                    transition: "width 0.4s ease",
                    borderRadius: "2px",
                  }}
                />
              </div>
            </div>
          )}

          {/* Spacer */}
          <div style={{ flex: 1 }} />

          {/* Keyboard hint */}
          <div
            style={{
              padding: "8px 18px",
              borderTop: "1px solid var(--divider)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "5px",
            }}
          >
            <kbd
              style={{
                fontSize: "10px",
                color: "var(--text-dim)",
                background: "var(--panel)",
                border: "1px solid var(--border)",
                borderRadius: "4px",
                padding: "1px 5px",
                fontFamily: "var(--font-mono)",
              }}
            >
              Ctrl
            </kbd>
            <span style={{ fontSize: "10px", color: "var(--text-dim)" }}>
              +
            </span>
            <kbd
              style={{
                fontSize: "10px",
                color: "var(--text-dim)",
                background: "var(--panel)",
                border: "1px solid var(--border)",
                borderRadius: "4px",
                padding: "1px 5px",
                fontFamily: "var(--font-mono)",
              }}
            >
              S
            </kbd>
            <span
              style={{
                fontSize: "10px",
                color: "var(--text-dim)",
                marginLeft: "4px",
              }}
            >
              to sync
            </span>
          </div>

          {/* Action buttons */}
          <div
            style={{
              padding: "14px 18px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              flexShrink: 0,
            }}
          >
            <button
              onClick={handleSync}
              disabled={syncing || !fileTree.length}
              style={{
                width: "100%",
                padding: "12px",
                background: done
                  ? "linear-gradient(135deg,#10b981,#059669)"
                  : syncing
                    ? "rgba(99,102,241,0.3)"
                    : "var(--accent-gradient)",
                color: "#fff",
                border: "none",
                borderRadius: "var(--radius-sm)",
                fontSize: "13px",
                fontWeight: 600,
                cursor: syncing || !fileTree.length ? "not-allowed" : "pointer",
                opacity: !fileTree.length && !syncing ? 0.4 : 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "7px",
                transition: "all 0.2s",
                letterSpacing: "-0.1px",
                boxShadow:
                  !fileTree.length || syncing
                    ? "none"
                    : done
                      ? "0 4px 16px rgba(16,185,129,0.3)"
                      : "0 4px 16px var(--accent-glow)",
              }}
            >
              {syncing ? (
                <>
                  <Loader size={13} className="spin" /> Syncing...
                </>
              ) : done ? (
                <>
                  <CheckCircle size={13} /> Synced!
                </>
              ) : (
                <>
                  <Play size={13} /> Sync to Notion
                </>
              )}
            </button>

            <div style={{ display: "flex", gap: "6px" }}>
              <button
                onClick={handleReset}
                disabled={syncing}
                style={{
                  flex: 1,
                  padding: "9px",
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-xs)",
                  color: "var(--text-secondary)",
                  fontSize: "12px",
                  cursor: syncing ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "5px",
                  transition: "all 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "var(--border-strong)";
                  e.currentTarget.style.color = "var(--text)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "var(--border)";
                  e.currentTarget.style.color = "var(--text-secondary)";
                }}
              >
                <RotateCcw size={11} /> Reset
              </button>
              <button
                onClick={clearTracker}
                disabled={syncing}
                style={{
                  flex: 1,
                  padding: "9px",
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-xs)",
                  color: "var(--text-secondary)",
                  fontSize: "12px",
                  cursor: syncing ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "5px",
                  transition: "all 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "rgba(239,68,68,0.4)";
                  e.currentTarget.style.color = "var(--error)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "var(--border)";
                  e.currentTarget.style.color = "var(--text-secondary)";
                }}
              >
                <Trash2 size={11} /> Clear Tracker
              </button>
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              padding: "10px 18px 14px",
              borderTop: "1px solid var(--divider)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <a
              href="https://notion.so"
              target="_blank"
              rel="noreferrer"
              className="notion-link"
            >
              Powered by Notion <ExternalLink size={8} />
            </a>
            <span style={{ fontSize: "10px", color: "var(--text-dim)" }}>
              v1.0.0
            </span>
          </div>
        </div>

        {/* ── RIGHT PANEL ─────────────────────────────────────────────── */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* File tree — top 55% */}
          <div
            style={{
              flex: "0 0 55%",
              display: "flex",
              flexDirection: "column",
              borderBottom: "1px solid var(--border)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "12px 18px 8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexShrink: 0,
                borderBottom: "1px solid var(--divider)",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                <FolderOpen size={13} color="var(--text-muted)" />
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "var(--text-muted)",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                  }}
                >
                  File Preview
                </span>
                {totalFiles > 0 && (
                  <span
                    style={{
                      fontSize: "10px",
                      fontFamily: "var(--font-mono)",
                      color: "var(--text-dim)",
                      background: "var(--panel)",
                      border: "1px solid var(--border)",
                      borderRadius: "10px",
                      padding: "1px 7px",
                    }}
                  >
                    {totalFiles} files
                  </span>
                )}
              </div>
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                {notionPageUrl && (
                  <a
                    href={notionPageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="notion-link"
                  >
                    Open in Notion <ExternalLink size={9} />
                  </a>
                )}
                {fileTree.length > 0 && (
                  <button
                    onClick={handleReset}
                    title="Clear files"
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--text-dim)",
                      padding: "2px",
                      display: "flex",
                      transition: "color 0.15s",
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.color = "var(--error)")
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.color = "var(--text-dim)")
                    }
                  >
                    <RefreshCw size={11} />
                  </button>
                )}
              </div>
            </div>
            <div style={{ flex: 1, overflowY: "auto" }}>
              <FileTree tree={fileTree} fileStatuses={fileStatuses} />
            </div>
          </div>

          {/* Log panel — bottom 45% */}
          <div
            style={{
              flex: "0 0 45%",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              background: "var(--log-bg)",
            }}
          >
            <div
              style={{
                padding: "10px 18px 8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexShrink: 0,
                borderBottom: "1px solid rgba(255,255,255,0.05)",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                <div
                  style={{
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    background: syncing
                      ? "var(--warning)"
                      : done
                        ? "var(--success)"
                        : "var(--log-muted)",
                    boxShadow: syncing
                      ? "0 0 6px var(--warning)"
                      : done
                        ? "0 0 6px var(--success)"
                        : "none",
                  }}
                  className={syncing ? "pulse" : ""}
                />
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#3a4060",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  Sync Log
                </span>
                {logs.length > 0 && (
                  <span
                    style={{
                      fontSize: "10px",
                      color: "#3a4060",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    {logs.length} entries
                  </span>
                )}
              </div>
              {logs.length > 0 && (
                <button
                  onClick={() => setLogs([])}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#3a4060",
                    fontSize: "10px",
                    fontFamily: "var(--font-mono)",
                    transition: "color 0.15s",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.color = "var(--log-text)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.color = "#3a4060")
                  }
                >
                  clear
                </button>
              )}
            </div>
            <div style={{ flex: 1, overflow: "hidden" }}>
              <LogPanel logs={logs} />
            </div>
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onDone={() => setToast(null)}
        />
      )}
    </div>
  );
}
