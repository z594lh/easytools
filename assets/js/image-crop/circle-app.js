/**
 * 圆形裁剪：选择圆形区域，按预设或自定义尺寸生成头像。
 */

import { createCropEditor } from "./editor.js";
import {
  cropCircle,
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
  sizeGrid: $("size-grid"),
  customSize: $("custom-size"),
  radios: document.querySelectorAll('input[name="background"]'),
  editor: $("editor"),
  infoSource: $("info-source"),
  infoOutput: $("info-output"),
  infoFormat: $("info-format"),
  run: $("circle-run"),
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
  updateInfo();
});

function outputSize() {
  const value = Number.parseInt(els.customSize.value, 10);
  return Number.isFinite(value) ? value : 0;
}

function transparent() {
  return document.querySelector('input[name="background"]:checked')?.value !== "original";
}

function backgroundLabel() {
  if (transparent()) return "PNG";
  return extensionFor(state.mime).toUpperCase();
}

function validSelection() {
  return Boolean(state.selection && state.selection.naturalW > 0 && state.selection.rect.w >= 8);
}

function updateInfo() {
  const rect = state.selection?.rect;
  const size = outputSize();
  const sizeValid = size >= 16 && size <= 2048;
  els.infoSource.textContent = rect && rect.w >= 2 ? `${Math.round(rect.w)} px` : "—";
  els.infoOutput.textContent = rect && sizeValid ? `${size} × ${size}` : "—";
  els.infoFormat.textContent = backgroundLabel();
  els.run.disabled = state.busy || !validSelection() || !sizeValid;
}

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

function loadFile(file) {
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
    editor.setMode("circle");
    editor.load(state.url, image.naturalWidth, image.naturalHeight);
    updateInfo();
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

async function runCircle() {
  if (state.busy || !state.image || !state.selection) return;
  const size = outputSize();
  if (size < 16 || size > 2048) {
    alert("输出尺寸需在 16 到 2048 之间");
    return;
  }
  const rect = {
    x: state.selection.rect.x,
    y: state.selection.rect.y,
    w: state.selection.rect.w,
    h: state.selection.rect.h,
  };
  if (rect.w < 8) {
    alert("选区太小，请拖动右下角调整圆形范围");
    return;
  }

  state.busy = true;
  els.run.disabled = true;
  els.run.textContent = "正在生成…";

  try {
    const useTransparent = transparent();
    const blob = await cropCircle(state.image, rect, size, {
      transparent: useTransparent,
      mime: state.mime,
    });
    const name = `${baseName(state.file.name)}-circle.${extensionFor(blob.type)}`;
    downloadBlob(blob, name);

    resetResult();
    state.result = { blob, name };
    state.resultUrl = URL.createObjectURL(blob);
    els.resultImg.src = state.resultUrl;
    els.resultName.textContent = name;
    els.resultSize.textContent = formatBytes(blob.size);
    els.result.hidden = false;
  } catch (error) {
    alert(error?.message || "生成失败，请重试");
  } finally {
    state.busy = false;
    els.run.textContent = "生成圆形头像";
    updateInfo();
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

  els.sizeGrid.addEventListener("click", (event) => {
    const button = event.target.closest(".size-preset");
    if (!button) return;
    els.sizeGrid.querySelectorAll(".size-preset").forEach((item) => {
      item.classList.toggle("is-active", item === button);
    });
    els.customSize.value = button.dataset.size;
    resetResult();
    updateInfo();
  });

  els.customSize.addEventListener("input", () => {
    els.sizeGrid.querySelectorAll(".size-preset").forEach((item) => item.classList.remove("is-active"));
    resetResult();
    updateInfo();
  });

  els.radios.forEach((radio) => radio.addEventListener("change", updateInfo));

  els.run.addEventListener("click", runCircle);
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
