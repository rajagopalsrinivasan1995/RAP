import * as pdfjs from './vendor/pdfjs-dist/build/pdf.min.mjs';
import { paintMarkup } from './markup.js';

const dependencyPath = new URL('./vendor/pdfjs-dist/', import.meta.url);
pdfjs.GlobalWorkerOptions.workerSrc = new URL('build/pdf.worker.min.mjs', dependencyPath).href;

export function loadDocument(bytes) {
  return pdfjs.getDocument({
    data: bytes.slice(),
    cMapUrl: new URL('cmaps/', dependencyPath).href,
    standardFontDataUrl: new URL('standard_fonts/', dependencyPath).href,
    isEvalSupported: false,
  });
}

export function createCanvas(viewport, multiplier) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width * multiplier));
  canvas.height = Math.max(1, Math.ceil(viewport.height * multiplier));
  return canvas;
}

export function renderPage(page, scale, region) {
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(region ?? viewport, 1);
  const transform = region ? [1, 0, 0, 1, -region.x, -region.y] : undefined;
  const task = page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport, transform });
  return { canvas, task };
}

export async function exportDocument(active, data) {
  if (!data.markups.length) return active.bytes;
  const { PDFDocument, degrees } = globalThis.PDFLib;
  const pdf = await PDFDocument.load(active.bytes, { updateMetadata: false });
  const pages = pdf.getPages();

  // Map the overlay back to the original page's crop box and rotation.
  for (const pageNumber of new Set(data.markups.map(markup => markup.page))) {
    const sourcePage = await active.pdf.getPage(pageNumber);
    const viewport = sourcePage.getViewport({ scale: 1 });
    const pixelRatio = Math.min(2.5, 3800 / Math.max(viewport.width, viewport.height));
    const canvas = createCanvas(viewport, pixelRatio);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / viewport.width, canvas.height / viewport.height);
    data.markups.filter(markup => markup.page === pageNumber).forEach(markup => {
      paintMarkup(ctx, markup, viewport, data.scales[pageNumber], { exported: true });
    });

    const [x, y] = viewport.convertToPdfPoint(0, viewport.height);
    const [rightX, rightY] = viewport.convertToPdfPoint(viewport.width, viewport.height);
    const [topX, topY] = viewport.convertToPdfPoint(0, 0);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('The markup layer could not be rendered.');
    const image = await pdf.embedPng(await png.arrayBuffer());
    pages[pageNumber - 1].drawImage(image, {
      x, y,
      width: Math.hypot(rightX - x, rightY - y),
      height: Math.hypot(topX - x, topY - y),
      rotate: degrees(Math.atan2(rightY - y, rightX - x) * 180 / Math.PI),
    });
  }
  return pdf.save();
}
