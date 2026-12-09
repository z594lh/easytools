/**
 * 轻量 ZIP 生成器：仅依赖浏览器原生 Blob 与 CompressionStream，无需第三方库。
 * 采用标准 ZipCrypto-free 结构（本地头 + 中央目录 + EOCD），文件名使用 UTF-8。
 */

const encoder = new TextEncoder();
const MAX_UINT32 = 0xffffffff;

let crcTable = null;

function getCrcTable() {
  if (crcTable) return crcTable;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  crcTable = table;
  return table;
}

function crc32(bytes) {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, date: day };
}

async function deflateRaw(blob) {
  if (typeof CompressionStream !== "function") return null;
  try {
    const stream = blob.stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

function writeUint16(view, offset, value) {
  view.setUint16(offset, value & 0xffff, true);
}

function writeUint32(view, offset, value) {
  view.setUint32(offset, value >>> 0, true);
}

/**
 * 生成 ZIP。
 * entries: [{ name: string, blob: Blob }]
 * onProgress(done, total) 可选。
 */
export async function createZip(entries, { onProgress } = {}) {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("没有可打包的文件");
  }
  if (entries.length > 0xffff) {
    throw new Error("文件数量超过 ZIP 上限（65535 个），请分批处理");
  }

  const { time: dosTime, date: dosDate } = dosDateTime(new Date());
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const raw = new Uint8Array(await entry.blob.arrayBuffer());
    if (raw.length > MAX_UINT32) {
      throw new Error(`文件过大，无法打包：${entry.name}`);
    }
    const crc = crc32(raw);

    let payload = raw;
    let method = 0;
    const compressed = await deflateRaw(entry.blob);
    if (compressed && compressed.length < raw.length) {
      payload = compressed;
      method = 8;
    }

    const nameBytes = encoder.encode(entry.name);

    const local = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(local.buffer);
    writeUint32(localView, 0, 0x04034b50);
    writeUint16(localView, 4, 20);        // version needed
    writeUint16(localView, 6, 0x0800);    // UTF-8 文件名标记
    writeUint16(localView, 8, method);
    writeUint16(localView, 10, dosTime);
    writeUint16(localView, 12, dosDate);
    writeUint32(localView, 14, crc);
    writeUint32(localView, 18, payload.length);
    writeUint32(localView, 22, raw.length);
    writeUint16(localView, 26, nameBytes.length);
    writeUint16(localView, 28, 0);
    local.set(nameBytes, 30);

    if (offset + local.length + payload.length > MAX_UINT32) {
      throw new Error("压缩包超过 4GB，请减少文件数量后重试");
    }

    localParts.push(local, payload);

    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);
    writeUint32(centralView, 0, 0x02014b50);
    writeUint16(centralView, 4, 20);      // version made by
    writeUint16(centralView, 6, 20);      // version needed
    writeUint16(centralView, 8, 0x0800);
    writeUint16(centralView, 10, method);
    writeUint16(centralView, 12, dosTime);
    writeUint16(centralView, 14, dosDate);
    writeUint32(centralView, 16, crc);
    writeUint32(centralView, 20, payload.length);
    writeUint32(centralView, 24, raw.length);
    writeUint16(centralView, 28, nameBytes.length);
    writeUint16(centralView, 30, 0);      // extra length
    writeUint16(centralView, 32, 0);      // comment length
    writeUint16(centralView, 34, 0);      // disk number
    writeUint16(centralView, 36, 0);      // internal attrs
    writeUint32(centralView, 38, 0);      // external attrs
    writeUint32(centralView, 42, offset); // local header offset
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + payload.length;

    if (onProgress) onProgress(index + 1, entries.length);
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  writeUint32(eocdView, 0, 0x06054b50);
  writeUint16(eocdView, 4, 0);            // disk number
  writeUint16(eocdView, 6, 0);            // central directory disk
  writeUint16(eocdView, 8, entries.length);
  writeUint16(eocdView, 10, entries.length);
  writeUint32(eocdView, 12, centralSize);
  writeUint32(eocdView, 16, offset);
  writeUint16(eocdView, 20, 0);           // comment length

  return new Blob([...localParts, ...centralParts, eocd], { type: "application/zip" });
}
