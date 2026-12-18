import path from 'node:path';
import { Readable } from 'node:stream';
import { Router } from 'express';
import { safeFetchExternal } from '../services/ssrfGuard.ts';

export const downloadsRouter = Router();

const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024; // 25 MB safety cap for web proxy

function sanitizeDownloadFilename(rawName: string): string {
  const base = path.basename(rawName || 'download').replace(/[^\w.\-() ]+/g, '_');
  return base || 'ifie-download.bin';
}

downloadsRouter.get('/proxy', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const requestedName = typeof req.query.filename === 'string' ? req.query.filename : '';

  if (!rawUrl) {
    res.status(400).json({ ok: false, error: 'Missing download url' });
    return;
  }

  try {
    const { response, finalUrl } = await safeFetchExternal(rawUrl, {
      method: 'GET',
      timeoutMs: 15000,
      accept: '*/*',
    });

    if (!response.ok) {
      res.status(response.status).json({ ok: false, error: `Upstream returned ${response.status}` });
      return;
    }

    const contentLengthHeader = response.headers.get('content-length');
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : 0;
    if (contentLength > MAX_DOWNLOAD_BYTES) {
      res.status(413).json({
        ok: false,
        error: 'File exceeds the 25 MB web proxy download limit. Open directly or use Android native downloader.',
      });
      return;
    }

    const urlPathName = new URL(finalUrl).pathname.split('/').pop() || 'download';
    const safeName = sanitizeDownloadFilename(requestedName || urlPathName);
    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (contentLength > 0) {
      res.setHeader('Content-Length', String(contentLength));
    }

    if (!response.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(response.body as unknown as import('node:stream/web').ReadableStream);
    let transferred = 0;
    nodeStream.on('data', (chunk: Buffer) => {
      transferred += chunk.length;
      if (transferred > MAX_DOWNLOAD_BYTES) {
        nodeStream.destroy(new Error('Download size limit exceeded'));
      }
    });
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: 'Stream interrupted' });
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Download failed',
    });
  }
});
