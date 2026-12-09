/**
 * 使用 pdf-lib 在指定页面叠加印章图片。
 * 坐标系：placement 以页面“显示方向”为基准（x/y 为印章中心，w 为宽度占比），
 * 这里负责换算 PDF 原始坐标系，并处理 /Rotate 90/180/270 的页面。
 */

import { PDFDocument, degrees } from "../../vendor/pdf-lib.esm.min.js";

function normalizeRotation(angle) {
  const value = ((Math.round(angle) % 360) + 360) % 360;
  return [0, 90, 180, 270].includes(value) ? value : 0;
}

function drawSeal(page, image, aspect, placement) {
  const { width: pageWidth, height: pageHeight } = page.getSize();
  const rotation = normalizeRotation(page.getRotation().angle);
  const swapped = rotation === 90 || rotation === 270;

  const displayWidth = swapped ? pageHeight : pageWidth;
  const displayHeight = swapped ? pageWidth : pageHeight;

  const sealDisplayWidth = placement.w * displayWidth;
  const sealDisplayHeight = sealDisplayWidth * aspect;

  let centerX;
  let centerY;
  if (rotation === 0) {
    centerX = placement.x * pageWidth;
    centerY = pageHeight - placement.y * pageHeight;
  } else if (rotation === 90) {
    centerX = pageWidth * placement.y;
    centerY = pageHeight * placement.x;
  } else if (rotation === 180) {
    centerX = pageWidth * (1 - placement.x);
    centerY = pageHeight * placement.y;
  } else {
    centerX = pageWidth * (1 - placement.y);
    centerY = pageHeight * (1 - placement.x);
  }

  const boxWidth = swapped ? sealDisplayHeight : sealDisplayWidth;
  const boxHeight = swapped ? sealDisplayWidth : sealDisplayHeight;

  let x;
  let y;
  let width;
  let height;
  if (rotation === 0) {
    x = centerX - boxWidth / 2;
    y = centerY - boxHeight / 2;
    width = boxWidth;
    height = boxHeight;
  } else if (rotation === 90) {
    x = centerX + boxWidth / 2;
    y = centerY - boxHeight / 2;
    width = boxHeight;
    height = boxWidth;
  } else if (rotation === 180) {
    x = centerX + boxWidth / 2;
    y = centerY + boxHeight / 2;
    width = boxWidth;
    height = boxHeight;
  } else {
    x = centerX - boxWidth / 2;
    y = centerY + boxHeight / 2;
    width = boxHeight;
    height = boxWidth;
  }

  page.drawImage(image, {
    x,
    y,
    width,
    height,
    rotate: degrees(rotation),
  });
}

export async function probePdf(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc.getPageCount();
}

/**
 * @param {Object} options
 * @param {Uint8Array} options.bytes 原始 PDF
 * @param {Uint8Array} options.sealBytes 印章图片数据
 * @param {string} options.sealMime image/png 或 image/jpeg
 * @param {{x:number,y:number,w:number}} options.placement
 * @param {number[]} options.pages 1 基页码数组
 * @returns {Promise<Uint8Array>}
 */
export async function stampPdf({ bytes, sealBytes, sealMime, placement, pages }) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const image =
    sealMime === "image/jpeg"
      ? await doc.embedJpg(sealBytes)
      : await doc.embedPng(sealBytes);

  const aspect = image.height / image.width;
  const docPages = doc.getPages();

  for (const pageNumber of pages) {
    const page = docPages[pageNumber - 1];
    if (page) drawSeal(page, image, aspect, placement);
  }

  return doc.save();
}
