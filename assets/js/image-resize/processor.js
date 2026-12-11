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

/* ------------------------------------------------------------ DPI 元数据 */

function readUint32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0
  );
}

/** 写入 PNG 的 pHYs 块（像素/米）。 */
async function setPngDpi(blob, dpi) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const ppm = Math.round(dpi / 0.0254);
  const data = new Uint8Array(9);
  const view = new DataView(data.buffer);
  view.setUint32(0, ppm);
  view.setUint32(4, ppm);
  data[8] = 1;
  const phys = pngChunk("pHYs", data);

  const parts = [bytes.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const total = 12 + length;
    if (offset + total > bytes.length) break;
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    if (type !== "pHYs") {
      parts.push(bytes.subarray(offset, offset + total));
      if (type === "IHDR") parts.push(phys);
    }
    offset += total;
    if (type === "IEND") break;
  }
  return new Blob(parts, { type: "image/png" });
}

/** 修改 EXIF 中的 XResolution / YResolution / ResolutionUnit。 */
function patchExif(bytes, dataStart, segEnd, dpi) {
  const tiff = dataStart + 6;
  if (tiff + 8 > segEnd) return;

  const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
  const read16 = (offset) =>
    little ? bytes[offset] | (bytes[offset + 1] << 8) : (bytes[offset] << 8) | bytes[offset + 1];
  const read32 = (offset) =>
    little
      ? (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0
      : ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
  const write16 = (offset, value) => {
    if (little) {
      bytes[offset] = value & 0xff;
      bytes[offset + 1] = (value >> 8) & 0xff;
    } else {
      bytes[offset] = (value >> 8) & 0xff;
      bytes[offset + 1] = value & 0xff;
    }
  };
  const write32 = (offset, value) => {
    if (little) {
      bytes[offset] = value & 0xff;
      bytes[offset + 1] = (value >> 8) & 0xff;
      bytes[offset + 2] = (value >> 16) & 0xff;
      bytes[offset + 3] = (value >> 24) & 0xff;
    } else {
      bytes[offset] = (value >> 24) & 0xff;
      bytes[offset + 1] = (value >> 16) & 0xff;
      bytes[offset + 2] = (value >> 8) & 0xff;
      bytes[offset + 3] = value & 0xff;
    }
  };

  if (read16(tiff + 2) !== 0x002a) return;
  const ifd = tiff + read32(tiff + 4);
  if (ifd + 2 > segEnd) return;

  const count = read16(ifd);
  for (let i = 0; i < count; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > segEnd) break;
    const tag = read16(entry);
    if (tag === 0x011a || tag === 0x011b) {
      const valueOffset = tiff + read32(entry + 8);
      if (valueOffset + 8 <= segEnd) {
        write32(valueOffset, dpi);
        write32(valueOffset + 4, 1);
      }
    } else if (tag === 0x0128) {
      write16(entry + 8, 2);
    }
  }
}

/** 写入 JPEG 的 JFIF / EXIF 分辨率（英寸）。 */
async function setJpegDpi(blob, dpi) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return blob;

  let offset = 2;
  let hasJfif = false;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xda) break;
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2) break;
    const dataStart = offset + 4;
    const segEnd = offset + 2 + length;
    if (segEnd > bytes.length) break;

    if (
      marker === 0xe0 &&
      dataStart + 12 <= segEnd &&
      bytes[dataStart] === 0x4a &&
      bytes[dataStart + 1] === 0x46 &&
      bytes[dataStart + 2] === 0x49 &&
      bytes[dataStart + 3] === 0x46 &&
      bytes[dataStart + 4] === 0x00
    ) {
      bytes[dataStart + 7] = 1;
      bytes[dataStart + 8] = (dpi >> 8) & 0xff;
      bytes[dataStart + 9] = dpi & 0xff;
      bytes[dataStart + 10] = (dpi >> 8) & 0xff;
      bytes[dataStart + 11] = dpi & 0xff;
      hasJfif = true;
    } else if (
      marker === 0xe1 &&
      dataStart + 6 <= segEnd &&
      bytes[dataStart] === 0x45 &&
      bytes[dataStart + 1] === 0x78 &&
      bytes[dataStart + 2] === 0x69 &&
      bytes[dataStart + 3] === 0x66 &&
      bytes[dataStart + 4] === 0x00 &&
      bytes[dataStart + 5] === 0x00
    ) {
      patchExif(bytes, dataStart, segEnd, dpi);
    }
    offset = segEnd;
  }

  if (hasJfif) return new Blob([bytes], { type: "image/jpeg" });

  const header = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x01, 0x01,
    (dpi >> 8) & 0xff, dpi & 0xff,
    (dpi >> 8) & 0xff, dpi & 0xff,
    0x00, 0x00,
  ]);
  const out = new Uint8Array(bytes.length + header.length);
  out.set(bytes.subarray(0, 2), 0);
  out.set(header, 2);
  out.set(bytes.subarray(2), 2 + header.length);
  return new Blob([out], { type: "image/jpeg" });
}

/** 写入 BMP 头中的像素/米。 */
async function setBmpDpi(blob, dpi) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length < 46) return blob;
  const view = new DataView(bytes.buffer);
  const ppm = Math.round(dpi / 0.0254);
  view.setUint32(38, ppm, true);
  view.setUint32(42, ppm, true);
  return new Blob([bytes], { type: "image/bmp" });
}

async function applyDpi(blob, mime, dpi) {
  if (!dpi) return blob;
  if (mime === "image/png") return setPngDpi(blob, dpi);
  if (mime === "image/jpeg") return setJpegDpi(blob, dpi);
  if (mime === "image/bmp") return setBmpDpi(blob, dpi);
  return blob;
}

/**
 * 处理单张图片。
 * options: { mode: "size"|"dimensions", targetBytes, width, height, dpi, format: "original"|"jpg"|"png"|"webp"|"bmp" }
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

    const finish = async (result) => {
      if (!options.dpi) return result;
      try {
        return { ...result, blob: await applyDpi(result.blob, result.mime, options.dpi) };
      } catch {
        return result;
      }
    };

    if (options.mode === "size") {
      const targetBytes = Math.max(1, Math.round(options.targetBytes));
      if (sameType && file.size <= targetBytes) {
        return finish({
          blob: file,
          name: file.name,
          width: originalWidth,
          height: originalHeight,
          mime,
          quality: null,
          unchanged: true,
        });
      }

      // PNG 用索引色调色板压缩，尽量保持原分辨率
      if (mime === "image/png" && typeof CompressionStream === "function") {
        for (const pngScale of [1, 0.9, 0.82, 0.75, 0.68, 0.6, 0.52, 0.44, 0.36, 0.28]) {
          const width = Math.max(1, Math.round(originalWidth * pngScale));
          const height = Math.max(1, Math.round(originalHeight * pngScale));
          const canvas = draw(bitmap, width, height, mime);
          const blob = await encodeIndexedPng(canvas, 256);
          if (blob.size <= targetBytes) {
            return finish({
              blob,
              name: replaceExtension(file.name, EXT_BY_MIME[mime]),
              width,
              height,
              mime,
              quality: null,
              unchanged: false,
            });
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
            return finish({
              blob: found.blob,
              name: replaceExtension(file.name, EXT_BY_MIME[mime]),
              width,
              height,
              mime,
              quality: found.quality,
              unchanged: false,
            });
          }
        } else {
          const blob = await encodeCanvas(canvas, mime, 1);
          if (blob.size <= targetBytes) {
            return finish({
              blob,
              name: replaceExtension(file.name, EXT_BY_MIME[mime]),
              width,
              height,
              mime,
              quality: null,
              unchanged: false,
            });
          }
        }
        scale *= 0.82;
      }
      throw new Error("无法压缩到目标大小，请调大目标值");
    }

    const size = fitDimensions(originalWidth, originalHeight, options);
    const canvas = draw(bitmap, size.width, size.height, mime);
    const blob = await encodeCanvas(canvas, mime, 0.92);

    return finish({
      blob,
      name: replaceExtension(file.name, EXT_BY_MIME[mime]),
      width: size.width,
      height: size.height,
      mime,
      quality: mime === "image/jpeg" || mime === "image/webp" ? 0.92 : null,
      unchanged: false,
    });
  } finally {
    bitmap.close?.();
  }
}
