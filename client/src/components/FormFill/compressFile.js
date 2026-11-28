// compressFile.js - shrinks an over-limit upload in the browser, before it is sent. (FR-2.1 file fields)
// Plain functions, no React. Nothing here is sent anywhere: the file never leaves the person's
// computer until the normal upload, so the privacy notice stays true.
//
// Images: draw the picture smaller on a hidden canvas and save it as JPEG.
// PDFs:   draw every page as a JPEG picture and build a new PDF from those pictures.
//         This gives big savings but the text in the new PDF is a picture, not selectable text.

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PDF_PAGES = 40; // each page is drawn on a canvas, so very long PDFs would freeze the tab

// Each step is a little smaller than the one before: [scale of the original size, JPEG quality].
export const IMAGE_STEPS = [[1, 0.85], [1, 0.7], [0.8, 0.7], [0.65, 0.65], [0.5, 0.6], [0.35, 0.55]];
export const PDF_STEPS = [[1.5, 0.7], [1.2, 0.6], [1, 0.5], [0.8, 0.45], [0.6, 0.4]]; // render scale, quality

export function canCompress(file) {
  return IMAGE_TYPES.includes(file.type) || file.type === 'application/pdf';
}

// "photo.png" -> "photo.jpg" (the output is always a JPEG for images)
export function renamedTo(name, ext) {
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name}.${ext}`;
}

export function formatSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const toBlob = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

async function compressImage(file, maxBytes) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  for (const [scale, quality] of IMAGE_STEPS) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.fillStyle = '#fff'; // JPEG has no transparency: a transparent PNG would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await toBlob(canvas, quality);
    if (blob && blob.size <= maxBytes) return new File([blob], renamedTo(file.name, 'jpg'), { type: 'image/jpeg' });
  }
  return null; // even the smallest step was too big
}

async function compressPdf(file, maxBytes) {
  // loaded only now, so people who never upload a PDF never download these two libraries
  const [pdfjs, { PDFDocument }, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdf-lib'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const source = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  if (source.numPages > MAX_PDF_PAGES) return null;

  for (const [scale, quality] of PDF_STEPS) {
    const out = await PDFDocument.create();
    for (let n = 1; n <= source.numPages; n++) {
      const page = await source.getPage(n);
      const size = page.getViewport({ scale: 1 }); // the page's real size in points
      const view = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(view.width);
      canvas.height = Math.round(view.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: view, background: '#fff' }).promise;
      const jpg = await out.embedJpg(await (await toBlob(canvas, quality)).arrayBuffer());
      out.addPage([size.width, size.height]).drawImage(jpg, { x: 0, y: 0, width: size.width, height: size.height });
    }
    const bytes = await out.save();
    if (bytes.length <= maxBytes) return new File([bytes], file.name, { type: 'application/pdf' });
  }
  return null;
}

// Returns { file, note }.
//  - file is the one to upload (the original when nothing was done or nothing worked)
//  - note is a plain-words message for the person, or '' when there is nothing to say
export async function compressFile(file, maxBytes) {
  if (file.size <= maxBytes || !canCompress(file)) return { file, note: '' };
  try {
    const small = file.type === 'application/pdf' ? await compressPdf(file, maxBytes) : await compressImage(file, maxBytes);
    if (!small) return { file, note: '' }; // still too big: the normal "file is too large" message shows
    return { file: small, note: `Compressed ${formatSize(file.size)} to ${formatSize(small.size)}.` };
  } catch {
    return { file, note: '' }; // a broken or password-protected file: fall back to the normal message
  }
}
