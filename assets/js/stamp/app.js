/**
 * PDF 盖章工具：文件管理、印章设置、页码范围、批量盖章与下载。
 */

import { createViewer } from "./viewer.js";
import { stampPdf, probePdf } from "./stamp.js";
import { loadDefaultSeal, saveDefaultSeal } from "./seal-store.js";
import { createZip } from "../rename/zip.js";

const $ = (id) => document.getElementById(id);

const els = {
  pdfInput: $("pdf-input"),
  sealInput: $("seal-input"),
  pickFiles: $("pick-files"),
  emptyPick: $("empty-pick"),
  clearFiles: $("clear-files"),
  fileSummary: $("file-summary"),
  fileStrip: $("file-strip"),
  previewBody: $("preview-body"),
  previewEmpty: $("preview-empty"),
  previewStage: $("preview-stage"),
  pageShell: $("page-shell"),
  canvas: $("pdf-canvas"),
  sealBox: $("seal-box"),
  sealImg: $("seal-img"),
  stageHint: $("stage-hint"),
  previewFoot: $("preview-foot"),
  pagePrev: $("page-prev"),
  pageNext: $("page-next"),
  pageIndicator: $("page-indicator"),
  zoomControls: $("zoom-controls"),
  zoomOut: $("zoom-out"),
  zoomIn: $("zoom-in"),
  zoomValue: $("zoom-value"),
  zoomFit: $("zoom-fit"),
  sealDrop: $("seal-drop"),
  sealCurrent: $("seal-current"),
  sealThumbImg: $("seal-thumb-img"),
  sealName: $("seal-name"),
  sealChange: $("seal-change"),
  sealRemove: $("seal-remove"),
  sealCode: $("seal-code"),
  sealRemember: $("seal-remember"),
  sealLoad: $("seal-load"),
  sealSave: $("seal-save"),
  sealStatus: $("seal-status"),
  sealWidth: $("seal-width"),
  sealSizeText: $("seal-size-text"),
  posText: $("pos-text"),
  resetPos: $("reset-pos"),
  pageCustom: $("page-custom"),
  pageModeDesc: $("page-mode-desc"),
  summary: $("summary"),
  run: $("run"),
};

const state = {
  files: [],
  activeId: null,
  seal: null,
  placement: { x: 0.72, y: 0.78, w: 0.22 },
  pageMode: "all",
  busy: false,
  busyText: "",
};

let selectToken = 0;
let adding = false;
let sealBusy = false;
let toastHost = null;

/* ---------------- 通用 ---------------- */

function toast(message, isError = false) {
  if (!toastHost) {
    toastHost = document.createElement("div");
    toastHost.className = "toast-host";
    document.body.appendChild(toastHost);
  }
  const item = document.createElement("div");
  item.className = `toast${isError ? " toast-error" : ""}`;
  item.textContent = message;
  toastHost.appendChild(item);
  setTimeout(() => item.remove(), 3600);
}

function friendlyError(error) {
  const message = error && error.message ? error.message : String(error);
  if (/encrypt/i.test(message)) return "PDF 已加密，暂不支持";
  if (/password/i.test(message)) return "PDF 需要密码，暂不支持";
  return message;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片无法读取"));
    img.src = url;
  });
}

function bytesToDataUrl(bytes, mime) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取印章图片失败"));
    reader.readAsDataURL(new Blob([bytes], { type: mime }));
  });
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function parsePageList(text) {
  const pages = new Set();
  const parts = text.split(/[,，\s]+/).filter(Boolean);
  if (!parts.length) throw new Error("请输入要盖章的页码");
  for (const part of parts) {
    const range = part.match(/^(\d+)\s*[-~]\s*(\d+)$/);
    if (range) {
      let start = Number(range[1]);
      let end = Number(range[2]);
      if (start > end) [start, end] = [end, start];
      for (let i = start; i <= end; i += 1) pages.add(i);
      continue;
    }
    if (/^\d+$/.test(part)) {
      pages.add(Number(part));
      continue;
    }
    throw new Error(`页码格式不正确：${part}`);
  }
  return [...pages].sort((a, b) => a - b);
}

/* ---------------- 预览 ---------------- */

const viewer = createViewer({
  canvas: els.canvas,
  shell: els.pageShell,
  body: els.previewBody,
  sealBox: els.sealBox,
  sealImg: els.sealImg,
  stageHint: els.stageHint,
  onPlacement(placement) {
    state.placement = placement;
    renderPlacementText();
  },
  onPageChange() {
    updatePageUI();
    updateSummary();
  },
  onZoomChange() {
    renderZoom();
  },
});

function updatePageUI() {
  const count = viewer.pageCount;
  const page = viewer.page;
  els.pageIndicator.textContent = count ? `第 ${page} / ${count} 页` : "第 0 / 0 页";
  els.pagePrev.disabled = !count || page <= 1;
  els.pageNext.disabled = !count || page >= count;
  els.zoomControls.hidden = !count;
  els.previewFoot.hidden = state.files.length === 0;
  renderZoom();
  updatePageModeDesc();
}

function renderZoom() {
  const ratio = viewer.getZoom();
  const percent = Math.round(ratio * 100);
  els.zoomValue.textContent = `${percent}%`;
  els.zoomOut.disabled = ratio <= 0.5001;
  els.zoomIn.disabled = ratio >= 3.999;
  els.zoomFit.disabled = Math.abs(ratio - 1) < 0.001;
}

function renderPlacementText() {
  const { x, y, w } = state.placement;
  els.posText.textContent = `位置：水平 ${Math.round(x * 100)}% · 垂直 ${Math.round(y * 100)}%`;
  els.sealSizeText.textContent = `宽 ${Math.round(w * 100)}%`;
  els.sealWidth.value = String(Math.round(w * 100));
}

function updatePageModeDesc() {
  if (state.pageMode === "all") {
    els.pageModeDesc.textContent = "每份 PDF 的每一页都会盖上印章。";
    return;
  }
  if (state.pageMode === "current") {
    const page = viewer.page || 1;
    els.pageModeDesc.textContent = `只在每份 PDF 的第 ${page} 页盖章，页数不足的文件会跳过。`;
    return;
  }
  els.pageModeDesc.textContent = "支持 1,3-5 写法；超出文件页数的页码会自动忽略。";
}

function updateSummary() {
  const count = state.files.length;
  els.clearFiles.hidden = count === 0;
  els.fileStrip.hidden = count === 0;

  if (!count) {
    els.fileSummary.textContent = "尚未添加 PDF";
    els.summary.classList.remove("has-error");
    els.summary.textContent = "请先添加 PDF 和印章";
    els.run.disabled = true;
    return;
  }

  els.fileSummary.textContent =
    count > 1 ? `${count} 份 PDF · 点击上方文件切换预览` : `${count} 份 PDF`;

  if (state.busy) {
    els.summary.classList.remove("has-error");
    els.summary.textContent = state.busyText;
    els.run.disabled = true;
    return;
  }

  if (!state.seal) {
    els.summary.classList.remove("has-error");
    els.summary.textContent = `已添加 ${count} 份 PDF · 请上传印章`;
    els.run.disabled = true;
    return;
  }

  els.summary.classList.remove("has-error");
  els.summary.textContent = `${count} 份 PDF · ${describePages()}`;
  els.run.disabled = false;
}

function describePages() {
  if (state.pageMode === "all") return "每份全部页";
  if (state.pageMode === "current") return `第 ${viewer.page || 1} 页`;
  const raw = els.pageCustom.value.trim();
  return raw ? `页码 ${raw}` : "自定义页码";
}

/* ---------------- 文件列表 ---------------- */

function renderFileStrip() {
  els.fileStrip.innerHTML = "";
  for (const file of state.files) {
    const chip = document.createElement("div");
    chip.className = `file-chip${file.id === state.activeId ? " is-active" : ""}`;
    chip.tabIndex = 0;
    chip.title = file.name;

    const name = document.createElement("span");
    name.className = "chip-name";
    name.textContent = file.name;

    const pages = document.createElement("span");
    pages.className = "chip-pages";
    pages.textContent = `${file.pageCount} 页`;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "chip-remove";
    remove.textContent = "×";
    remove.title = "移除";
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      removeFile(file.id);
    });

    chip.append(name, pages, remove);
    chip.addEventListener("click", () => selectFile(file.id));
    chip.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectFile(file.id);
      }
    });

    els.fileStrip.appendChild(chip);
  }
}

async function selectFile(id) {
  const file = state.files.find((item) => item.id === id);
  if (!file || state.busy) return;

  const token = ++selectToken;
  state.activeId = id;
  renderFileStrip();
  els.fileSummary.textContent = "正在加载预览…";
  els.previewEmpty.hidden = true;
  els.previewStage.hidden = false;
  els.previewFoot.hidden = false;

  try {
    await viewer.load(file.bytes);
  } catch (error) {
    if (token !== selectToken) return;
    els.previewStage.hidden = true;
    els.previewEmpty.hidden = false;
    els.previewFoot.hidden = true;
    toast(`无法预览 ${file.name}：${friendlyError(error)}`, true);
    updateSummary();
    return;
  }

  if (token !== selectToken) return;
  updateSummary();
  updatePageUI();
}

function removeFile(id) {
  if (state.busy) return;
  const index = state.files.findIndex((file) => file.id === id);
  if (index < 0) return;

  const wasActive = state.activeId === id;
  state.files.splice(index, 1);
  if (wasActive) {
    state.activeId = null;
    selectToken += 1;
    viewer.destroy();
    els.previewStage.hidden = true;
    els.previewFoot.hidden = true;

    const next = state.files[index] || state.files[index - 1];
    if (next) {
      selectFile(next.id);
    } else {
      els.previewEmpty.hidden = false;
      els.fileSummary.textContent = "尚未添加 PDF";
      updatePageUI();
    }
  }
  renderFileStrip();
  updateSummary();
}

async function addPdfs(fileList) {
  if (state.busy || adding) return;
  const candidates = [...fileList].filter(
    (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name)
  );
  if (!candidates.length) {
    toast("请选择 PDF 文件", true);
    return;
  }

  adding = true;
  els.fileSummary.textContent = "正在读取 PDF…";

  for (const file of candidates) {
    if (file.size > 100 * 1024 * 1024) {
      toast(`${file.name} 超过 100MB，已跳过`, true);
      continue;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pageCount = await probePdf(bytes);
      state.files.push({
        id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
        name: file.name,
        bytes,
        pageCount,
      });
    } catch (error) {
      toast(`${file.name}：${friendlyError(error)}`, true);
    }
  }

  adding = false;
  renderFileStrip();

  if (!state.activeId && state.files.length) {
    selectFile(state.files[0].id);
  } else {
    updateSummary();
  }
}

function clearFiles() {
  if (state.busy || !state.files.length) return;
  if (!confirm("确定移除所有已添加的 PDF 吗？")) return;
  state.files = [];
  state.activeId = null;
  selectToken += 1;
  viewer.destroy();
  renderFileStrip();
  els.previewStage.hidden = true;
  els.previewEmpty.hidden = false;
  els.previewFoot.hidden = true;
  els.fileSummary.textContent = "尚未添加 PDF";
  updatePageUI();
  updateSummary();
}

/* ---------------- 印章 ---------------- */

function renderSeal() {
  const seal = state.seal;
  els.sealCurrent.hidden = !seal;
  els.sealDrop.hidden = Boolean(seal);
  els.sealSave.disabled = !seal || sealBusy;
  if (seal) {
    els.sealThumbImg.src = seal.url;
    els.sealName.textContent = seal.name;
  }
  updateSummary();
}

async function applySealSource({ bytes, mime, name, url }) {
  const image = await loadImage(url);
  const aspect = image.naturalWidth ? image.naturalHeight / image.naturalWidth : 1;

  if (state.seal && state.seal.url.startsWith("blob:")) {
    URL.revokeObjectURL(state.seal.url);
  }

  state.seal = { bytes, mime, name, url, aspect };
  viewer.setSeal({ url, aspect });
  renderSeal();
  setSealStatus("印章已就绪，可拖动预览中的印章调整位置。", "ok");
}

async function uploadSeal(file) {
  if (!file) return;
  const mime = file.type === "image/png" || /\.png$/i.test(file.name)
    ? "image/png"
    : file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name)
      ? "image/jpeg"
      : "";
  if (!mime) {
    toast("请上传 PNG 或 JPG 格式的印章图片", true);
    return;
  }
  if (file.size > 4 * 1024 * 1024) {
    toast("印章图片不要超过 4MB", true);
    return;
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const url = URL.createObjectURL(file);
    await applySealSource({ bytes, mime, name: file.name, url });
  } catch (error) {
    toast(`印章读取失败：${friendlyError(error)}`, true);
  }
}

function clearSeal() {
  if (state.seal && state.seal.url.startsWith("blob:")) {
    URL.revokeObjectURL(state.seal.url);
  }
  state.seal = null;
  viewer.clearSeal();
  els.sealThumbImg.removeAttribute("src");
  els.sealName.textContent = "";
  setSealStatus("");
  renderSeal();
}

function setSealStatus(message, kind) {
  els.sealStatus.hidden = !message;
  els.sealStatus.textContent = message || "";
  els.sealStatus.className = `code-status${kind ? ` is-${kind}` : ""}`;
}

function readCode() {
  const code = els.sealCode.value.trim();
  if (code.length < 6 || code.length > 64) {
    setSealStatus("安全码需要 6–64 位字符", "error");
    els.sealCode.focus();
    return null;
  }
  return code;
}

const CODE_KEY = "easytools.pdfStamp.sealCode";
const REMEMBER_KEY = "easytools.pdfStamp.remember";

function readStored(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 隐私模式下无法写入，忽略 */
  }
}

function removeStored(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* 忽略 */
  }
}

function rememberCode(code) {
  if (els.sealRemember.checked) writeStored(CODE_KEY, code);
  else removeStored(CODE_KEY);
}

function restoreSealCode() {
  if (readStored(REMEMBER_KEY) === "0") {
    els.sealRemember.checked = false;
    return;
  }
  const code = readStored(CODE_KEY);
  if (!code) return;
  els.sealCode.value = code;
  loadSealByCode({ auto: true });
}

async function loadSealByCode({ auto = false } = {}) {
  if (sealBusy) return;
  const code = readCode();
  if (!code) return;

  sealBusy = true;
  els.sealLoad.disabled = true;
  setSealStatus("正在读取默认印章…");

  try {
    const dataUrl = await loadDefaultSeal(code);
    const response = await fetch(dataUrl);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const mime = dataUrl.slice(5, dataUrl.indexOf(";")) || "image/png";
    await applySealSource({ bytes, mime, name: "默认印章", url: dataUrl });
    rememberCode(code);
  } catch (error) {
    if (auto) setSealStatus("");
    else setSealStatus(error.message, "error");
  } finally {
    sealBusy = false;
    els.sealLoad.disabled = false;
    renderSeal();
  }
}

async function saveSealByCode() {
  if (sealBusy || !state.seal) return;
  const code = readCode();
  if (!code) return;

  sealBusy = true;
  els.sealSave.disabled = true;
  setSealStatus("正在保存默认印章…");

  try {
    const dataUrl = await bytesToDataUrl(state.seal.bytes, state.seal.mime);
    await saveDefaultSeal(code, dataUrl);
    rememberCode(code);
    setSealStatus(
      els.sealRemember.checked
        ? "已保存；安全码已记住，下次打开会自动读取。"
        : "已保存，下次输入相同安全码即可读取。",
      "ok"
    );
  } catch (error) {
    setSealStatus(error.message, "error");
  } finally {
    sealBusy = false;
    els.sealSave.disabled = !state.seal;
  }
}

/* ---------------- 批量盖章 ---------------- */

function resolvePages(pageCount) {
  if (state.pageMode === "all") {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  if (state.pageMode === "current") {
    const page = viewer.page || 1;
    return page <= pageCount ? [page] : [];
  }
  return state.customPages.filter((page) => page >= 1 && page <= pageCount);
}

async function run() {
  if (state.busy || !state.files.length || !state.seal) return;

  if (state.pageMode === "custom") {
    try {
      state.customPages = parsePageList(els.pageCustom.value);
    } catch (error) {
      els.summary.classList.add("has-error");
      els.summary.textContent = error.message;
      els.pageCustom.focus();
      return;
    }
  }

  state.busy = true;
  updateSummary();

  const results = [];
  const errors = [];
  const total = state.files.length;

  for (let index = 0; index < total; index += 1) {
    const file = state.files[index];
    state.busyText = `正在盖章 ${index + 1} / ${total}：${file.name}`;
    updateSummary();

    const pages = resolvePages(file.pageCount);
    if (!pages.length) {
      errors.push(`${file.name}：没有可盖章的页码`);
      continue;
    }

    try {
      const output = await stampPdf({
        bytes: file.bytes,
        sealBytes: state.seal.bytes,
        sealMime: state.seal.mime,
        placement: state.placement,
        pages,
      });
      const base = file.name.replace(/\.pdf$/i, "");
      results.push({
        name: `${base}_盖章.pdf`,
        blob: new Blob([output], { type: "application/pdf" }),
      });
    } catch (error) {
      errors.push(`${file.name}：${friendlyError(error)}`);
    }
  }

  state.busy = false;
  state.busyText = "";
  updateSummary();

  if (!results.length) {
    els.summary.classList.add("has-error");
    els.summary.textContent = errors.length ? errors[0] : "盖章失败，请重试";
    toast(`盖章失败：${errors.slice(0, 2).join("；")}`, true);
    return;
  }

  if (results.length === 1) {
    downloadBlob(results[0].blob, results[0].name);
  } else {
    try {
      const zip = await createZip(results);
      downloadBlob(zip, `盖章结果_${results.length}份.zip`);
    } catch (error) {
      for (const result of results) downloadBlob(result.blob, result.name);
      toast(`打包失败，已逐个下载：${friendlyError(error)}`, true);
    }
  }

  toast(`已完成 ${results.length} 份 PDF 的盖章`);
  if (errors.length) {
    els.summary.classList.add("has-error");
    els.summary.textContent = `${results.length} 份成功 · ${errors.length} 份失败`;
    toast(errors.slice(0, 2).join("；"), true);
  }
}

/* ---------------- 事件绑定 ---------------- */

function bindEvents() {
  const openPdfPicker = () => els.pdfInput.click();
  els.pickFiles.addEventListener("click", openPdfPicker);
  els.emptyPick.addEventListener("click", openPdfPicker);
  els.clearFiles.addEventListener("click", clearFiles);

  els.pdfInput.addEventListener("change", () => {
    const files = [...els.pdfInput.files];
    els.pdfInput.value = "";
    addPdfs(files);
  });

  els.sealInput.addEventListener("change", () => {
    const file = els.sealInput.files[0];
    els.sealInput.value = "";
    uploadSeal(file);
  });

  els.sealDrop.addEventListener("click", () => els.sealInput.click());
  els.sealDrop.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      els.sealInput.click();
    }
  });
  els.sealChange.addEventListener("click", () => els.sealInput.click());
  els.sealRemove.addEventListener("click", clearSeal);

  els.sealDrop.addEventListener("dragover", (event) => {
    event.preventDefault();
    els.sealDrop.classList.add("is-dragover");
  });
  els.sealDrop.addEventListener("dragleave", () => {
    els.sealDrop.classList.remove("is-dragover");
  });
  els.sealDrop.addEventListener("drop", (event) => {
    event.preventDefault();
    els.sealDrop.classList.remove("is-dragover");
    uploadSeal(event.dataTransfer.files[0]);
  });

  els.previewBody.addEventListener("dragover", (event) => {
    event.preventDefault();
    els.previewBody.classList.add("is-dragover");
  });
  els.previewBody.addEventListener("dragleave", (event) => {
    if (!els.previewBody.contains(event.relatedTarget)) {
      els.previewBody.classList.remove("is-dragover");
    }
  });
  els.previewBody.addEventListener("drop", (event) => {
    event.preventDefault();
    els.previewBody.classList.remove("is-dragover");
    addPdfs(event.dataTransfer.files);
  });

  els.pagePrev.addEventListener("click", () => viewer.showPage(viewer.page - 1));
  els.pageNext.addEventListener("click", () => viewer.showPage(viewer.page + 1));

  els.zoomOut.addEventListener("click", () => viewer.setZoom(viewer.getZoom() / 1.25));
  els.zoomIn.addEventListener("click", () => viewer.setZoom(viewer.getZoom() * 1.25));
  els.zoomFit.addEventListener("click", () => viewer.setZoom(1));

  els.sealWidth.addEventListener("input", () => {
    const width = Number(els.sealWidth.value) / 100;
    state.placement = { ...state.placement, w: width };
    viewer.setPlacement({ w: width });
    els.sealSizeText.textContent = `宽 ${els.sealWidth.value}%`;
  });

  els.resetPos.addEventListener("click", () => {
    state.placement = { ...state.placement, x: 0.72, y: 0.78 };
    viewer.setPlacement({ x: 0.72, y: 0.78 });
    renderPlacementText();
  });

  document.querySelectorAll('input[name="page-mode"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      state.pageMode = radio.value;
      els.pageCustom.hidden = state.pageMode !== "custom";
      if (state.pageMode === "custom") els.pageCustom.focus();
      updatePageModeDesc();
      updateSummary();
    });
  });

  els.pageCustom.addEventListener("input", updateSummary);

  els.sealLoad.addEventListener("click", () => loadSealByCode());
  els.sealSave.addEventListener("click", saveSealByCode);
  els.sealCode.addEventListener("input", () => setSealStatus(""));
  els.sealRemember.addEventListener("change", () => {
    if (els.sealRemember.checked) {
      removeStored(REMEMBER_KEY);
      const code = els.sealCode.value.trim();
      if (code.length >= 6) writeStored(CODE_KEY, code);
      setSealStatus("");
    } else {
      writeStored(REMEMBER_KEY, "0");
      removeStored(CODE_KEY);
      setSealStatus("已关闭安全码记忆。", "ok");
    }
  });

  els.run.addEventListener("click", run);

  window.addEventListener("dragover", (event) => event.preventDefault());
  window.addEventListener("drop", (event) => event.preventDefault());
}

/* ---------------- 初始化 ---------------- */

renderPlacementText();
renderZoom();
updatePageUI();
updateSummary();
bindEvents();
restoreSealCode();
