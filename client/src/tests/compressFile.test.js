// compressFile.test.js - the parts of the compressor that need no real canvas.
// The actual shrinking (canvas, PDF pages) is checked by hand in a real browser.
import { describe, it, expect } from 'vitest';
import { canCompress, compressFile, formatSize, renamedTo, IMAGE_STEPS, PDF_STEPS } from '../components/FormFill/compressFile.js';

const fakeFile = (name, type, bytes) => new File([new Uint8Array(bytes)], name, { type });

describe('compressFile', () => {
  it('only offers to compress images and PDFs', () => {
    expect(canCompress(fakeFile('a.jpg', 'image/jpeg', 1))).toBe(true);
    expect(canCompress(fakeFile('a.png', 'image/png', 1))).toBe(true);
    expect(canCompress(fakeFile('a.pdf', 'application/pdf', 1))).toBe(true);
    expect(canCompress(fakeFile('a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 1))).toBe(false);
    expect(canCompress(fakeFile('a.gif', 'image/gif', 1))).toBe(false);
  });

  it('leaves a file alone when it is already under the limit', async () => {
    const f = fakeFile('small.jpg', 'image/jpeg', 100);
    const out = await compressFile(f, 1000);
    expect(out.file).toBe(f);
    expect(out.note).toBe('');
  });

  it('leaves an over-limit file of another type alone (the normal "too large" error then shows)', async () => {
    const f = fakeFile('big.docx', 'application/msword', 5000);
    const out = await compressFile(f, 1000);
    expect(out.file).toBe(f);
    expect(out.note).toBe('');
  });

  it('falls back to the original when compression cannot run or fails', async () => {
    const f = fakeFile('broken.pdf', 'application/pdf', 5000); // not a real PDF
    const out = await compressFile(f, 1000);
    expect(out.file).toBe(f);
    expect(out.note).toBe('');
  });

  it('renames and formats sizes for the message', () => {
    expect(renamedTo('photo.png', 'jpg')).toBe('photo.jpg');
    expect(renamedTo('my.holiday.photo.webp', 'jpg')).toBe('my.holiday.photo.jpg');
    expect(renamedTo('noext', 'jpg')).toBe('noext.jpg');
    expect(formatSize(6.2 * 1024 * 1024)).toBe('6.2 MB');
    expect(formatSize(900 * 1024)).toBe('900 KB');
  });

  it('tries smaller and smaller settings, never bigger ones', () => {
    for (let i = 1; i < IMAGE_STEPS.length; i++) {
      const [s0, q0] = IMAGE_STEPS[i - 1];
      const [s1, q1] = IMAGE_STEPS[i];
      expect(s1 <= s0 && q1 <= q0).toBe(true);
    }
    for (let i = 1; i < PDF_STEPS.length; i++) {
      expect(PDF_STEPS[i][0] <= PDF_STEPS[i - 1][0] && PDF_STEPS[i][1] <= PDF_STEPS[i - 1][1]).toBe(true);
    }
  });
});
