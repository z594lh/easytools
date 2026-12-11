/**
 * 图片压缩与缩放引擎（纯浏览器端，无上传）。
 * 按目标大小压缩时使用质量二分 + 逐级缩小尺寸逼近目标。
 */

const MIME_BY_FORMAT = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  bmp: "image/bmp",
};

const EXT_BY_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/bmp": "bmp",
};

function normalizeType(type) {
  const value = String(type || "").toLowerCase();
  if (value === "image/jpg") return "image/jpeg";
  return value;
}

function encodableMime(originalType) {
  const type = normalizeType(originalType);
  if (type === "image/jpeg" || type === "image/png" || type === "image/webp" || type === "image/bmp") {
    return type;
  }
  return "image/png";
}

function createCanvas(width, height) {
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function draw(bitmap, width, height, mime) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (mime === "image/jpeg" || mime === "image/bmp") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

async function encodeCanvas(canvas, mime, quality) {
  if (mime === "image/bmp") return encodeBmp(canvas);
  if (typeof canvas.convertToBlob === "function") {
    return canvas.convertToBlob({ type: mime, quality });
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
  if (!blob) throw new Error("当前浏览器不支持该输出格式");
  return blob;
}

/** 24 位 BMP 编码（自下而上写入像素行）。 */
function encodeBmp(canvas) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelSize = rowSize * height;
  const buffer = new ArrayBuffer(54 + pixelSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  view.setUint8(0, 0x42);
  view.setUint8(1, 0x4d);
  view.setUint32(2, 54 + pixelSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelSize, true);
  view.setUint32(38, 2835, true);
  view.setUint32(42, 2835, true);

  for (let y = 0; y < height; y += 1) {
    let offset = 54 + (height - 1 - y) * rowSize;
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      bytes[offset] = data[index + 2];
      bytes[offset + 1] = data[index + 1];
      bytes[offset + 2] = data[index];
      offset += 3;
    }
  }

  return new Blob([buffer], { type: "image/bmp" });
}

function fitDimensions(width, height, options) {
  const targetWidth = Math.max(0, Number.parseInt(options.width, 10) || 0);
  const targetHeight = Math.max(0, Number.parseInt(options.height, 10) || 0);

  if (!targetWidth && !targetHeight) return { width, height };

  if (!options.keepRatio) {
    return { width: targetWidth || width, height: targetHeight || height };
  }
  if (targetWidth && targetHeight) {
    const scale = Math.min(targetWidth / width, targetHeight / height);
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    };
  }
  if (targetWidth) {
    return { width: targetWidth, height: Math.max(1, Math.round((height * targetWidth) / width)) };
  }
  return { width: Math.max(1, Math.round((width * targetHeight) / height)), height: targetHeight };
}

/** 质量二分，返回不超过目标大小的最佳结果。 */
async function searchQuality(canvas, mime, targetBytes) {
  let best = null;
  let low = 0.25;
  let high = 0.94;

  const first = await encodeCanvas(canvas, mime, high);
  if (first.size <= targetBytes) return { blob: first, quality: high };

  for (let round = 0; round < 6; round += 1) {
    const mid = (low + high) / 2;
    const blob = await encodeCanvas(canvas, mime, mid);
    if (blob.size <= targetBytes) {
      best = { blob, quality: mid };
      low = mid;
    } else {
      high = mid;
    }
  }
  return best;
}

function replaceExtension(name, ext) {
  const base = String(name || "image").replace(/\.[^.]+$/, "");
  return `${base || "image"}.${ext}`;
}

/**
 * 处理单张图片。
 * options: { mode: "size"|"dimensions", targetBytes, width, height, keepRatio, format: "original"|"jpg"|"png"|"webp"|"bmp" }
 * 返回 { blob, name, width, height, mime, quality, unchanged }
 */
export async function processImage(file, options) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error("无法读取图片，请确认文件格式");
    }
  }

  try {
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const mime = options.format === "original" ? encodableMime(file.type) : MIME_BY_FORMAT[options.format];
    const sameType = normalizeType(file.type) === mime;

    if (options.mode === "size") {
      const targetBytes = Math.max(1, Math.round(options.targetBytes));
      if (sameType && file.size <= targetBytes) {
        return {
          blob: file,
          name: file.name,
          width: originalWidth,
          height: originalHeight,
          mime,
          quality: null,
          unchanged: true,
        };
      }

      let scale = 1;
      for (let round = 0; round < 8; round += 1) {
        const width = Math.max(1, Math.round(originalWidth * scale));
        const height = Math.max(1, Math.round(originalHeight * scale));
        const canvas = draw(bitmap, width, height, mime);

        if (mime === "image/jpeg" || mime === "image/webp") {
          const found = await searchQuality(canvas, mime, targetBytes);
          if (found) {
            return {
              blob: found.blob,
              name: replaceExtension(file.name, EXT_BY_MIME[mime]),
              width,
              height,
              mime,
              quality: found.quality,
              unchanged: false,
            };
          }
        } else {
          const blob = await encodeCanvas(canvas, mime, 1);
          if (blob.size <= targetBytes) {
            return {
              blob,
              name: replaceExtension(file.name, EXT_BY_MIME[mime]),
              width,
              height,
              mime,
              quality: null,
              unchanged: false,
            };
          }
        }
        scale *= 0.82;
      }
      throw new Error("无法压缩到目标大小，请调大目标值");
    }

    const size = fitDimensions(originalWidth, originalHeight, options);
    const canvas = draw(bitmap, size.width, size.height, mime);
    const blob = await encodeCanvas(canvas, mime, 0.92);

    return {
      blob,
      name: replaceExtension(file.name, EXT_BY_MIME[mime]),
      width: size.width,
      height: size.height,
      mime,
      quality: mime === "image/jpeg" || mime === "image/webp" ? 0.92 : null,
      unchanged: false,
    };
  } finally {
    bitmap.close?.();
  }
}
