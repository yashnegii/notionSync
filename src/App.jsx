import { useState, useEffect, useCallback } from "react";
import { Moon, Sun, FolderOpen, Play, RotateCcw, Key, Link, CheckCircle, AlertCircle, Loader, Trash2 } from "lucide-react";
import FileTree from "./components/FileTree.jsx";
import LogPanel from "./components/LogPanel.jsx";
import { syncToNotion, buildFileTreeFromInput } from "./notionSync.js";

const LS_KEYS = { apiKey: "nfs_apiKey", pageId: "nfs_pageId", theme: "nfs_theme", proxySecret: "nfs_proxySecret" };
function getTrackerKey(pageId) { return `nfs_tracker_${pageId}`; }
function loadTracker(pageId) {
  try { const r = localStorage.getItem(getTrackerKey(pageId)); return r ? JSON.parse(r) : {}; }
  catch { return {}; }
}
function saveTracker(pageId, tracker) {
  localStorage.setItem(getTrackerKey(pageId), JSON.stringify(tracker));
}

function GlassInput({ label, icon: Icon, type = "text", value, onChange, placeholder, extra }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <label style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.08em", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "5px" }}>
        {Icon && <Icon size={10} />}{label}
      </label>
      <div style={{ position: "relative" }}>
        <input
          type={type} value={value} onChange={onChange} placeholder={placeholder}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={{
            width: "100%", padding: "11px 14px",
            paddingRight: extra ? "52px" : "14px",
            background: "var(--input-bg)",
            backdropFilter: "blur(12px)",
            border: `1px solid ${focused ? "var(--input-focus)" : "var(--input-border)"}`,
            borderRadius: "var(--radius-xs)",
            color: "var(--text)", fontSize: "13px",
            fontFamily: "var(--font-mono)",
            outline: "none",
            transition: "border-color 0.2s, box-shadow 0.2s",
            boxShadow: focused ? "0 0 0 3px rgba(100,130,255,0.12)" : "none",
          }}
        />
        {extra && (
          <div style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)" }}>
            {extra}
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [theme, setTheme]           = useState(() => localStorage.getItem(LS_KEYS.theme) || "dark");
  const [apiKey, setApiKey]         = useState(() => localStorage.getItem(LS_KEYS.apiKey) || "");
  const [pageId, setPageId]         = useState(() => localStorage.getItem(LS_KEYS.pageId) || "");
  const [proxySecret, setProxySecret] = useState(() => localStorage.getItem(LS_KEYS.proxySecret) || "");
  const [showKey, setShowKey]       = useState(false);
  const [fileTree, setFileTree]     = useState([]);
  const [fileStatuses, setFileStatuses] = useState({});
  const [logs, setLogs]             = useState([]);
  const [syncing, setSyncing]       = useState(false);
  const [done, setDone]             = useState(false);
  const [dragOver, setDragOver]     = useState(false);
  const [saved, setSaved]           = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(LS_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(LS_KEYS.apiKey, apiKey);
    localStorage.setItem(LS_KEYS.proxySecret, proxySecret);
    localStorage.setItem(LS_KEYS.pageId, pageId);
    if (apiKey || pageId) {
      setSaved(true);
      const t = setTimeout(() => setSaved(false), 1800);
      return () => clearTimeout(t);
    }
  }, [apiKey, pageId]);

  const addLog = useCallback((text, type = "default") => setLogs((p) => [...p, { text, type }]), []);
  const setFileStatus = useCallback((path, status) => setFileStatuses((p) => ({ ...p, [path]: status })), []);

  function countFiles(tree) {
    let c = 0;
    for (const n of tree) { if (n.kind === "file") c++; else c += countFiles(n.children); }
    return c;
  }

  async function handleFolderInput(e) {
    const files = e.target.files;
    if (!files?.length) return;
    setDone(false); setLogs([]); setFileStatuses({});
    const tree = await buildFileTreeFromInput(files);
    setFileTree(tree);
    addLog(`📂 Loaded ${countFiles(tree)} Java file(s)`, "info");
  }

  async function handleSync() {
    if (!apiKey.trim()) { addLog("❌ API key is required", "error"); return; }
    if (!pageId.trim()) { addLog("❌ Page ID is required", "error"); return; }
    if (!fileTree.length) { addLog("❌ No folder selected", "error"); return; }
    setSyncing(true); setDone(false); setLogs([]); setFileStatuses({});
    const tracker = loadTracker(pageId.trim());
    try {
      addLog("🚀 Starting sync...", "info");
      const updated = await syncToNotion({ apiKey: apiKey.trim(), pageId: pageId.trim(), fileTree, tracker, onLog: addLog, onFileStatus: setFileStatus });
      saveTracker(pageId.trim(), updated);
      addLog("🎉 Sync complete!", "success");
      setDone(true);
    } catch (err) {
      addLog(`❌ Error: ${err.message}`, "error");
    } finally { setSyncing(false); }
  }

  function handleReset() { setFileTree([]); setFileStatuses({}); setLogs([]); setDone(false); }

  function clearTracker() {
    if (!pageId.trim()) { addLog("❌ Enter Page ID first", "error"); return; }
    localStorage.removeItem(getTrackerKey(pageId.trim()));
    addLog("🗑️  Tracker cleared — next sync re-uploads everything", "warning");
  }

  const totalFiles = countFiles(fileTree);
  const doneFiles  = Object.values(fileStatuses).filter((s) => s === "done" || s === "skipped").length;
  const progress   = totalFiles > 0 ? Math.round((doneFiles / totalFiles) * 100) : 0;

  return (
    <div style={{ position: "relative", zIndex: 1, minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 16px 60px" }}>

      {/* Extra orb */}
      <div style={{ position: "fixed", top: "40%", left: "60%", width: "300px", height: "300px", borderRadius: "50%", background: "var(--orb3)", filter: "blur(80px)", pointerEvents: "none", zIndex: 0, animation: "floatOrb 10s ease-in-out infinite alternate-reverse" }} />

      {/* Header */}
      <div style={{ width: "100%", maxWidth: "680px", display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "36px" }}>
        <div>
          <div style={{ fontSize: "28px", fontWeight: 700, letterSpacing: "-0.8px", lineHeight: 1.1, color: "var(--text)" }}>
            Notion Sync
          </div>
          <div style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "5px", fontWeight: 400 }}>
            Java folders → Notion toggle blocks
          </div>
        </div>
        <button
          onClick={() => setTheme(t => t === "dark" ? "light" : "dark")}
          className="glass"
          style={{ borderRadius: "50px", padding: "8px 14px", cursor: "pointer", color: "var(--text)", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 500, border: "1px solid var(--glass-border)" }}
        >
          {theme === "dark" ? <><Sun size={13} /> Light</> : <><Moon size={13} /> Dark</>}
        </button>
      </div>

      {/* Main glass card */}
      <div className="glass" style={{ width: "100%", maxWidth: "680px", borderRadius: "24px", overflow: "hidden", boxShadow: "var(--glass-shadow-lg)" }}>

        {/* Credentials section */}
        <div style={{ padding: "28px 28px 24px", borderBottom: "1px solid var(--divider)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "18px" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
              Credentials
            </span>
            <span style={{ fontSize: "11px", color: "var(--success)", opacity: saved ? 1 : 0, transition: "opacity 0.3s", display: "flex", alignItems: "center", gap: "4px" }}>
              <CheckCircle size={11} /> Saved
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
            <GlassInput
              label="API Key" icon={Key}
              type={showKey ? "text" : "password"}
              value={apiKey} onChange={(e) => setApiKey(e.target.value)}
              placeholder="secret_..."
              extra={
                <button onClick={() => setShowKey(s => !s)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: "10px", fontFamily: "var(--font-mono)", fontWeight: 500, padding: "2px 4px" }}>
                  {showKey ? "hide" : "show"}
                </button>
              }
            />
            <GlassInput
              label="Page ID" icon={Link}
              value={pageId} onChange={(e) => setPageId(e.target.value)}
              placeholder="32-char page ID"
            />
          </div>
          <div style={{ marginTop: "14px" }}>
            <GlassInput
              label="Proxy Secret" icon={Key}
              type="password"
              value={proxySecret} onChange={(e) => setProxySecret(e.target.value)}
              placeholder="your Railway PROXY_SECRET value"
            />
          </div>
        </div>

        {/* Folder picker */}
        <div style={{ padding: "24px 28px", borderBottom: "1px solid var(--divider)" }}>
          <label
            style={{
              display: "flex", alignItems: "center", justifyContent: "center",
              flexDirection: "column", gap: "10px",
              padding: "28px 20px",
              border: `1.5px dashed ${dragOver ? "var(--accent-solid)" : "var(--input-border)"}`,
              borderRadius: "var(--radius-sm)",
              cursor: "pointer",
              background: dragOver ? "rgba(102,126,234,0.06)" : "var(--input-bg)",
              backdropFilter: "blur(8px)",
              transition: "all 0.2s",
            }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
          >
            <div style={{
              width: "44px", height: "44px", borderRadius: "12px",
              background: fileTree.length > 0 ? "rgba(255,159,10,0.12)" : "rgba(150,160,200,0.1)",
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "background 0.2s",
            }}>
              <FolderOpen size={22} style={{ color: fileTree.length > 0 ? "#ff9f0a" : "var(--text-dim)" }} />
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "14px", fontWeight: 500, color: fileTree.length > 0 ? "var(--text)" : "var(--text-secondary)" }}>
                {fileTree.length > 0 ? `${totalFiles} Java file(s) ready` : "Select your Java folder"}
              </div>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "3px" }}>
                {fileTree.length > 0 ? "Click to change folder" : "Click to browse or drag & drop"}
              </div>
            </div>
            <input type="file" webkitdirectory="true" directory="true" multiple style={{ display: "none" }} onChange={handleFolderInput} />
          </label>
        </div>

        {/* File tree preview */}
        {fileTree.length > 0 && (
          <div style={{ borderBottom: "1px solid var(--divider)" }}>
            <div style={{ padding: "14px 28px 6px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                File Preview
              </span>
              {syncing && (
                <span style={{ fontSize: "11px", color: "var(--warning)", fontFamily: "var(--font-mono)", display: "flex", alignItems: "center", gap: "5px" }}>
                  <span className="spin" style={{ display: "inline-block" }}>⟳</span>
                  {doneFiles}/{totalFiles}
                </span>
              )}
            </div>
            <div style={{ maxHeight: "240px", overflowY: "auto" }}>
              <FileTree tree={fileTree} fileStatuses={fileStatuses} />
            </div>
            {/* Progress bar */}
            {syncing && (
              <div style={{ padding: "0 28px 14px" }}>
                <div style={{ height: "3px", background: "var(--divider)", borderRadius: "2px", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${progress}%`, background: "linear-gradient(90deg, #667eea, #764ba2)", transition: "width 0.4s ease", borderRadius: "2px" }} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Log panel */}
        <div style={{ padding: "20px 28px" }}>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: "10px" }}>
            Sync Log
          </div>
          <LogPanel logs={logs} />
        </div>

        {/* Actions */}
        <div style={{ padding: "0 28px 28px", display: "flex", gap: "10px", flexWrap: "wrap" }}>

          {/* Primary sync button */}
          <button
            onClick={handleSync}
            disabled={syncing || !fileTree.length}
            style={{
              flex: 1, minWidth: "140px",
              padding: "13px 20px",
              background: done
                ? "linear-gradient(135deg, #30d158, #25a244)"
                : syncing
                  ? "rgba(102,126,234,0.3)"
                  : "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
              color: "#fff",
              border: "none", borderRadius: "var(--radius-sm)",
              fontSize: "14px", fontWeight: 600,
              cursor: syncing || !fileTree.length ? "not-allowed" : "pointer",
              opacity: !fileTree.length && !syncing ? 0.45 : 1,
              display: "flex", alignItems: "center", justifyContent: "center", gap: "8px",
              transition: "all 0.2s",
              boxShadow: done ? "0 4px 20px rgba(48,209,88,0.3)" : syncing ? "none" : "0 4px 20px rgba(102,126,234,0.35)",
              letterSpacing: "-0.1px",
            }}
          >
            {syncing
              ? <><Loader size={14} className="spin" /> Syncing...</>
              : done
                ? <><CheckCircle size={14} /> All Synced!</>
                : <><Play size={14} /> Sync to Notion</>
            }
          </button>

          {/* Reset */}
          <button
            onClick={handleReset} disabled={syncing}
            className="glass"
            style={{
              padding: "13px 16px",
              color: "var(--text-secondary)",
              borderRadius: "var(--radius-sm)",
              fontSize: "13px", fontWeight: 500,
              cursor: syncing ? "not-allowed" : "pointer",
              display: "flex", alignItems: "center", gap: "6px",
              opacity: syncing ? 0.5 : 1,
              border: "1px solid var(--glass-border)",
            }}
          >
            <RotateCcw size={13} /> Reset
          </button>

          {/* Clear tracker */}
          <button
            onClick={clearTracker} disabled={syncing}
            className="glass"
            style={{
              padding: "13px 16px",
              color: "var(--text-muted)",
              borderRadius: "var(--radius-sm)",
              fontSize: "13px", fontWeight: 500,
              cursor: syncing ? "not-allowed" : "pointer",
              display: "flex", alignItems: "center", gap: "6px",
              opacity: syncing ? 0.5 : 1,
              border: "1px solid var(--glass-border)",
              transition: "color 0.15s, border-color 0.15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--error)"; e.currentTarget.style.borderColor = "rgba(255,69,58,0.4)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.borderColor = "var(--glass-border)"; }}
          >
            <Trash2 size={13} /> Clear Tracker
          </button>
        </div>
      </div>

      {/* Footer */}
      <div style={{ marginTop: "24px", fontSize: "11px", color: "var(--text-dim)", textAlign: "center", letterSpacing: "0.02em" }}>
        Credentials & tracker saved in browser · Each page has its own tracker
      </div>
    </div>
  );
}
