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
  ArrowRight,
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

function extractNotionPageId(input) {
  if (!input) return "";
  const trimmed = input.trim();

  // If it's a URL
  if (trimmed.includes("notion.so") || trimmed.includes("notion.site")) {
    // 1. Try to find the page ID in the query parameters (e.g., p=32charPageId or p=UUID)
    try {
      const url = new URL(trimmed);
      const pParam = url.searchParams.get("p");
      if (pParam) {
        const uuidRegex = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
        if (uuidRegex.test(pParam)) {
          return pParam;
        }
      }
    } catch (e) {
      const pRegex = /[?&]p=([0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12})/i;
      const pMatch = trimmed.match(pRegex);
      if (pMatch) {
        return pMatch[1];
      }
    }

    // 2. Otherwise, look at the last path segment (strip query parameters and hash fragments first)
    const cleanPath = trimmed.split(/[?#]/)[0];
    const parts = cleanPath.split("/");
    const lastSegment = parts[parts.length - 1];

    const uuidRegex = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/i;
    const match = lastSegment.match(uuidRegex);
    if (match) {
      return match[0];
    }
  }

  // If not a URL or couldn't find in URL structure, search for a UUID or 32-hex string globally in the input
  const uuidRegexGlobal = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/i;
  const matchGlobal = trimmed.match(uuidRegexGlobal);
  if (matchGlobal) {
    return matchGlobal[0];
  }

  return trimmed;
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
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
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
          className="modern-input"
          style={{
            paddingRight: suffix ? "48px" : "12px",
          }}
        />
        {suffix && (
          <div
            style={{
              position: "absolute",
              right: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              display: "flex",
              alignItems: "center",
            }}
          >
            {suffix}
          </div>
        )}
      </div>
      {hint && (
        <div style={{ fontSize: "10px", color: "var(--text-muted)", opacity: 0.8 }}>{hint}</div>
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
    () => localStorage.getItem(LS.theme) || "dark",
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
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 24px",
          height: "60px",
          margin: "16px 24px 0 24px",
          border: "2px solid var(--border)",
          borderRadius: "50px",
          background: "var(--panel)",
          boxShadow: "var(--shadow-sm)",
          flexShrink: 0,
        }}
      >
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              background: "var(--accent-2)",
              border: "2px solid var(--border)",
              borderRadius: "20px",
              padding: "4px 14px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "2px 2px 0px #000000",
            }}
          >
            <span
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 900,
                fontSize: "14px",
                color: "#000000",
                textTransform: "uppercase",
                letterSpacing: "-0.02em",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              <RefreshCw size={13} color="#000000" className={syncing ? "spin" : ""} style={{ animationDuration: "3s" }} />
              NotionSync
            </span>
          </div>
          <span
            style={{
              fontSize: "10px",
              fontWeight: 800,
              color: "var(--text-muted)",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              display: "none",
            }}
          >
            Java Sync Engine
          </span>
        </div>

        {/* Center — status */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "var(--panel)",
              border: "2px solid var(--border)",
              borderRadius: "20px",
              padding: "4px 12px",
              fontSize: "11px",
              fontWeight: 700,
              color: isConnected ? "var(--success)" : "var(--text-muted)",
            }}
          >
            <div
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "50%",
                background: isConnected ? "var(--success)" : "var(--text-dim)",
              }}
            />
            {isConnected ? "API CONNECTED" : "NOT CONFIGURED"}
          </div>
          {syncing && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: "var(--accent-2)",
                border: "2px solid var(--border)",
                borderRadius: "20px",
                padding: "4px 12px",
                fontSize: "11px",
                fontWeight: 700,
                color: "#000000",
              }}
            >
              <Loader size={10} className="spin" /> SYNCING {progress}%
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
                background: "var(--accent-2)",
                border: "2px solid var(--border)",
                borderRadius: "20px",
                padding: "4px 12px",
                fontSize: "11px",
                fontWeight: 700,
                color: "#000000",
                textDecoration: "none",
                transition: "transform 0.15s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.03)")}
              onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
            >
              <CheckCircle size={10} /> VIEW IN NOTION <ExternalLink size={9} />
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
            style={{ fontWeight: 700, fontSize: "11px", textTransform: "uppercase" }}
          >
            Notion API
          </a>
          <a
            href="https://notion.so"
            target="_blank"
            rel="noreferrer"
            className="notion-link"
            style={{ fontWeight: 700, fontSize: "11px", textTransform: "uppercase" }}
          >
            notion.so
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
              border: "2px solid var(--border)",
              borderRadius: "50%",
              width: "32px",
              height: "32px",
              cursor: "pointer",
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "2px 2px 0px var(--border)",
            }}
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
          gap: "24px",
          padding: "24px",
          maxWidth: "1440px",
          width: "100%",
          margin: "0 auto",
          overflow: "hidden",
          position: "relative",
          zIndex: 1,
        }}
      >
        {/* ── LEFT PANEL ──────────────────────────────────────────────── */}
        <div
          className="dashboard-card"
          style={{
            width: "340px",
            flexShrink: 0,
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
                  onChange={(e) => setPageId(extractNotionPageId(e.target.value))}
                  placeholder="32-char page ID or Notion link"
                  hint={notionPageUrl ? undefined : "Paste page URL or the 32-char ID"}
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
              className={`dropzone ${dragOver ? "active" : ""}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "14px 16px",
                borderRadius: "var(--radius-md)",
                cursor: "pointer",
                background: fileTree.length ? "rgba(0, 242, 254, 0.02)" : "var(--input-bg)",
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={() => setDragOver(false)}
            >
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: fileTree.length
                    ? "rgba(0, 242, 254, 0.1)"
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
                    color: fileTree.length ? "var(--accent)" : "var(--text-muted)",
                  }}
                />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "12.5px",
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
                    marginTop: "2px",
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
                padding: "12px 24px",
                background: syncing
                  ? "var(--text-dim)"
                  : "var(--accent)",
                color: "var(--accent-fg)",
                border: "2px solid var(--border)",
                borderRadius: "50px",
                fontSize: "12px",
                fontWeight: 900,
                cursor: syncing || !fileTree.length ? "not-allowed" : "pointer",
                opacity: !fileTree.length && !syncing ? 0.5 : 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                transition: "all 0.15s",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                boxShadow: syncing || !fileTree.length ? "none" : "3px 3px 0px var(--border)",
              }}
              onMouseEnter={(e) => {
                if (!syncing && fileTree.length) {
                  e.currentTarget.style.transform = "translate(-2px, -2px)";
                  e.currentTarget.style.boxShadow = "5px 5px 0px var(--border)";
                }
              }}
              onMouseLeave={(e) => {
                if (!syncing && fileTree.length) {
                  e.currentTarget.style.transform = "translate(0, 0)";
                  e.currentTarget.style.boxShadow = "3px 3px 0px var(--border)";
                }
              }}
            >
              {syncing ? (
                <>
                  <Loader size={12} className="spin" /> SYNCING...
                </>
              ) : done ? (
                "SYNC COMPLETED ✓"
              ) : (
                <>
                  SYNC CODEBASE <ArrowRight size={12} />
                </>
              )}
            </button>

            <div style={{ display: "flex", gap: "8px" }}>
              <button
                onClick={handleReset}
                disabled={syncing}
                style={{
                  flex: 1,
                  padding: "9px",
                  background: "var(--panel)",
                  border: "2px solid var(--border)",
                  borderRadius: "50px",
                  color: "var(--text)",
                  fontSize: "11px",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  cursor: syncing ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "5px",
                  transition: "all 0.15s",
                  boxShadow: syncing ? "none" : "2px 2px 0px var(--border)",
                }}
                onMouseEnter={(e) => {
                  if (!syncing) {
                    e.currentTarget.style.transform = "translate(-1px, -1px)";
                    e.currentTarget.style.boxShadow = "3px 3px 0px var(--border)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!syncing) {
                    e.currentTarget.style.transform = "translate(0, 0)";
                    e.currentTarget.style.boxShadow = "2px 2px 0px var(--border)";
                  }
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
                  border: "2px solid var(--border)",
                  borderRadius: "50px",
                  color: "var(--text)",
                  fontSize: "11px",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  cursor: syncing ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "5px",
                  transition: "all 0.15s",
                  boxShadow: syncing ? "none" : "2px 2px 0px var(--border)",
                }}
                onMouseEnter={(e) => {
                  if (!syncing) {
                    e.currentTarget.style.transform = "translate(-1px, -1px)";
                    e.currentTarget.style.boxShadow = "3px 3px 0px var(--border)";
                    e.currentTarget.style.color = "var(--error)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!syncing) {
                    e.currentTarget.style.transform = "translate(0, 0)";
                    e.currentTarget.style.boxShadow = "2px 2px 0px var(--border)";
                    e.currentTarget.style.color = "var(--text)";
                  }
                }}
              >
                <Trash2 size={11} /> Clear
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
          className="dashboard-card"
          style={{
            flex: 1,
          }}
        >
          {/* File tree — top 55% */}
          <div
            style={{
              flex: "0 0 55%",
              display: "flex",
              flexDirection: "column",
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
              padding: "0 20px 20px",
            }}
          >
            <div
              className="glass"
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                borderRadius: "var(--radius-md)",
                background: "var(--log-bg)",
                border: "1px solid rgba(255,255,255,0.05)",
                boxShadow: "inset 0 4px 20px rgba(0,0,0,0.5)",
              }}
            >
              {/* Terminal Header */}
              <div className="terminal-header">
                <div className="terminal-dots">
                  <div className="terminal-dot red" />
                  <div className="terminal-dot yellow" />
                  <div className="terminal-dot green" />
                </div>
                <div
                  style={{
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    background: syncing
                      ? "var(--warning)"
                      : done
                        ? "var(--success)"
                        : "var(--text-muted)",
                    boxShadow: syncing
                      ? "0 0 6px var(--warning)"
                      : done
                        ? "0 0 6px var(--success)"
                        : "none",
                    marginRight: "4px",
                  }}
                  className={syncing ? "pulse" : ""}
                />
                <span
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 700,
                    color: "var(--text-muted)",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  Sync Console
                </span>
                {logs.length > 0 && (
                  <span
                    style={{
                      fontSize: "10px",
                      color: "var(--text-muted)",
                      fontFamily: "var(--font-mono)",
                      marginLeft: "10px",
                      opacity: 0.7,
                    }}
                  >
                    ({logs.length} entries)
                  </span>
                )}
                {logs.length > 0 && (
                  <button
                    onClick={() => setLogs([])}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--text-muted)",
                      fontSize: "10.5px",
                      fontFamily: "var(--font-mono)",
                      marginLeft: "auto",
                      opacity: 0.8,
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "var(--error)")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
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
