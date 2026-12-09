/**
 * PDF 预览与印章覆盖层：基于 pdf.js 渲染，印章用 DOM 覆盖层拖拽定位。
 * 坐标以页面显示区为基准归一化：x/y 为印章中心，w 为印章宽度占比。
 */

import * as pdfjsLib from "../../vendor/pdfjs/pdf.min.mjs";

const VENDOR_BASE = new URL("../../vendor/pdfjs/", import.meta.url).href;

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "../../vendor/pdfjs/pdf.worker.min.mjs",
  import.meta.url
).href;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export function createViewer({
  canvas,
  shell,
  body,
  sealBox,
  sealImg,
  stageHint,
  onPlacement,
  onPageChange,
  onZoomChange,
}) {
  let pdfDoc = null;
  let pageNumber = 1;
  let pageCount = 0;
  let renderTask = null;
  let renderSeq = 0;
  let sealAspect = 1;
  let placement = { x: 0.72, y: 0.78, w: 0.22 };
  let zoom = 1;
  let resizeTimer = null;
  let lastWidth = 0;
  let lastHeight = 0;

  function applyPlacement() {
    sealBox.style.left = `${placement.x * 100}%`;
    sealBox.style.top = `${placement.y * 100}%`;
    sealBox.style.width = `${placement.w * 100}%`;
    sealBox.style.aspectRatio = `${sealAspect}`;
  }

  function setSeal({ url, aspect }) {
    sealAspect = aspect > 0 ? aspect : 1;
    sealImg.src = url;
    sealBox.hidden = false;
    stageHint.hidden = false;
    applyPlacement();
  }

  function clearSeal() {
    sealBox.hidden = true;
    stageHint.hidden = true;
    sealImg.removeAttribute("src");
  }

  function setPlacement(next) {
    placement = { ...placement, ...next };
    applyPlacement();
  }

  function getPlacement() {
    return { ...placement };
  }

  async function renderPage() {
    if (!pdfDoc) return;
    const seq = ++renderSeq;

    if (renderTask) {
      try {
        renderTask.cancel();
      } catch {
        /* 忽略取消异常 */
      }
      renderTask = null;
    }

    let page;
    try {
      page = await pdfDoc.getPage(pageNumber);
    } catch {
      return;
    }
    if (seq !== renderSeq) return;

    const base = page.getViewport({ scale: 1 });
    const padding = 48;
    const hintSpace = 32;
    lastWidth = body.clientWidth;
    lastHeight = body.clientHeight;
    const availW = Math.max(120, (lastWidth || 900) - padding);
    const availH = Math.max(120, (lastHeight || 900) - padding - hintSpace);
    const fitScale = Math.min(availW / base.width, availH / base.height);
    const scale = Math.min(fitScale * zoom, 8);
    const viewport = page.getViewport({ scale });

    const cssW = Math.round(viewport.width);
    const cssH = Math.round(viewport.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    shell.style.width = `${cssW}px`;
    shell.style.height = `${cssH}px`;

    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    renderTask = page.render({
      canvasContext: ctx,
      viewport,
      transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
    });

    try {
      await renderTask.promise;
    } catch (error) {
      if (error && error.name !== "RenderingCancelledException") {
        console.error(error);
      }
    } finally {
      if (seq === renderSeq) renderTask = null;
    }

    if (seq !== renderSeq) return;
    applyPlacement();
    onPageChange?.({ page: pageNumber, count: pageCount });

    // 渲染期间容器尺寸若发生变化（例如右侧面板撑高），补一次自适应
    requestAnimationFrame(() => {
      if (seq !== renderSeq || !pdfDoc) return;
      const width = body.clientWidth;
      const height = body.clientHeight;
      if (
        Math.abs(width - lastWidth) >= 2 ||
        Math.abs(height - lastHeight) >= 2
      ) {
        renderPage();
      }
    });
  }

  async function load(bytes) {
    destroy();
    const task = pdfjsLib.getDocument({
      data: bytes.slice(),
      cMapUrl: `${VENDOR_BASE}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${VENDOR_BASE}standard_fonts/`,
    });
    pdfDoc = await task.promise;
    pageCount = pdfDoc.numPages;
    pageNumber = 1;
    await renderPage();
    return pageCount;
  }

  function showPage(next) {
    if (!pdfDoc) return;
    const target = clamp(Math.round(next), 1, pageCount);
    if (target === pageNumber) {
      onPageChange?.({ page: pageNumber, count: pageCount });
      return;
    }
    pageNumber = target;
    renderPage();
  }

  function destroy() {
    renderSeq += 1;
    if (renderTask) {
      try {
        renderTask.cancel();
      } catch {
        /* 忽略 */
      }
      renderTask = null;
    }
    if (pdfDoc) {
      try {
        pdfDoc.destroy();
      } catch {
        /* 忽略 */
      }
      pdfDoc = null;
    }
    pageCount = 0;
    pageNumber = 1;
    canvas.width = 1;
    canvas.height = 1;
    canvas.style.width = "0px";
    canvas.style.height = "0px";
  }

  function rerender() {
    if (pdfDoc) renderPage();
  }

  function setZoom(next) {
    const value = Math.min(Math.max(next, 0.5), 4);
    if (Math.abs(value - zoom) < 0.001) return;
    zoom = value;
    onZoomChange?.(zoom);
    rerender();
  }

  function getZoom() {
    return zoom;
  }

  /* ---------- 拖拽 ---------- */
  sealBox.addEventListener("pointerdown", (event) => {
    if (sealBox.hidden || !pdfDoc) return;
    event.preventDefault();

    const rect = shell.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const halfW = sealBox.offsetWidth / 2 / rect.width;
    const halfH = sealBox.offsetHeight / 2 / rect.height;

    sealBox.setPointerCapture(event.pointerId);
    sealBox.classList.add("is-dragging");

    const move = (event2) => {
      const x = clamp((event2.clientX - rect.left) / rect.width, halfW, 1 - halfW);
      const y = clamp((event2.clientY - rect.top) / rect.height, halfH, 1 - halfH);
      placement = { ...placement, x, y };
      applyPlacement();
      onPlacement?.(getPlacement());
    };

    const end = () => {
      sealBox.classList.remove("is-dragging");
      sealBox.removeEventListener("pointermove", move);
      sealBox.removeEventListener("pointerup", end);
      sealBox.removeEventListener("pointercancel", end);
      onPlacement?.(getPlacement());
    };

    sealBox.addEventListener("pointermove", move);
    sealBox.addEventListener("pointerup", end);
    sealBox.addEventListener("pointercancel", end);
  });

  /* ---------- 尺寸变化：宽、高任一变化都重新适配 ---------- */
  const observer = new ResizeObserver(() => {
    const width = body.clientWidth;
    const height = body.clientHeight;
    if (!pdfDoc) {
      lastWidth = width;
      lastHeight = height;
      return;
    }
    if (Math.abs(width - lastWidth) < 2 && Math.abs(height - lastHeight) < 2) {
      return;
    }
    lastWidth = width;
    lastHeight = height;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => rerender(), 120);
  });
  observer.observe(body);

  return {
    load,
    destroy,
    showPage,
    rerender,
    setSeal,
    clearSeal,
    setPlacement,
    getPlacement,
    setZoom,
    getZoom,
    get page() {
      return pageNumber;
    },
    get pageCount() {
      return pageCount;
    },
  };
}
