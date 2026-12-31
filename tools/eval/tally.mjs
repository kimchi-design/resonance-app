#!/usr/bin/env node
/**
 * Pull study submissions from Vercel Blob and aggregate them.
 *
 *   BLOB_READ_WRITE_TOKEN=... node tools/eval/tally.mjs <YYYY-MM-DD> [--andrew="Name"]
 *
 * Writes docs/eval-runs/<date>-study/results/ with:
 *   submissions.json   every submission, verbatim
 *   per-item.csv       one row per candidate: n, melody share≥2, means, picks, control flag
 *   REPORT.md          the three analyses from ANALYSIS.md, plus agreement
 *
 * --andrew names the listener whose ratings are treated as Andrew's own,
 * so alignment with his picks can be reported. Omit to skip that section.
 */

import { list, get } from '@vercel/blob';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const [DATE, ...rest] = process.argv.slice(2);
if (!DATE) { console.error('usage: tally.mjs <date> [--andrew="Name"]'); process.exit(1); }
const ANDREW = (rest.find((a) => a.startsWith('--andrew=')) || '').split('=')[1]?.replace(/^"|"$/g, '') || null;
if (!process.env.BLOB_READ_WRITE_TOKEN) { console.error('set BLOB_READ_WRITE_TOKEN'); process.exit(1); }

const priv = path.join(ROOT, 'docs', 'eval-runs', `${DATE}-study`);
const key = JSON.parse(await readFile(path.join(priv, 'answer-key.json'), 'utf8'));
const items = Object.fromEntries(key.sets.flatMap((s) => s.items.map((i) => [i.id, { ...i, set: s.set }])));

// ---------------------------------------------------------------- fetch
const subs = [];
let cursor;
do {
  const page = await list({ prefix: `ratings/${DATE}/`, cursor, limit: 1000 });
  for (const b of page.blobs) {
    // Private store: read through the SDK with the token, not by URL.
    const res = await get(b.pathname, { access: 'private' }).catch(() => null);
    if (!res || !res.stream) continue;
    try { subs.push({ _blob: b.pathname, ...(await new Response(res.stream).json()) }); } catch { /* skip malformed */ }
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);
// One submission per session: keep the latest.
const bySession = new Map();
for (const s of subs.sort((a, b) => (a.receivedAt || '').localeCompare(b.receivedAt || ''))) bySession.set(s.sessionId || s._blob, s);
const S = [...bySession.values()];
console.log(`${subs.length} blobs → ${S.length} unique sessions`);

// ---------------------------------------------------------------- aggregate
const num = (v) => (v === null || v === undefined || v === '' || v === 'x') ? null : Number(v);
const mean = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const sd = (xs) => { if (xs.length < 2) return null; const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)); };
const modeShare = (xs) => { if (!xs.length) return null; const c = {}; for (const x of xs) c[x] = (c[x] || 0) + 1; return Math.max(...Object.values(c)) / xs.length; };
const BUCKETS = [
  ['tune shape', /\b(tune|hum|melod|notes?|hook|chorus line|vocal line|sing(s|ing)? the same)\b/i],
  ['phrase timing', /\b(phras|timing|cadence|flow|delivery|where the (vocal|words) land|rhythm of the (vocal|words|singing))\b/i],
  ['beat', /\b(beat|drum|groove|kick|snare|hi-?hat|bounce|tempo|bpm|pulse)\b/i],
  ['instrumentation', /\b(guitar|synth|piano|bass(line)?|strings|horns|instrument|keys)\b/i],
  ['production', /\b(production|produc|sound|texture|vibe|feel|atmosphere|mix|reverb|tone|mood|era)\b/i],
];
const bucket = (t) => BUCKETS.filter(([, re]) => re.test(t || '')).map(([n]) => n);

const rows = [];
for (const [id, it] of Object.entries(items)) {
  const m = [], c = [], f = [], cant = [], comments = [];
  let picks = 0;
  for (const s of S) {
    const r = s.ratings?.[id]; if (!r) continue;
    if (r.melody === 'x') cant.push(1); else if (num(r.melody) !== null) m.push(num(r.melody));
    if (num(r.connection) !== null) c.push(num(r.connection));
    if (num(r.fit) !== null) f.push(num(r.fit));
    if (r.influence) comments.push({ who: s.listener || s.sessionId, text: r.influence, buckets: bucket(r.influence) });
    if (s.setPicks?.[it.set] === id) picks++;
  }
  rows.push({ id, set: it.set, title: it.title, artist: it.artist, control: it.control, benchmark: it.benchmark, providerRank: it.providers?.[0]?.rank ?? null,
    n: m.length, cantTell: cant.length, melodyShare2: m.length ? m.filter((x) => x >= 2).length / m.length : null, melodyMean: mean(m), melodySd: sd(m), melodyAgree: modeShare(m),
    connMean: mean(c), fitMean: mean(f), picks, comments });
}
rows.sort((a, b) => a.set - b.set || (b.melodyShare2 ?? -1) - (a.melodyShare2 ?? -1));

// ---------------------------------------------------------------- write
const out = path.join(priv, 'results'); await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'submissions.json'), JSON.stringify(S, null, 2));
const fmt = (x, d = 2) => x === null || x === undefined ? '' : Number(x).toFixed(d);
await writeFile(path.join(out, 'per-item.csv'), ['id,set,title,artist,control,benchmark,provider_rank,n,cant_tell,melody_share_ge2,melody_mean,melody_sd,melody_mode_share,connection_mean,fit_mean,closest_picks']
  .concat(rows.map((r) => [r.id, r.set, JSON.stringify(r.title), JSON.stringify(r.artist), r.control ? 'Y' : '', r.benchmark || '', r.providerRank ?? '', r.n, r.cantTell, fmt(r.melodyShare2), fmt(r.melodyMean), fmt(r.melodySd), fmt(r.melodyAgree), fmt(r.connMean), fmt(r.fitMean), r.picks].join(','))).join('\n') + '\n');

const L = [];
L.push(`# Study results — ${DATE}`, '', `Submissions: ${S.length} unique listeners (${subs.length} blobs). Generated ${new Date().toISOString()}.`, '');
L.push('## 1. Benchmarks MusicAtlas retrieved on its own', '', '| Set | Benchmark | Retrieved? | Provider rank |', '|---|---|---|---|');
for (const s of key.sets) for (const i of s.items.filter((x) => x.control)) L.push(`| ${s.set} | ${i.title} — ${i.artist} | ${i.benchmark === 'retrieved-by-provider' ? 'yes' : 'no'} | ${i.providers?.[0]?.rank ?? '—'} |`);
L.push('', '## 2. Melodic matches by listeners (provider results; controls flagged, excluded from provider metrics)', '');
for (const s of key.sets) {
  L.push(`### Set ${s.set} — ${s.anchor.title} — ${s.anchor.artist}`, '', '| # | Candidate | Ctrl | n | melody ≥2 | melody mean | conn mean | fit mean | closest picks |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of rows.filter((x) => x.set === s.set)) L.push(`| ${r.id} | ${r.title} — ${r.artist} | ${r.control ? 'C' : ''} | ${r.n} | ${fmt(r.melodyShare2 * 100, 0)}% | ${fmt(r.melodyMean)} | ${fmt(r.connMean)} | ${fmt(r.fitMean)} | ${r.picks} |`);
  const prov = rows.filter((x) => x.set === s.set && !x.control && x.n), ctl = rows.filter((x) => x.set === s.set && x.control && x.n);
  const bestCtl = Math.max(0, ...ctl.map((x) => x.melodyShare2 ?? 0));
  const beat = prov.filter((x) => (x.melodyShare2 ?? 0) >= bestCtl && bestCtl > 0);
  L.push('', `Provider results with melody-share ≥ best benchmark in this set (${fmt(bestCtl * 100, 0)}%): ${beat.length ? beat.map((x) => x.title).join('; ') : 'none'}.`, '');
}
L.push('## 3. Agreement', '', 'Per item: modal-answer share on melody (1.0 = everyone gave the same score); sd = spread.', '', '| # | Candidate | n | mode share | sd |', '|---|---|---|---|---|');
for (const r of rows.filter((x) => x.n >= 2)) L.push(`| ${r.id} | ${r.title} | ${r.n} | ${fmt(r.melodyAgree)} | ${fmt(r.melodySd)} |`);
if (ANDREW) {
  const a = S.find((s) => (s.listener || '').toLowerCase() === ANDREW.toLowerCase());
  L.push('', `### Alignment with Andrew (${ANDREW})`, '');
  if (!a) L.push(`No submission found with listener name "${ANDREW}".`);
  else { L.push('| # | Candidate | Ctrl | Andrew melody | others mean | others ≥2 |', '|---|---|---|---|---|---|');
    for (const r of rows) { const others = S.filter((s) => s !== a).map((s) => num(s.ratings?.[r.id]?.melody)).filter((x) => x !== null); L.push(`| ${r.id} | ${r.title} | ${r.control ? 'C' : ''} | ${a.ratings?.[r.id]?.melody ?? ''} | ${fmt(mean(others))} | ${others.length ? fmt(others.filter((x) => x >= 2).length / others.length * 100, 0) + '%' : ''} |`); } }
}
L.push('', '### What influenced melody scores (bucketed only when wording names a carrier)', '');
for (const r of rows.filter((x) => x.comments.length)) { L.push(`**${r.id} ${r.title}**${r.control ? ' (control)' : ''}`); for (const c of r.comments) L.push(`- ${c.who}: "${c.text}"${c.buckets.length ? ` → ${c.buckets.join(', ')}` : ''}`); L.push(''); }
L.push('## 4. Patterns and proposed criteria for test 2', '', '_To be written by hand from the above. Keep weights open._', '');
await writeFile(path.join(out, 'REPORT.md'), L.join('\n'));
console.log(`wrote ${path.relative(ROOT, out)}/{submissions.json, per-item.csv, REPORT.md}`);
