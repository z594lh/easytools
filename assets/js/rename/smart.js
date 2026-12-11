/**
 * PDF 文本与元数据提取，供“智能识别”规则使用。
 */

import * as pdfjsLib from "../../vendor/pdfjs/pdf.min.mjs";

const VENDOR_BASE = new URL("../../vendor/pdfjs/", import.meta.url).href;

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "../../vendor/pdfjs/pdf.worker.min.mjs",
  import.meta.url
).href;

export function isPdfName(name) {
  return /\.pdf$/i.test(String(name ?? ""));
}

function clean(text) {
  return String(text ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

/** 依据 y 坐标把文本片段拼成行。 */
function buildLines(items) {
  const lines = [];
  let current = null;
  for (const item of items) {
    const text = item.str;
    if (!text) {
      if (item.hasEOL) current = null;
      continue;
    }
    const y = Math.round(item.transform?.[5] ?? 0);
    if (!current || Math.abs(current.y - y) > 2) {
      current = { y, text };
      lines.push(current);
    } else {
      current.text += text;
    }
  }
  return lines.map((line) => clean(line.text)).filter(Boolean);
}

function pickTitle(lines) {
  const candidate = lines.find((line) => {
    return line.length >= 2 && line.length <= 60 && !/^[\d\s.,，。:：\-\/]+$/.test(line);
  });
  return candidate || "";
}

function parseInvoice(text) {
  const isInvoice = /发票|价税合计|发票代码|发票号码|税务/.test(text);
  if (!isInvoice) return { isInvoice: false, value: "" };

  const numberMatch =
    text.match(/发票号码[：:\s]*([0-9]{8,20})/) ||
    text.match(/号码[：:\s]*([0-9]{8,20})/);
  const dateMatch =
    text.match(/开票日期[：:\s]*(\d{4})\s*[年\-\/.]\s*(\d{1,2})\s*[月\-\/.]\s*(\d{1,2})/) ||
    text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);

  const number = numberMatch ? numberMatch[1] : "";
  const date = dateMatch
    ? `${dateMatch[1]}-${String(dateMatch[2]).padStart(2, "0")}-${String(dateMatch[3]).padStart(2, "0")}`
    : "";

  let value = "";
  if (number && date) value = `${number}_${date}`;
  else if (number) value = number;
  else if (date) value = `发票_${date}`;

  return { isInvoice: true, value };
}

/**
 * 读取 PDF 第一页文本与标题元数据。
 * 返回 { title, invoice, isInvoice }；解析失败抛错由调用方处理。
 */
export async function readPdfInfo(blob) {
  const data = new Uint8Array(await blob.arrayBuffer());
  const doc = await pdfjsLib.getDocument({
    data,
    cMapUrl: `${VENDOR_BASE}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${VENDOR_BASE}standard_fonts/`,
  }).promise;

  try {
    let metaTitle = "";
    try {
      const meta = await doc.getMetadata();
      metaTitle = clean(meta?.info?.Title);
    } catch {
      metaTitle = "";
    }

    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    const lines = buildLines(content.items || []);
    const text = lines.join("\n");
    const invoice = parseInvoice(text);
    const title = metaTitle || pickTitle(lines);

    return { title, invoice: invoice.value, isInvoice: invoice.isInvoice };
  } finally {
    try {
      await doc.destroy();
    } catch {
      /* 释放失败不影响结果 */
    }
  }
}
