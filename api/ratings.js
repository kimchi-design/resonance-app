/**
 * /api/ratings — stores a listening-study submission.
 *
 * POST JSON from the study page (public/eval/<date>/) → one file in Vercel
 * Blob at ratings/<test>/<timestamp>-<random>.json. Read back with
 * `node tools/eval/tally.mjs <date>` using the same token.
 *
 * Why Blob: free tier, no schema, no new infrastructure to run, and the
 * study is a bounded experiment — a file per submission is exactly the
 * right shape. Needs BLOB_READ_WRITE_TOKEN (created when the Blob store
 * was connected to the project).
 *
 * Runtime: Node.js, NOT Edge. The other /api functions are Edge because
 * they are thin proxies with no dependencies; `@vercel/blob` needs Node
 * built-ins (stream, zlib, net) that the Edge bundler rejects — that was
 * the "referencing unsupported modules" build failure. The Node runtime
 * is the default for an api/*.js file with no `config.runtime`.
 *
 * What is stored: the listener's self-entered name/initials, their session
 * id and per-set order, their ratings and comments, timestamps and user
 * agent. No IP address, no cookies, nothing else. The store is PRIVATE:
 * blobs are readable only with the token, never by URL.
 */

import { put } from '@vercel/blob';

const MAX_BYTES = 64 * 1024;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Same-origin only. Browsers always send Origin on cross-site POSTs; a
  // missing Origin (curl, some same-origin cases) is allowed through.
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  if (origin && host && !origin.endsWith(host)) return res.status(403).json({ error: 'Forbidden' });

  // Vercel's Node runtime parses application/json bodies into req.body.
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Expected JSON' });

  const size = Buffer.byteLength(JSON.stringify(body));
  if (size > MAX_BYTES) return res.status(413).json({ error: 'Payload too large' });

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.test || ''))) return res.status(400).json({ error: 'Bad test id' });
  if (!body.ratings || typeof body.ratings !== 'object') return res.status(400).json({ error: 'Missing ratings' });

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(500).json({ error: 'Storage not configured', detail: 'BLOB_READ_WRITE_TOKEN missing' });
  }

  const record = {
    test: body.test,
    listener: String(body.listener || '').slice(0, 80),
    sessionId: String(body.sessionId || '').slice(0, 32),
    order: body.order || null,
    ratings: body.ratings,
    setPicks: body.setPicks || null,
    submittedAt: String(body.submittedAt || ''),
    receivedAt: new Date().toISOString(),
    ua: String(req.headers['user-agent'] || '').slice(0, 200),
  };

  try {
    const blob = await put(`ratings/${body.test}/${Date.now()}.json`, JSON.stringify(record), {
      access: 'private',
      addRandomSuffix: true,
      contentType: 'application/json',
    });
    return res.status(200).json({ ok: true, id: blob.pathname });
  } catch (err) {
    return res.status(502).json({ error: 'Store failed', detail: String(err && err.message ? err.message : err) });
  }
}
