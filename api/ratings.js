/**
 * /api/ratings — stores a listening-study submission.
 *
 * POST JSON from the study page (public/eval/<date>/) → one file in Vercel
 * Blob at ratings/<test>/<timestamp>-<random>.json. Read back with
 * `node tools/eval/tally.mjs <date>` using the same token.
 *
 * Why Blob: free tier, no schema, no new infrastructure to run, and the
 * study is a bounded experiment — a file per submission is exactly the
 * right shape. Needs BLOB_READ_WRITE_TOKEN (Vercel → Storage → Blob →
 * connect to project; the env var is created for you).
 *
 * What is stored: the listener's self-entered name/initials, their session
 * id and per-set order, their ratings and comments, timestamps and user
 * agent. No IP address, no cookies, nothing else. Blobs are "public" in
 * Blob's sense (readable by URL) but the URL carries a random suffix and is
 * never listed anywhere a listener can reach.
 *
 * Runtime: Vercel Edge.
 */

import { put } from '@vercel/blob';

export const config = { runtime: 'edge' };

const MAX_BYTES = 64 * 1024;

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Same-origin only. Browsers always send Origin on cross-site POSTs; a
  // missing Origin (curl, same-origin in some browsers) is allowed through.
  const origin = req.headers.get('origin') || '';
  const host = req.headers.get('host') || '';
  if (origin && host && !origin.endsWith(host)) return json({ error: 'Forbidden' }, 403);

  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > MAX_BYTES) return json({ error: 'Payload too large' }, 413);

  let text;
  try { text = await req.text(); } catch { return json({ error: 'Unreadable body' }, 400); }
  if (text.length > MAX_BYTES) return json({ error: 'Payload too large' }, 413);

  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'Expected JSON' }, 400); }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body?.test || ''))) return json({ error: 'Bad test id' }, 400);
  if (!body.ratings || typeof body.ratings !== 'object') return json({ error: 'Missing ratings' }, 400);

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return json({ error: 'Storage not configured', detail: 'BLOB_READ_WRITE_TOKEN missing' }, 500);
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
    ua: (req.headers.get('user-agent') || '').slice(0, 200),
  };

  try {
    const blob = await put(`ratings/${body.test}/${Date.now()}.json`, JSON.stringify(record), {
      access: 'public',
      addRandomSuffix: true,
      contentType: 'application/json',
    });
    return json({ ok: true, id: blob.pathname });
  } catch (err) {
    return json({ error: 'Store failed', detail: String(err && err.message ? err.message : err) }, 502);
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
