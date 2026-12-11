/**
 * 图片裁剪：加载单张图片，拖拽选区，按原格式导出。
 */

import { createCropEditor } from "./editor.js";
import {
  cropRect,
  downloadBlob,
  extensionFor,
  formatBytes,
  baseName,
  supportedMime,
} from "./common.js";

const $ = (id) => document.getElementById(id);

const els = {
  dropzone: $("dropzone"),
  pick: $("pick"),
  fileInput: $("file-input"),
  panel: $("crop-panel"),
  fileName: $("file-name"),
  change: $("change"),
  remove: $("remove"),
  ratioRow: $("ratio-row"),
  editor: $("editor"),
  infoDisplay: $("info-display"),
  infoOutput: $("info-output"),
  infoRatio: $("info-ratio"),
  run: $("crop-run"),
  result: $("result"),
  resultImg: $("result-img"),
  resultName: $("result-name"),
  resultSize: $("result-size"),
  resultDownload: $("result-download"),
};

const state = {
  file: null,
  image: null,
  url: "",
  mime: "image/png",
  selection: null,
  result: null,
  resultUrl: "",
  busy: false,
};

const editor = createCropEditor(els.editor, (info) => {
  state.selection = info;
  const { rect, displayWidth, displayHeight, naturalW } = info;
  const valid = rect.w >= 2 && rect.h >= 2 && naturalW > 0;
  els.infoDisplay.textContent = valid ? `${displayWidth} × ${displayHeight}` : "—";
  els.infoOutput.textContent = valid ? `${Math.round(rect.w)} × ${Math.round(rect.h)}` : "—";
  els.infoRatio.textContent = valid ? (rect.w / rect.h).toFixed(2) : "—";
  els.run.disabled = state.busy || !valid;
});

function resolveMime(file) {
  const type = supportedMime(file.type);
  if (type) return type;
  const ext = String(file.name || "").toLowerCase().split(".").pop();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "";
}

function resetResult() {
  state.result = null;
  els.result.hidden = true;
  if (state.resultUrl) {
    URL.revokeObjectURL(state.resultUrl);
    state.resultUrl = "";
  }
}

async function loadFile(file) {
  if (!file) return;
  const mime = resolveMime(file);
  if (!mime) {
    alert("请选择 JPG、PNG 或 WEBP 图片");
    return;
  }

  if (state.url) URL.revokeObjectURL(state.url);
  resetResult();

  state.file = file;
  state.mime = mime;
  state.url = URL.createObjectURL(file);

  const image = new Image();
  image.onload = () => {
    state.image = image;
    els.fileName.textContent = `${file.name} · ${image.naturalWidth} × ${image.naturalHeight}`;
    els.dropzone.closest(".crop-drop-panel").hidden = true;
    els.panel.hidden = false;
    editor.load(state.url, image.naturalWidth, image.naturalHeight);
  };
  image.onerror = () => alert("图片读取失败，请换一张图片重试");
  image.src = state.url;
}

function clearImage() {
  if (state.url) URL.revokeObjectURL(state.url);
  state.url = "";
  state.file = null;
  state.image = null;
  state.selection = null;
  editor.clear();
  resetResult();
  els.panel.hidden = true;
  els.dropzone.closest(".crop-drop-panel").hidden = false;
  els.fileInput.value = "";
}

function updateRatio(button) {
  els.ratioRow.querySelectorAll(".chip").forEach((chip) => {
    chip.classList.toggle("is-active", chip === button);
  });
  const value = button.dataset.ratio;
  editor.setRatio(value ? Number(value) : null);
  resetResult();
}

async function runCrop() {
  if (state.busy || !state.image || !state.selection) return;
  const rect = {
    x: state.selection.rect.x,
    y: state.selection.rect.y,
    w: state.selection.rect.w,
    h: state.selection.rect.h,
  };
  if (rect.w < 2 || rect.h < 2) {
    alert("裁剪区域太小，请调整选区");
    return;
  }

  state.busy = true;
  els.run.disabled = true;
  els.run.textContent = "正在裁剪…";

  try {
    const blob = await cropRect(state.image, rect, state.mime);
    const name = `${baseName(state.file.name)}-crop.${extensionFor(state.mime)}`;
    downloadBlob(blob, name);

    resetResult();
    state.result = { blob, name };
    state.resultUrl = URL.createObjectURL(blob);
    els.resultImg.src = state.resultUrl;
    els.resultName.textContent = name;
    els.resultSize.textContent = formatBytes(blob.size);
    els.result.hidden = false;
  } catch (error) {
    alert(error?.message || "裁剪失败，请重试");
  } finally {
    state.busy = false;
    els.run.textContent = "裁剪并下载";
    els.run.disabled = !state.selection || state.selection.rect.w < 2 || state.selection.rect.h < 2;
  }
}

function bindEvents() {
  els.pick.addEventListener("click", () => els.fileInput.click());
  els.change.addEventListener("click", () => els.fileInput.click());
  els.remove.addEventListener("click", clearImage);
  els.fileInput.addEventListener("change", () => {
    const file = els.fileInput.files?.[0];
    if (file) loadFile(file);
    els.fileInput.value = "";
  });

  els.ratioRow.addEventListener("click", (event) => {
    const button = event.target.closest(".chip");
    if (button) updateRatio(button);
  });

  els.run.addEventListener("click", runCrop);
  els.resultDownload.addEventListener("click", () => {
    if (state.result) downloadBlob(state.result.blob, state.result.name);
  });

  ["dragenter", "dragover"].forEach((type) => {
    els.dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      els.dropzone.classList.add("is-dragover");
    });
  });
  ["dragleave", "drop"].forEach((type) => {
    els.dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      els.dropzone.classList.remove("is-dragover");
    });
  });
  els.dropzone.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  });

  window.addEventListener("dragover", (event) => event.preventDefault());
  window.addEventListener("drop", (event) => {
    if (event.target.closest("#dropzone")) return;
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  });
}

bindEvents();
