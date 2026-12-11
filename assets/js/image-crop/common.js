/** 裁剪工具共用：文件读取、画布导出与下载。 */

const EXT_BY_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function extensionFor(mime) {
  return EXT_BY_MIME[mime] || "png";
}

export function supportedMime(type) {
  const value = String(type || "").toLowerCase();
  if (value === "image/jpeg" || value === "image/jpg") return "image/jpeg";
  if (value === "image/png") return "image/png";
  if (value === "image/webp") return "image/webp";
  return "";
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function baseName(name) {
  return String(name || "image").replace(/\.[^.]+$/, "") || "image";
}

async function encode(canvas, mime) {
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("图片导出失败"))), mime, 0.92);
  });
  return blob;
}

/** 矩形裁剪，返回 Blob。 */
export async function cropRect(image, rect, mime) {
  const width = Math.max(1, Math.round(rect.w));
  const height = Math.max(1, Math.round(rect.h));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  if (mime === "image/jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h, 0, 0, width, height);
  return encode(canvas, mime);
}

/** 圆形裁剪，返回 Blob。transparent 为 true 时输出透明 PNG。 */
export async function cropCircle(image, rect, size, { transparent, mime }) {
  const output = Math.max(1, Math.round(size));
  const canvas = document.createElement("canvas");
  canvas.width = output;
  canvas.height = output;
  const ctx = canvas.getContext("2d");

  if (!transparent) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, output, output);
  }

  const radius = output / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(radius, radius, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h, 0, 0, output, output);
  ctx.restore();

  const type = transparent ? "image/png" : mime === "image/png" || mime === "image/webp" ? mime : "image/jpeg";
  return encode(canvas, type);
}
