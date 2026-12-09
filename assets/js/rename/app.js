/**
 * 批量重命名工具入口：状态管理、文件来源、预览渲染与交互事件。
 */

import { RULE_ORDER, RULE_TITLES, createRule, planNames } from "./rules.js";
import { renderRuleList } from "./rules-ui.js";
import { renderFileTable } from "./table.js";
import {
  supportsFSA,
  pickDirectory,
  scanDirectory,
} from "./fsa.js";
import { runFolder, undoLast, downloadZip } from "./execute.js";
import { askConfirm, showAlert, toast } from "./dialog.js";

const $ = (id) => document.getElementById(id);

const els = {
  compat: $("compat"),
  pickFolder: $("pick-folder"),
  pickFiles: $("pick-files"),
  pickDir: $("pick-dir"),
  pattern: $("pattern"),
  recursive: $("recursive"),
  sourceBar: $("source-bar"),
  sourceName: $("source-name"),
  sourceMode: $("source-mode"),
  fileCount: $("file-count"),
  fileTable: $("file-table"),
  fileBody: $("file-body"),
  emptyState: $("empty-state"),
  emptyTitle: $("empty-title"),
  emptySub: document.querySelector(".empty-sub"),
  tableWrap: $("table-wrap"),
  selectAll: $("select-all"),
  selectNone: $("select-none"),
  ruleList: $("rule-list"),
  ruleType: $("rule-type"),
  addRule: $("add-rule"),
  summary: $("summary"),
  undo: $("undo"),
  run: $("run"),
  modeHint: $("mode-hint"),
  fileInput: $("file-input"),
  dirInput: $("dir-input"),
};

const state = {
  source: "none", // none | folder | files
  rootHandle: null,
  rootName: "",
  records: [],
  rows: new Map(),
  namesByFolder: new Map(),
  rules: [],
  saveMode: "rename",
  lastUndo: null,
  busy: false,
  nextId: 1,
};

let previewTimer = null;
let reloadTimer = null;

/* ------------------------------------------------------------ 预览渲染 */

function scheduleRefresh() {
  if (previewTimer) clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    previewTimer = null;
    refresh();
  }, 120);
}

function refresh() {
  const exists =
    state.source === "folder"
      ? (folderKey, name) => state.namesByFolder.get(folderKey)?.has(name.toLowerCase()) ?? false
      : null;

  state.rows = planNames(state.records, state.rules, {
    exists,
    allowPermutation: state.source === "folder" && state.saveMode === "rename",
  });

  renderFileTable(els.fileBody, state.records, state.rows, {
    onToggle: refresh,
    onManualName: (record, value) => {
      record.manualName = value;
      refresh();
    },
  });

  const total = state.records.length;
  const hasFiles = total > 0;
  const checked = state.records.filter((record) => record.checked).length;

  let actionable = 0;
  let conflicts = 0;
  for (const record of state.records) {
    if (!record.checked) continue;
    const row = state.rows.get(record.id);
    if (!row) continue;
    if (row.status === "ok") actionable += 1;
    else if (row.status === "error") conflicts += 1;
  }

  els.emptyState.hidden = hasFiles;
  els.fileTable.hidden = !hasFiles;
  els.tableWrap.style.overflowY = hasFiles ? "auto" : "hidden";
  els.fileCount.textContent = hasFiles
    ? `共 ${total} 个文件 · 已选 ${checked} 个`
    : "尚未添加文件";

  let summaryText;
  if (!hasFiles) summaryText = "请先添加文件";
  else if (!actionable && !conflicts) summaryText = "没有需要改名的文件";
  else {
    summaryText = `将处理 ${actionable} 个文件`;
    if (conflicts) summaryText += `，${conflicts} 个冲突将被跳过`;
  }
  els.summary.textContent = summaryText;
  els.summary.classList.toggle("has-error", conflicts > 0);

  const isFolder = state.source === "folder";
  const isFiles = state.source === "files";
  els.run.textContent = isFiles
    ? "打包下载 ZIP"
    : state.saveMode === "copy"
      ? "创建副本"
      : "开始重命名";
  els.run.disabled = state.busy || actionable === 0;

  els.undo.hidden = !state.lastUndo;
  els.undo.disabled = state.busy;

  document.querySelectorAll('input[name="save-mode"]').forEach((input) => {
    input.disabled = state.busy || !isFolder;
    input.checked = input.value === state.saveMode;
  });

  if (state.busy) els.modeHint.textContent = "处理中，请稍候…";
  else if (isFolder) {
    els.modeHint.textContent =
      state.saveMode === "copy"
        ? "保留原文件，在相同文件夹生成改名副本"
        : "直接在原文件夹修改文件名";
  } else if (isFiles) {
    els.modeHint.textContent = "浏览器将生成 ZIP 文件供下载，不修改本地文件";
  } else {
    els.modeHint.textContent = "打开文件夹后可直接原地重命名";
  }

  if (state.source === "none") {
    els.sourceBar.hidden = true;
  } else {
    els.sourceBar.hidden = false;
    if (isFolder) {
      els.sourceName.textContent = `文件夹：${state.rootName}`;
      els.sourceMode.textContent = state.saveMode === "copy" ? "生成副本" : "原地重命名";
    } else {
      els.sourceName.textContent = `已选择 ${total} 个本地文件`;
      els.sourceMode.textContent = "ZIP 下载模式";
    }
  }
}

function setBusy(value) {
  state.busy = value;
  els.pickFolder.disabled = value;
  els.pickFiles.disabled = value;
  els.pickDir.disabled = value;
  els.addRule.disabled = value;
  els.ruleType.disabled = value;
  els.pattern.disabled = value;
  els.recursive.disabled = value;
  refresh();
}

/* ------------------------------------------------------------ 文件来源 */

async function adoptFolder(handle) {
  if (handle?.queryPermission) {
    const options = { mode: "readwrite" };
    let permission = await handle.queryPermission(options);
    if (permission !== "granted") permission = await handle.requestPermission(options);
    if (permission !== "granted") {
      await showAlert("需要文件夹权限", "要直接修改文件名，需要授予该文件夹的读写权限。");
      return;
    }
  }

  state.source = "folder";
  state.rootHandle = handle;
  state.rootName = handle.name;
  state.lastUndo = null;
  await reloadFolder({ preserve: false });
}

async function reloadFolder({ preserve = true } = {}) {
  if (state.source !== "folder" || !state.rootHandle || state.busy) return;
  try {
    const { files, namesByFolder } = await scanDirectory(state.rootHandle, {
      recursive: els.recursive.checked,
      patterns: els.pattern.value,
    });

    const previous = new Map(
      state.records.map((record) => [`${record.folderKey}\u0000${record.oldName}`, record])
    );

    state.records = files.map((file) => {
      const key = `${file.folderKey}\u0000${file.oldName}`;
      const old = preserve ? previous.get(key) : null;
      return {
        id: state.nextId++,
        oldName: file.oldName,
        folderKey: file.folderKey,
        pathLabel: file.pathLabel,
        parentHandle: file.parentHandle,
        file: null,
        checked: old ? old.checked : true,
        manualName: old ? old.manualName : null,
      };
    });
    state.namesByFolder = namesByFolder;
    state.lastUndo = null;

    if (!files.length) toast("该文件夹中没有符合条件的文件");
    refresh();
  } catch (error) {
    await showAlert("读取文件夹失败", error?.message || String(error));
  }
}

async function openFolder() {
  try {
    const handle = await pickDirectory();
    await adoptFolder(handle);
  } catch (error) {
    if (error?.name !== "AbortError") {
      await showAlert("无法打开文件夹", error?.message || String(error));
    }
  }
}

async function addLocalFiles(fileList, useRelative = false) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  if (state.records.length) {
    const confirmed = await askConfirm(
      "替换文件列表",
      "添加新的本地文件会清空当前列表，是否继续？",
      { okText: "继续" }
    );
    if (!confirmed) return;
  }

  state.source = "files";
  state.rootHandle = null;
  state.rootName = "";
  state.namesByFolder = new Map();
  state.lastUndo = null;
  state.records = files.map((file) => {
    const relative = useRelative && file.webkitRelativePath ? file.webkitRelativePath : "";
    const pathLabel = relative.includes("/") ? relative.slice(0, relative.lastIndexOf("/")) : "";
    return {
      id: state.nextId++,
      oldName: file.name,
      folderKey: "zip",
      pathLabel,
      parentHandle: null,
      file,
      checked: true,
      manualName: null,
    };
  });
  refresh();
}

async function handleDrop(event) {
  event.preventDefault();
  els.tableWrap.classList.remove("is-dragover");
  if (state.busy) return;

  const transfer = event.dataTransfer;
  if (!transfer) return;

  const items = Array.from(transfer.items || []);
  if (supportsFSA() && items.length && typeof items[0].getAsFileSystemHandle === "function") {
    try {
      const handles = await Promise.all(items.map((item) => item.getAsFileSystemHandle()));
      const directory = handles.find((handle) => handle && handle.kind === "directory");
      if (directory) {
        await adoptFolder(directory);
        return;
      }
    } catch {
      /* 回退到普通文件拖入 */
    }
  }

  await addLocalFiles(transfer.files);
}

/* ------------------------------------------------------------ 规则操作 */

function renderRules() {
  renderRuleList(els.ruleList, state.rules, {
    onPreview: scheduleRefresh,
    onMove: (rule, delta) => {
      const index = state.rules.indexOf(rule);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= state.rules.length) return;
      [state.rules[index], state.rules[target]] = [state.rules[target], state.rules[index]];
      renderRules();
      scheduleRefresh();
    },
    onRemove: (rule) => {
      const index = state.rules.indexOf(rule);
      if (index >= 0) state.rules.splice(index, 1);
      renderRules();
      scheduleRefresh();
    },
  });
}

/* ------------------------------------------------------------ 事件绑定 */

function bindEvents() {
  els.pickFolder.addEventListener("click", openFolder);
  els.pickFiles.addEventListener("click", () => els.fileInput.click());
  els.pickDir.addEventListener("click", () => els.dirInput.click());

  els.fileInput.addEventListener("change", async () => {
    const files = Array.from(els.fileInput.files || []);
    els.fileInput.value = "";
    await addLocalFiles(files);
  });

  els.dirInput.addEventListener("change", async () => {
    const files = Array.from(els.dirInput.files || []);
    els.dirInput.value = "";
    await addLocalFiles(files, true);
  });

  els.selectAll.addEventListener("click", () => {
    state.records.forEach((record) => {
      record.checked = true;
    });
    refresh();
  });

  els.selectNone.addEventListener("click", () => {
    state.records.forEach((record) => {
      record.checked = false;
    });
    refresh();
  });

  els.addRule.addEventListener("click", () => {
    state.rules.push(createRule(els.ruleType.value));
    renderRules();
    scheduleRefresh();
  });

  document.querySelectorAll('input[name="save-mode"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      state.saveMode = input.value;
      refresh();
    });
  });

  els.undo.addEventListener("click", () => undoLast(state, { refresh, setBusy }));
  els.run.addEventListener("click", async () => {
    if (state.source === "folder") {
      await runFolder(state, { refresh, setBusy });
    } else if (state.source === "files") {
      await downloadZip(state, {
        setBusy,
        onProgress: (text) => {
          els.summary.textContent = text;
        },
      });
    }
  });

  els.pattern.addEventListener("input", () => {
    if (state.source !== "folder") return;
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      reloadFolder({ preserve: true });
    }, 400);
  });

  els.recursive.addEventListener("change", () => {
    if (state.source === "folder") reloadFolder({ preserve: true });
  });

  ["dragenter", "dragover"].forEach((type) => {
    els.tableWrap.addEventListener(type, (event) => {
      event.preventDefault();
      if (!state.busy) els.tableWrap.classList.add("is-dragover");
    });
  });
  ["dragleave", "dragend"].forEach((type) => {
    els.tableWrap.addEventListener(type, () => els.tableWrap.classList.remove("is-dragover"));
  });
  els.tableWrap.addEventListener("drop", handleDrop);

  window.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types?.includes("Files")) event.preventDefault();
  });
  window.addEventListener("drop", (event) => {
    if (!event.target.closest?.("#table-wrap")) event.preventDefault();
  });
}

/* ------------------------------------------------------------ 初始化 */

function init() {
  for (const kind of RULE_ORDER) {
    const option = document.createElement("option");
    option.value = kind;
    option.textContent = RULE_TITLES[kind];
    els.ruleType.appendChild(option);
  }
  els.ruleType.value = RULE_ORDER[0];

  if (!supportsFSA()) {
    els.compat.hidden = false;
    els.pickFolder.hidden = true;
    els.pickDir.hidden = false;
    els.pickFiles.classList.add("btn-primary");
    if (els.emptyTitle) {
      els.emptyTitle.textContent = "拖入文件，或点击“选择文件”开始";
    }
    if (els.emptySub) {
      els.emptySub.textContent = "当前浏览器会将改名后的文件打包为 ZIP 下载，不会修改本地文件。";
    }
  }

  bindEvents();
  renderRules();
  refresh();
}

init();
