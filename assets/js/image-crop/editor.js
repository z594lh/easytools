/**
 * 图片裁剪选区编辑器：支持矩形（可锁定比例）与圆形选区。
 * 选区的坐标与尺寸统一使用原图像素，渲染时按缩放比例换算。
 */

export function createCropEditor(root, onChange) {
  root.innerHTML = "";
  const stage = document.createElement("div");
  stage.className = "crop-stage";
  stage.innerHTML = `
    <img class="crop-image" alt="">
    <div class="crop-rect" hidden>
      <span class="crop-grid"></span>
      <span class="handle" data-handle="nw"></span>
      <span class="handle" data-handle="ne"></span>
      <span class="handle" data-handle="sw"></span>
      <span class="handle" data-handle="se"></span>
    </div>
    <div class="crop-circle" hidden>
      <span class="crop-cross"></span>
      <span class="handle" data-handle="se"></span>
    </div>
  `;
  root.appendChild(stage);

  const image = stage.querySelector(".crop-image");
  const rectEl = stage.querySelector(".crop-rect");
  const circleEl = stage.querySelector(".crop-circle");

  const state = {
    naturalW: 0,
    naturalH: 0,
    scale: 1,
    mode: "rect",
    ratio: null,
    rect: { x: 0, y: 0, w: 0, h: 0 },
  };

  const MIN_SIZE = 24;
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function layout() {
    if (!state.naturalW || !state.naturalH) return;
    const available = Math.max(220, (root.clientWidth || 640) - 24);
    const maxHeight = Math.min(460, Math.max(260, window.innerHeight * 0.52));
    state.scale = Math.min(available / state.naturalW, maxHeight / state.naturalH, 1.5);
    stage.style.width = `${Math.round(state.naturalW * state.scale)}px`;
    stage.style.height = `${Math.round(state.naturalH * state.scale)}px`;
  }

  function resetSelection() {
    const { naturalW: W, naturalH: H, mode, ratio } = state;
    if (!W || !H) return;

    if (mode === "circle") {
      const size = Math.min(W, H) * 0.7;
      state.rect = { x: (W - size) / 2, y: (H - size) / 2, w: size, h: size };
      return;
    }

    if (ratio) {
      let width = W * 0.82;
      let height = width / ratio;
      if (height > H * 0.82) {
        height = H * 0.82;
        width = height * ratio;
      }
      state.rect = { x: (W - width) / 2, y: (H - height) / 2, w: width, h: height };
      return;
    }

    state.rect = { x: W * 0.09, y: H * 0.09, w: W * 0.82, h: H * 0.82 };
  }

  function report() {
    const { rect, naturalW, naturalH, scale, mode, ratio } = state;
    onChange?.({
      rect: { ...rect },
      naturalW,
      naturalH,
      scale,
      mode,
      ratio,
      displayWidth: Math.round(rect.w * scale),
      displayHeight: Math.round(rect.h * scale),
    });
  }

  function render() {
    const { rect, scale, mode } = state;
    if (!state.naturalW) return;
    layout();

    const left = rect.x * scale;
    const top = rect.y * scale;
    const width = Math.max(rect.w * scale, 1);
    const height = Math.max(rect.h * scale, 1);

    rectEl.hidden = mode !== "rect";
    circleEl.hidden = mode !== "circle";

    const target = mode === "circle" ? circleEl : rectEl;
    target.style.left = `${left}px`;
    target.style.top = `${top}px`;
    target.style.width = `${width}px`;
    target.style.height = `${height}px`;

    report();
  }

  function pointerPosition(event) {
    const box = stage.getBoundingClientRect();
    return {
      x: clamp((event.clientX - box.left) / state.scale, 0, state.naturalW),
      y: clamp((event.clientY - box.top) / state.scale, 0, state.naturalH),
    };
  }

  function startMove(event) {
    const start = pointerPosition(event);
    const origin = { ...state.rect };

    const handleMove = (moveEvent) => {
      const point = pointerPosition(moveEvent);
      const dx = point.x - start.x;
      const dy = point.y - start.y;
      state.rect.x = clamp(origin.x + dx, 0, state.naturalW - origin.w);
      state.rect.y = clamp(origin.y + dy, 0, state.naturalH - origin.h);
      render();
    };

    bindDrag(handleMove);
  }

  function startResize(event, handle) {
    const start = pointerPosition(event);
    const origin = { ...state.rect };
    const ratio = state.mode === "circle" ? 1 : state.ratio;

    const handleMove = (moveEvent) => {
      const point = pointerPosition(moveEvent);
      const { naturalW: W, naturalH: H } = state;

      if (state.mode === "circle") {
        const size = clamp(Math.min(point.x - origin.x, point.y - origin.y), MIN_SIZE, Math.min(W - origin.x, H - origin.y));
        state.rect = { x: origin.x, y: origin.y, w: size, h: size };
        render();
        return;
      }

      if (!ratio) {
        let { x, y, w, h } = origin;
        if (handle === "se") {
          w = clamp(point.x - x, MIN_SIZE, W - x);
          h = clamp(point.y - y, MIN_SIZE, H - y);
        } else if (handle === "nw") {
          const right = x + w;
          const bottom = y + h;
          x = clamp(point.x, 0, right - MIN_SIZE);
          y = clamp(point.y, 0, bottom - MIN_SIZE);
          w = right - x;
          h = bottom - y;
        } else if (handle === "ne") {
          const bottom = y + h;
          w = clamp(point.x - x, MIN_SIZE, W - x);
          y = clamp(point.y, 0, bottom - MIN_SIZE);
          h = bottom - y;
        } else if (handle === "sw") {
          const right = x + w;
          x = clamp(point.x, 0, right - MIN_SIZE);
          w = right - x;
          h = clamp(point.y - y, MIN_SIZE, H - y);
        }
        state.rect = { x, y, w, h };
        render();
        return;
      }

      // 锁定比例：以水平拖动量决定尺寸，保持对角锚点不动
      let width = MIN_SIZE;

      if (handle === "se") {
        width = clamp(point.x - origin.x, MIN_SIZE, Math.min(W - origin.x, (H - origin.y) * ratio));
        state.rect = { x: origin.x, y: origin.y, w: width, h: width / ratio };
      } else if (handle === "nw") {
        const right = origin.x + origin.w;
        const bottom = origin.y + origin.h;
        width = clamp(right - point.x, MIN_SIZE, Math.min(right, bottom * ratio));
        state.rect = { x: right - width, y: bottom - width / ratio, w: width, h: width / ratio };
      } else if (handle === "ne") {
        const bottom = origin.y + origin.h;
        width = clamp(point.x - origin.x, MIN_SIZE, Math.min(W - origin.x, bottom * ratio));
        state.rect = { x: origin.x, y: bottom - width / ratio, w: width, h: width / ratio };
      } else if (handle === "sw") {
        const right = origin.x + origin.w;
        width = clamp(right - point.x, MIN_SIZE, Math.min(right, (H - origin.y) * ratio));
        state.rect = { x: right - width, y: origin.y, w: width, h: width / ratio };
      }

      render();
    };

    bindDrag(handleMove);
  }

  function bindDrag(onMove) {
    const stop = () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", stop);
      document.removeEventListener("pointercancel", stop);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", stop);
    document.addEventListener("pointercancel", stop);
  }

  stage.addEventListener("pointerdown", (event) => {
    if (!state.naturalW) return;
    event.preventDefault();

    const handle = event.target.closest(".handle");
    if (handle) {
      startResize(event, handle.dataset.handle);
      return;
    }
    if (event.target.closest(".crop-rect") || event.target.closest(".crop-circle")) {
      startMove(event);
    }
  });

  const observer = new ResizeObserver(() => {
    if (state.naturalW) render();
  });
  observer.observe(root);

  return {
    load(url, width, height) {
      state.naturalW = width;
      state.naturalH = height;
      image.src = url;
      layout();
      resetSelection();
      render();
    },
    setMode(mode) {
      state.mode = mode;
      state.ratio = mode === "circle" ? 1 : state.ratio;
      resetSelection();
      render();
    },
    setRatio(ratio) {
      state.ratio = ratio;
      resetSelection();
      render();
    },
    reset() {
      resetSelection();
      render();
    },
    getSelection() {
      const { rect, naturalW: W, naturalH: H } = state;
      const x = clamp(Math.round(rect.x), 0, W);
      const y = clamp(Math.round(rect.y), 0, H);
      const w = clamp(Math.round(rect.w), 1, W - x);
      const h = clamp(Math.round(rect.h), 1, H - y);
      return { x, y, w, h };
    },
    clear() {
      state.naturalW = 0;
      state.naturalH = 0;
      image.removeAttribute("src");
    },
  };
}
