/**
 * 图片压缩工具：批量按目标大小或尺寸处理图片，结果可单张下载或打包 ZIP。
 */

import { processImage } from "./processor.js";
import { createZip } from "../rename/zip.js";
import { showAlert, toast } from "../rename/dialog.js";

const $ = (id) => document.getElementById(id);

const els = {
  modeButtons: Array.from(document.querySelectorAll(".mode-btn")),
  sizeGroup: $("size-group"),
  dimensionGroup: $("dimension-group"),
  sizeValue: $("target-size"),
  sizeUnit: $("size-unit"),
  width: $("target-width"),
  height: $("target-height"),
  format: $("format-select"),
  dpiSelect: $("dpi-select"),
  dpiValue: $("dpi-value"),
  run: $("run"),
  dropzone: $("dropzone"),
  addImages: $("add-images"),
  addFolder: $("add-folder"),
  imageInput: $("image-input"),
  folderInput: $("folder-input"),
  list: $("image-list"),
  listHead: $("image-head"),
  foot: $("list-foot"),
  summary: $("summary"),
  downloadAll: $("download-all"),
  clear: $("clear"),
  count: $("file-count"),
};

const IMAGE_EXT = /\.(jpe?g|png|webp|bmp|gif|avif|heic|heif|svg)$/i;

const state = {
  mode: "size",
  images: [],
  busy: false,
  nextId: 1,
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function isImage(file) {
  return file.type.startsWith("image/") || IMAGE_EXT.test(file.name);
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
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

function uniqueName(name, used) {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let index = 2;
  let candidate = `${base}-${index}${ext}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${base}-${index}${ext}`;
  }
  used.add(candidate);
  return candidate;
}

/* ------------------------------------------------------------ 渲染 */

function render() {
  const total = state.images.length;
  const doneItems = state.images.filter((item) => item.status === "done");
  const originalBytes = state.images.reduce((sum, item) => sum + item.file.size, 0);
  const outputBytes = doneItems.reduce((sum, item) => sum + item.result.blob.size, 0);

  els.count.textContent = total ? `共 ${total} 张图片` : "尚未添加图片";
  els.list.hidden = total === 0;
  els.listHead.hidden = total === 0;
  els.foot.hidden = total === 0;

  if (!total) {
    els.summary.textContent = "拖入图片开始";
    els.downloadAll.disabled = true;
    els.run.disabled = true;
    els.clear.disabled = true;
    els.list.innerHTML = "";
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of state.images) {
    const row = document.createElement("div");
    row.className = "image-row";
    if (item.status === "error") row.classList.add("is-error");
    if (item.status === "done") row.classList.add("is-done");

    const fileCell = document.createElement("div");
    fileCell.className = "cell-file";
    const thumb = document.createElement("img");
    thumb.className = "thumb";
    thumb.src = item.thumbUrl;
    thumb.alt = "";
    thumb.loading = "lazy";
    const meta = document.createElement("div");
    meta.className = "file-meta";
    const outputName = item.result?.name || item.file.name;
    const nameEl = document.createElement("span");
    nameEl.className = "file-name";
    nameEl.textContent = outputName;
    nameEl.title = outputName;
    const subEl = document.createElement("span");
    subEl.className = "file-sub";
    subEl.textContent = item.result?.name && item.result.name !== item.file.name ? `原文件：${item.file.name}` : "本地图片";
    meta.append(nameEl, subEl);
    fileCell.append(thumb, meta);

    const originalCell = document.createElement("div");
    originalCell.className = "cell-size";
    originalCell.textContent = formatBytes(item.file.size);

    const outputCell = document.createElement("div");
    outputCell.className = "cell-size cell-output";
    let ratioText = "";
    if (item.result) {
      outputCell.textContent = formatBytes(item.result.blob.size);
      if (!item.result.unchanged) {
        const ratio = Math.round((1 - item.result.blob.size / item.file.size) * 100);
        ratioText = ratio > 0 ? `-${ratio}%` : `+${Math.abs(ratio)}%`;
      } else {
        ratioText = "不变";
      }
      if (ratioText) {
        const ratio = document.createElement("span");
        ratio.className = "ratio";
        ratio.textContent = ratioText;
        outputCell.appendChild(ratio);
      }
    } else {
      outputCell.textContent = "—";
    }

    const dimCell = document.createElement("div");
    dimCell.className = "cell-dim";
    dimCell.textContent = item.result ? `${item.result.width}×${item.result.height}` : "—";

    const actionCell = document.createElement("div");
    actionCell.className = "cell-action";
    if (item.status === "working") {
      actionCell.innerHTML = '<span class="row-status">处理中…</span>';
    } else if (item.status === "error") {
      const text = document.createElement("span");
      text.className = "row-status is-error";
      text.textContent = item.error || "处理失败";
      text.title = item.error || "处理失败";
      actionCell.appendChild(text);
    } else if (item.status === "done") {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "link-btn download-one";
      button.textContent = "下载";
      button.addEventListener("click", () => downloadBlob(item.result.blob, item.result.name));
      actionCell.appendChild(button);
    } else {
      actionCell.innerHTML = '<span class="row-status">待处理</span>';
    }

    const removeCell = document.createElement("div");
    removeCell.className = "cell-remove";
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "row-remove";
    removeButton.title = "移除";
    removeButton.textContent = "×";
    removeButton.disabled = state.busy;
    removeButton.addEventListener("click", () => removeImage(item));
    removeCell.appendChild(removeButton);

    row.append(fileCell, originalCell, outputCell, dimCell, actionCell, removeCell);
    fragment.appendChild(row);
  }

  els.list.innerHTML = "";
  els.list.appendChild(fragment);

  if (state.busy) {
    els.summary.textContent = "正在处理图片…";
  } else if (doneItems.length === total && total > 0) {
    const saved = originalBytes - outputBytes;
    const percent = originalBytes > 0 ? Math.round((saved / originalBytes) * 100) : 0;
    els.summary.textContent = `已完成 ${total} 张 · ${formatBytes(originalBytes)} → ${formatBytes(outputBytes)} · 节省 ${percent}%`;
  } else {
    els.summary.textContent = `共 ${total} 张图片，原始大小 ${formatBytes(originalBytes)}`;
  }

  els.downloadAll.disabled = state.busy || doneItems.length === 0;
  els.clear.disabled = state.busy;
  els.run.disabled = state.busy || total === 0;
}

/* ------------------------------------------------------------ 文件管理 */

function addFiles(fileList) {
  if (state.busy) return;
  const files = Array.from(fileList || []).filter(isImage);
  if (!files.length) {
    toast("没有找到可处理的图片", { error: true });
    return;
  }

  const existing = new Set(
    state.images.map((item) => `${item.file.name}\u0000${item.file.size}\u0000${item.file.lastModified}`)
  );

  let added = 0;
  for (const file of files) {
    const key = `${file.name}\u0000${file.size}\u0000${file.lastModified}`;
    if (existing.has(key)) continue;
    existing.add(key);
    state.images.push({
      id: state.nextId++,
      file,
      thumbUrl: URL.createObjectURL(file),
      result: null,
      status: "pending",
      error: "",
    });
    added += 1;
  }

  if (!added) toast("这些图片已经在列表中");
  render();
}

function removeImage(item) {
  if (state.busy) return;
  URL.revokeObjectURL(item.thumbUrl);
  state.images = state.images.filter((entry) => entry !== item);
  render();
}

function clearAll() {
  if (state.busy) return;
  for (const item of state.images) {
    URL.revokeObjectURL(item.thumbUrl);
  }
  state.images = [];
  render();
}

/* ------------------------------------------------------------ 选项与处理 */

function readDpi() {
  const value = els.dpiSelect.value;
  if (!value) return 0;
  if (value === "custom") {
    const custom = Number.parseInt(els.dpiValue.value, 10);
    if (!Number.isFinite(custom) || custom < 1 || custom > 2400) {
      throw new Error("请输入 1-2400 之间的 DPI");
    }
    return custom;
  }
  return Number.parseInt(value, 10) || 0;
}

function readOptions() {
  const format = els.format.value;
  const dpi = readDpi();
  if (state.mode === "size") {
    const value = Number.parseFloat(els.sizeValue.value);
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error("请输入有效的目标大小");
    }
    const unit = els.sizeUnit.value === "mb" ? 1024 * 1024 : 1024;
    return {
      mode: "size",
      format,
      dpi,
      targetBytes: Math.round(value * unit),
    };
  }

  const width = Number.parseInt(els.width.value, 10);
  const height = Number.parseInt(els.height.value, 10);
  if (!Number.isFinite(width) && !Number.isFinite(height)) {
    throw new Error("请输入目标宽度或高度");
  }
  if ((width && width <= 0) || (height && height <= 0)) {
    throw new Error("宽度和高度必须大于 0");
  }
  return {
    mode: "dimensions",
    format,
    dpi,
    width: Number.isFinite(width) ? width : 0,
    height: Number.isFinite(height) ? height : 0,
  };
}

function setBusy(value) {
  state.busy = value;
  els.run.disabled = value;
  els.addImages.disabled = value;
  els.addFolder.disabled = value;
  els.clear.disabled = value;
  els.downloadAll.disabled = value || !state.images.some((item) => item.status === "done");
  els.sizeValue.disabled = value;
  els.sizeUnit.disabled = value;
  els.width.disabled = value;
  els.height.disabled = value;
  els.format.disabled = value;
  els.dpiSelect.disabled = value;
  els.dpiValue.disabled = value;
  els.modeButtons.forEach((button) => {
    button.disabled = value;
  });
}

async function run() {
  if (state.busy || !state.images.length) return;

  let options;
  try {
    options = readOptions();
  } catch (error) {
    await showAlert("请检查参数", error.message);
    return;
  }

  setBusy(true);
  for (const item of state.images) {
    item.status = "pending";
    item.error = "";
    item.result = null;
  }
  render();

  let index = 0;
  for (const item of state.images) {
    index += 1;
    item.status = "working";
    render();
    els.summary.textContent = `正在处理 ${index}/${state.images.length}…`;

    try {
      const result = await processImage(item.file, options);
      item.result = result;
      item.status = "done";
    } catch (error) {
      item.status = "error";
      item.error = error?.message || "处理失败";
    }
    await nextFrame();
  }

  setBusy(false);
  render();

  const failed = state.images.filter((item) => item.status === "error").length;
  if (failed) toast(`${failed} 张图片处理失败，请查看列表`, { error: true });
}

async function downloadAll() {
  const items = state.images.filter((item) => item.status === "done" && item.result);
  if (!items.length) return;

  els.downloadAll.disabled = true;
  const originalText = els.downloadAll.textContent;
  els.downloadAll.textContent = "打包中…";

  try {
    const used = new Set();
    const entries = items.map((item) => ({
      name: uniqueName(item.result.name, used),
      blob: item.result.blob,
    }));
    const zip = await createZip(entries, {
      onProgress: (done, total) => {
        els.downloadAll.textContent = `打包中 ${done}/${total}`;
      },
    });
    downloadBlob(zip, "压缩图片.zip");
  } catch (error) {
    await showAlert("打包失败", error?.message || String(error));
  } finally {
    els.downloadAll.textContent = originalText;
    els.downloadAll.disabled = false;
  }
}

/* ------------------------------------------------------------ 事件绑定 */

function setMode(mode) {
  state.mode = mode;
  els.modeButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.mode === mode);
  });
  els.sizeGroup.hidden = mode !== "size";
  els.dimensionGroup.hidden = mode !== "dimensions";
}

function bindEvents() {
  els.modeButtons.forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.mode));
  });

  els.dpiSelect.addEventListener("change", () => {
    const custom = els.dpiSelect.value === "custom";
    els.dpiValue.hidden = !custom;
    if (custom) els.dpiValue.focus();
  });

  els.addImages.addEventListener("click", () => els.imageInput.click());
  els.addFolder.addEventListener("click", () => els.folderInput.click());

  els.imageInput.addEventListener("change", () => {
    const files = Array.from(els.imageInput.files || []);
    els.imageInput.value = "";
    addFiles(files);
  });

  els.folderInput.addEventListener("change", () => {
    const files = Array.from(els.folderInput.files || []);
    els.folderInput.value = "";
    addFiles(files);
  });

  els.run.addEventListener("click", run);
  els.downloadAll.addEventListener("click", downloadAll);
  els.clear.addEventListener("click", clearAll);

  ["dragenter", "dragover"].forEach((type) => {
    els.dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      if (!state.busy) els.dropzone.classList.add("is-dragover");
    });
  });
  ["dragleave", "dragend"].forEach((type) => {
    els.dropzone.addEventListener(type, () => els.dropzone.classList.remove("is-dragover"));
  });

  document.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types?.includes("Files")) event.preventDefault();
  });
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    els.dropzone.classList.remove("is-dragover");
    addFiles(event.dataTransfer?.files);
  });
}

setMode("size");
bindEvents();
render();
