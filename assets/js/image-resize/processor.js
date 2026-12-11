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

  // 宽高都填写时精确输出目标尺寸；只填一项时按原图比例计算另一项。
  if (targetWidth && targetHeight) {
    return { width: targetWidth, height: targetHeight };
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

/* ------------------------------------------------------------ PNG 调色板压缩 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, payload) {
  const out = new Uint8Array(12 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, payload.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(payload, 8);
  view.setUint32(8 + payload.length, crc32(out.subarray(4, 8 + payload.length)));
  return out;
}

async function deflateBytes(input) {
  const stream = new Blob([input]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 中位切分生成调色板，颜色数不超过 maxColors。 */
function buildPalette(data, width, height, maxColors) {
  const step = Math.max(1, Math.round(Math.sqrt((width * height) / 60000)));
  const points = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      points.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
    }
  }

  const statsOf = (list) => {
    let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
    for (const p of list) {
      if (p[0] < minR) minR = p[0];
      if (p[0] > maxR) maxR = p[0];
      if (p[1] < minG) minG = p[1];
      if (p[1] > maxG) maxG = p[1];
      if (p[2] < minB) minB = p[2];
      if (p[2] > maxB) maxB = p[2];
    }
    return { range: Math.max(maxR - minR, maxG - minG, maxB - minB), minR, maxR, minG, maxG, minB, maxB };
  };

  let boxes = [{ points, stats: statsOf(points) }];
  while (boxes.length < maxColors) {
    let best = -1;
    let bestRange = 0;
    for (let i = 0; i < boxes.length; i += 1) {
      if (boxes[i].points.length < 2) continue;
      if (boxes[i].stats.range > bestRange) {
        bestRange = boxes[i].stats.range;
        best = i;
      }
    }
    if (best < 0 || bestRange === 0) break;

    const box = boxes[best];
    const { minR, maxR, minG, maxG, minB, maxB } = box.stats;
    const dr = maxR - minR;
    const dg = maxG - minG;
    const db = maxB - minB;
    const channel = dr >= dg && dr >= db ? 0 : dg >= db ? 1 : 2;
    box.points.sort((a, b) => a[channel] - b[channel]);
    const mid = box.points.length >> 1;
    const left = box.points.slice(0, mid);
    const right = box.points.slice(mid);
    boxes.splice(
      best,
      1,
      { points: left, stats: statsOf(left) },
      { points: right, stats: statsOf(right) }
    );
  }

  return boxes.map((box) => {
    let r = 0, g = 0, b = 0, a = 0;
    for (const p of box.points) {
      r += p[0];
      g += p[1];
      b += p[2];
      a += p[3];
    }
    const count = box.points.length;
    return [Math.round(r / count), Math.round(g / count), Math.round(b / count), Math.round(a / count)];
  });
}

/** 5 位色阶查找表，把像素映射到最近的调色板颜色。 */
function buildLookup(palette) {
  const lookup = new Uint8Array(32768);
  for (let r = 0; r < 32; r += 1) {
    for (let g = 0; g < 32; g += 1) {
      for (let b = 0; b < 32; b += 1) {
        const rr = (r << 3) | 4;
        const gg = (g << 3) | 4;
        const bb = (b << 3) | 4;
        let best = 0;
        let bestDist = Infinity;
        for (let p = 0; p < palette.length; p += 1) {
          const dr = rr - palette[p][0];
          const dg = gg - palette[p][1];
          const db = bb - palette[p][2];
          const dist = dr * dr + dg * dg + db * db;
          if (dist < bestDist) {
            bestDist = dist;
            best = p;
          }
        }
        lookup[(r << 10) | (g << 5) | b] = best;
      }
    }
  }
  return lookup;
}

/** 输出 8 位索引色 PNG，体积远小于 Canvas 默认的真彩色 PNG。 */
async function encodeIndexedPng(canvas, maxColors = 256) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const palette = buildPalette(data, width, height, maxColors);
  const lookup = buildLookup(palette);

  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      raw[row + 1 + x] = lookup[key];
    }
  }

  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 3;

  const plte = new Uint8Array(palette.length * 3);
  palette.forEach((color, index) => {
    plte[index * 3] = color[0];
    plte[index * 3 + 1] = color[1];
    plte[index * 3 + 2] = color[2];
  });

  const hasAlpha = palette.some((color) => color[3] < 255);
  const trns = hasAlpha ? new Uint8Array(palette.map((color) => color[3])) : null;

  const idat = await deflateBytes(raw);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("PLTE", plte),
  ];
  if (trns) parts.push(pngChunk("tRNS", trns));
  parts.push(pngChunk("IDAT", idat), pngChunk("IEND", new Uint8Array(0)));

  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const png = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return new Blob([png], { type: "image/png" });
}

function replaceExtension(name, ext) {
  const base = String(name || "image").replace(/\.[^.]+$/, "");
  return `${base || "image"}.${ext}`;
}

/**
 * 处理单张图片。
 * options: { mode: "size"|"dimensions", targetBytes, width, height, format: "original"|"jpg"|"png"|"webp"|"bmp" }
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

      // PNG 用索引色调色板压缩，尽量保持原分辨率
      if (mime === "image/png" && typeof CompressionStream === "function") {
        for (const pngScale of [1, 0.9, 0.82, 0.75, 0.68, 0.6, 0.52, 0.44, 0.36, 0.28]) {
          const width = Math.max(1, Math.round(originalWidth * pngScale));
          const height = Math.max(1, Math.round(originalHeight * pngScale));
          const canvas = draw(bitmap, width, height, mime);
          const blob = await encodeIndexedPng(canvas, 256);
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
        throw new Error("无法压缩到目标大小，请调大目标值");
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
