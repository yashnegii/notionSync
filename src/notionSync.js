const NOTION_VERSION = "2022-06-28";

// Use relative URL — works both locally (via vite proxy) and on Railway
function getProxyBase() {
  return window.location.origin + "/notion";
}

function chunkString(str, size = 1900) {
  const chunks = [];
  for (let i = 0; i < str.length; i += size) chunks.push(str.slice(i, i + size));
  return chunks;
}

async function notionRequest(apiKey, method, endpoint, body = null, proxySecret = "") {
  const res = await fetch(`${getProxyBase()}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Notion-Version": NOTION_VERSION,
      ...(proxySecret ? { "x-proxy-secret": proxySecret } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || JSON.stringify(data));
  return data;
}

async function appendBlocks(apiKey, parentId, children, proxySecret) {
  return notionRequest(apiKey, "PATCH", `/blocks/${parentId}/children`, { children }, proxySecret);
}

async function createBlock(apiKey, parentId, block, proxySecret) {
  const data = await appendBlocks(apiKey, parentId, [block], proxySecret);
  return data.results[0].id;
}

async function createBlockAfter(apiKey, parentId, block, afterId, proxySecret) {
  const body = { children: [block] };
  if (afterId) body.after = afterId;
  const data = await notionRequest(apiKey, "PATCH", `/blocks/${parentId}/children`, body, proxySecret);
  return data.results[0].id;
}

async function deleteBlock(apiKey, blockId, proxySecret) {
  await notionRequest(apiKey, "DELETE", `/blocks/${blockId}`, null, proxySecret);
}

async function blockExists(apiKey, blockId, proxySecret) {
  if (!blockId) return false;
  try {
    const res = await fetch(`${getProxyBase()}/blocks/${blockId}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Notion-Version": NOTION_VERSION,
        ...(proxySecret ? { "x-proxy-secret": proxySecret } : {}),
      },
    });
    const data = await res.json();
    if (!res.ok) return false;
    if (data.archived === true || data.in_trash === true) return false;
    return true;
  } catch { return false; }
}

async function findInsertAfterBlockId(apiKey, orderedIds, targetIndex, proxySecret) {
  for (let i = targetIndex - 1; i >= 0; i--) {
    const id = orderedIds[i];
    if (id && await blockExists(apiKey, id, proxySecret)) return id;
  }
  return null;
}

const calloutBlock  = (name) => ({ object: "block", type: "callout", callout: { icon: { type: "emoji", emoji: "📁" }, color: "gray_background", rich_text: [{ type: "text", text: { content: name }, annotations: { bold: true } }] } });
const folderToggle  = (name) => ({ object: "block", type: "toggle", toggle: { rich_text: [{ type: "text", text: { content: name }, annotations: { bold: true } }] } });
const fileToggle    = (name) => ({ object: "block", type: "toggle", toggle: { rich_text: [{ type: "text", text: { content: name }, annotations: { code: true } }] } });
const codeBlock     = (chunk) => ({ object: "block", type: "code", code: { language: "java", rich_text: [{ type: "text", text: { content: chunk } }] } });

async function uploadFileAt(apiKey, parentId, fileName, content, afterId, proxySecret) {
  const chunks = chunkString(content);
  const toggleId = await createBlockAfter(apiKey, parentId, fileToggle(fileName), afterId, proxySecret);
  for (const chunk of chunks) {
    await appendBlocks(apiKey, toggleId, [codeBlock(chunk)], proxySecret);
  }
  return toggleId;
}

export async function syncToNotion({ apiKey, pageId, fileTree, tracker, onLog, onFileStatus, proxySecret = "" }) {
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!tracker.__folderOrder__) tracker.__folderOrder__ = [];

  async function syncContents(items, parentToggleId, trackerNode) {
    if (!trackerNode.files)       trackerNode.files       = {};
    if (!trackerNode.subFolders)  trackerNode.subFolders  = {};
    if (!trackerNode.fileOrder)   trackerNode.fileOrder   = [];
    if (!trackerNode.folderOrder) trackerNode.folderOrder = [];

    const files   = items.filter((i) => i.kind === "file");
    const folders = items.filter((i) => i.kind === "folder");

    for (let i = 0; i < files.length; i++) {
      const file         = files[i];
      const lastModified = file.lastModified;
      const tracked      = trackerNode.files[file.name];
      const exists       = await blockExists(apiKey, tracked?.notionToggleId, proxySecret);
      await delay(150);

      const isModified = tracked && tracked.lastModified !== lastModified;
      const isDeleted  = tracked && !exists;
      const isNew      = !tracked;

      if (!trackerNode.fileOrder.includes(file.name)) trackerNode.fileOrder.splice(i, 0, file.name);

      if (exists && !isModified) {
        onLog(`⏭️  Skipped (unchanged): ${file.name}`, "muted");
        onFileStatus(file.path, "skipped");
        continue;
      }

      const orderedIds = trackerNode.fileOrder.map((n) => trackerNode.files[n]?.notionToggleId || null);
      const afterId    = await findInsertAfterBlockId(apiKey, orderedIds, trackerNode.fileOrder.indexOf(file.name), proxySecret);
      await delay(150);

      if (isModified && exists) {
        onLog(`🔄 Replacing: ${file.name}`, "warning");
        onFileStatus(file.path, "uploading");
        try { await deleteBlock(apiKey, tracked.notionToggleId, proxySecret); await delay(200); } catch {}
      } else if (isDeleted) {
        onLog(`🔁 Restoring: ${file.name}`, "info");
        onFileStatus(file.path, "uploading");
      } else {
        onLog(`🆕 Uploading: ${file.name}`, "info");
        onFileStatus(file.path, "uploading");
      }

      const toggleId = await uploadFileAt(apiKey, parentToggleId, file.name, file.content, afterId, proxySecret);
      trackerNode.files[file.name] = { notionToggleId: toggleId, lastModified };
      onLog(`✅ Done: ${file.name}`, "success");
      onFileStatus(file.path, "done");
      await delay(300);
    }

    for (let i = 0; i < folders.length; i++) {
      const folder     = folders[i];
      const trackedSub = trackerNode.subFolders[folder.name];
      const subExists  = await blockExists(apiKey, trackedSub?.notionToggleId, proxySecret);
      await delay(150);

      if (!trackerNode.folderOrder.includes(folder.name)) trackerNode.folderOrder.splice(i, 0, folder.name);

      if (trackedSub && subExists) {
        onLog(`📂 Scanning: ${folder.name}`, "info");
        await syncContents(folder.children, trackedSub.notionToggleId, trackedSub);
      } else {
        const orderedIds = trackerNode.folderOrder.map((n) => trackerNode.subFolders[n]?.notionToggleId || null);
        const afterId    = await findInsertAfterBlockId(apiKey, orderedIds, trackerNode.folderOrder.indexOf(folder.name), proxySecret);
        await delay(150);
        onLog(`📂 New subfolder: ${folder.name}`, "info");
        const subId = await createBlockAfter(apiKey, parentToggleId, folderToggle(folder.name), afterId, proxySecret);
        await delay(200);
        trackerNode.subFolders[folder.name] = { notionToggleId: subId, files: {}, subFolders: {}, fileOrder: [], folderOrder: [] };
        await syncContents(folder.children, subId, trackerNode.subFolders[folder.name]);
      }
    }
  }

  const rootFiles  = fileTree.filter((i) => i.kind === "file");
  const topFolders = fileTree.filter((i) => i.kind === "folder");

  if (rootFiles.length > 0) {
    if (!tracker.__root__) tracker.__root__ = { files: {}, fileOrder: [] };
    onLog("📄 Processing root files...", "info");
    await syncContents(rootFiles, pageId, tracker.__root__);
  }

  for (let i = 0; i < topFolders.length; i++) {
    const folder  = topFolders[i];
    const tracked = tracker[folder.name];
    onLog(`\n📁 Folder: ${folder.name}`, "info");

    if (!tracker.__folderOrder__.includes(folder.name)) tracker.__folderOrder__.splice(i, 0, folder.name);

    const calloutExists      = await blockExists(apiKey, tracked?.notionCalloutId, proxySecret);
    await delay(150);
    const folderToggleExists = calloutExists && await blockExists(apiKey, tracked?.notionFolderToggleId, proxySecret);
    await delay(150);

    if (!tracked || !calloutExists) {
      const orderedIds = tracker.__folderOrder__.map((n) => tracker[n]?.notionCalloutId || null);
      const afterId    = await findInsertAfterBlockId(apiKey, orderedIds, tracker.__folderOrder__.indexOf(folder.name), proxySecret);
      await delay(150);
      onLog(`  📦 Creating callout: ${folder.name}`, "info");
      const calloutId      = await createBlockAfter(apiKey, pageId, calloutBlock(folder.name), afterId, proxySecret);
      await delay(200);
      const folderToggleId = await createBlock(apiKey, calloutId, folderToggle(folder.name), proxySecret);
      await delay(200);
      tracker[folder.name] = { notionCalloutId: calloutId, notionFolderToggleId: folderToggleId, files: {}, subFolders: {}, fileOrder: [], folderOrder: [] };
    } else if (!folderToggleExists) {
      onLog(`  🔁 Folder toggle missing — recreating...`, "warning");
      const fid = await createBlock(apiKey, tracked.notionCalloutId, folderToggle(folder.name), proxySecret);
      await delay(200);
      tracker[folder.name].notionFolderToggleId = fid;
      tracker[folder.name].files = {}; tracker[folder.name].subFolders = {};
      tracker[folder.name].fileOrder = []; tracker[folder.name].folderOrder = [];
    } else {
      onLog(`  ♻️  Existing callout found`, "muted");
    }

    await syncContents(folder.children, tracker[folder.name].notionFolderToggleId, tracker[folder.name]);
    onLog(`  ✅ Done: ${folder.name}`, "success");
  }

  return tracker;
}

export async function buildFileTreeFromInput(fileList) {
  const tree = {};
  for (const file of fileList) {
    if (!file.name.endsWith(".java")) continue;
    const parts = file.webkitRelativePath.split("/");
    let node = tree;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!node[part]) node[part] = { __files__: [] };
      node = node[part];
    }
    const content = await file.text();
    node.__files__ = node.__files__ || [];
    node.__files__.push({ kind: "file", name: file.name, path: "/" + file.webkitRelativePath, content, lastModified: file.lastModified.toString() });
  }

  function toArray(node, name = "", isRoot = true) {
    const files   = node.__files__ || [];
    const folders = Object.keys(node).filter((k) => k !== "__files__").map((k) => toArray(node[k], k, false));
    if (isRoot) return [...files, ...folders];
    return { kind: "folder", name, path: "/" + name, children: [...files, ...folders] };
  }
  return toArray(tree);
}
