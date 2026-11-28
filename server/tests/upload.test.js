// Upload middleware tests. Requirements: FR-1.1, FR-1.2. (Sprint 2)
// The middleware is mounted on a tiny throwaway app, since no real route uses it yet.
import { describe, it, expect, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import { rm } from 'node:fs/promises';
import { makeUpload, describeLimit, UPLOAD_DIR } from '../middleware/upload.js';

const app = express();
app.post('/up', makeUpload(1), (req, res) => res.json({ stored: req.file.filename, size: req.file.size }));
app.post('/up-odd', makeUpload(500 / 1024 + 1e-7), (req, res) => res.json({ size: req.file.size })); // 500 KB as the builder saves it: not a whole number of bytes
app.post('/up-small', makeUpload(0.5), (req, res) => res.json({ size: req.file.size })); // a 512 KB limit
app.use((err, req, res, next) => res.status(500).json({ error: 'unexpected' })); // eslint-disable-line no-unused-vars

const saved = [];
afterAll(async () => {
  for (const name of saved) await rm(`${UPLOAD_DIR}${name}`, { force: true });
});

describe('makeUpload(1) - 1 MB limit', () => {
  it('uses a real folder path (no URL-encoded characters such as %20)', () => {
    expect(UPLOAD_DIR).not.toContain('%');
    expect(UPLOAD_DIR.endsWith('/server/uploads/')).toBe(true);
  });

  it('accepts a small file and stores it under a random name', async () => {
    const res = await request(app).post('/up').attach('file', Buffer.alloc(1000, 'a'), '../../evil.txt');
    expect(res.status).toBe(200);
    saved.push(res.body.stored);
    expect(res.body.stored).toMatch(/^[0-9a-f-]{36}$/); // not the visitor's file name
    expect(res.body.size).toBe(1000);
  });

  it('rejects a file over the limit with HTTP 400', async () => {
    const res = await request(app).post('/up').attach('file', Buffer.alloc(2 * 1024 * 1024, 'a'), 'big.bin');
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('too large');
  });
});

describe('a limit under 1 MB (the builder lets the admin choose KB)', () => {
  it('describes limits in KB or MB', () => {
    expect(describeLimit(0.5)).toBe('512 KB');
    expect(describeLimit(5)).toBe('5 MB');
  });
  it('enforces 512 KB and names it in the message', async () => {
    const ok = await request(app).post('/up-small').attach('file', Buffer.alloc(500 * 1024, 'a'), 'ok.bin');
    expect(ok.status).toBe(200);
    const big = await request(app).post('/up-small').attach('file', Buffer.alloc(600 * 1024, 'a'), 'big.bin');
    expect(big.status).toBe(400);
    expect(big.body.error).toContain('max 512 KB');
  });
  it('accepts a limit that is not a whole number of bytes (500 KB saved as 0.488281 MB)', async () => {
    const ok = await request(app).post('/up-odd').attach('file', Buffer.alloc(400 * 1024, 'a'), 'ok.bin');
    expect(ok.status).toBe(200);
    const big = await request(app).post('/up-odd').attach('file', Buffer.alloc(600 * 1024, 'a'), 'big.bin');
    expect(big.status).toBe(400);
  });
});
