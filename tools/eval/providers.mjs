#!/usr/bin/env node
/**
 * Resonance provider-evaluation harness.
 *
 * Queries hosted similarity providers for the benchmark anchors and records
 * everything needed to judge them: source resolution, results in original
 * order with identifiers, latency, HTTP status, errors, request counts.
 * Then builds a BLIND listening page for Andrew.
 *
 *   node tools/eval/providers.mjs run  musicatlas         # needs MUSICATLAS_KEY
 *   node tools/eval/providers.mjs run  cyanite            # needs CYANITE_TOKEN
 *   node tools/eval/providers.mjs blind                   # builds the review page
 *
 * Inputs : docs/eval-runs/anchors.json
 * Outputs: docs/eval-runs/<YYYY-MM-DD>-<provider>/<anchor>.json + manifest.json
 *          docs/eval-runs/<YYYY-MM-DD>-blind-review.html
 *
 * Keys are read from the environment and are never written to any file.
 * This is an experiment tool, not a production integration.
 */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNS = path.join(ROOT, 'docs', 'eval-runs');
const TODAY = new Date().toISOString().slice(0, 10);
const MAX_RESULTS = 20;

// ---------------------------------------------------------------- providers

const providers = {
  /** MusicAtlas — artist+title in, hosted-corpus matches out. Free tier 100/day. */
  musicatlas: {
    env: 'MUSICATLAS_KEY',
    async query(anchor, key) {
      const t0 = performance.now();
      const res = await fetch('https://musicatlas.ai/api/similar_tracks', {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        // No `embed` param: we WANT validation + resolution so the source
        // track is confirmed, not assumed.
        body: JSON.stringify({ artist: anchor.artist, track: anchor.title }),
      });
      const latencyMs = Math.round(performance.now() - t0);
      const text = await res.text();
      let body = null;
      try { body = JSON.parse(text); } catch { /* keep raw */ }
      const src = body?.source_track || null;
      const matches = Array.isArray(body?.matches) ? body.matches
        : Array.isArray(body?.results) ? body.results
        : Array.isArray(body?.similar_tracks) ? body.similar_tracks
        : Array.isArray(body) ? body : [];
      return {
        status: res.status,
        latencyMs,
        sourceResolved: src ? { title: src.title, artist: src.artist, inCatalog: src.in_catalog !== false, suggestion: src.suggestion || src.did_you_mean || null } : null,
        results: matches.slice(0, MAX_RESULTS).map((m, i) => ({
          rank: i + 1,
          title: m.title, artist: m.artist,
          spotifyId: m.platform_ids?.spotify || null,
          deezerId: m.platform_ids?.deezer || null,
          appleId: m.platform_ids?.apple_music || null,
          urls: m.platform_urls || null,
          language: m.language ?? null,           // not documented; recorded if present
          score: m.score ?? null,                 // not documented; recorded if present
        })),
        raw: body ?? text,
      };
    },
  },

  /** Cyanite — Spotify ID in, Spotify-catalogue similar tracks out (GraphQL).
   *  Requires an account with Spotify similarity enabled; expect
   *  `notEligible` / `trackNotAnalyzed` errors on a fresh account. */
  cyanite: {
    env: 'CYANITE_TOKEN',
    async query(anchor, token) {
      if (!anchor.spotifyId) return { status: 0, latencyMs: 0, sourceResolved: null, results: [], raw: 'no spotifyId on anchor' };
      const gql = `query($id: ID!, $first: Int!) {
        spotifyTrack(id: $id) {
          __typename
          ... on SpotifyTrackError { message }
          ... on SpotifyTrack {
            id title
            similarTracks(first: $first, target: { spotify: {} }, searchMode: { mostRepresentative: {} }) {
              __typename
              ... on SimilarTracksError { code message }
              ... on SimilarTracksConnection {
                edges { node { __typename ... on SpotifyTrack { id title } } }
              }
            }
          }
        }
      }`;
      const t0 = performance.now();
      const res = await fetch('https://api.cyanite.ai/graphql', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ query: gql, variables: { id: anchor.spotifyId, first: MAX_RESULTS } }),
      });
      const latencyMs = Math.round(performance.now() - t0);
      const body = await res.json().catch(() => null);
      const track = body?.data?.spotifyTrack;
      const sim = track?.similarTracks;
      const edges = Array.isArray(sim?.edges) ? sim.edges : [];
      return {
        status: res.status,
        latencyMs,
        sourceResolved: track?.__typename === 'SpotifyTrack' ? { title: track.title, spotifyId: track.id, inCatalog: true } : { error: track?.message || body?.errors?.[0]?.message || sim?.message || 'unresolved' },
        error: sim?.__typename === 'SimilarTracksError' ? { code: sim.code, message: sim.message } : (body?.errors || null),
        results: edges.map((e, i) => ({ rank: i + 1, title: e.node?.title, artist: null, spotifyId: e.node?.id || null, language: null, score: null })),
        raw: body,
      };
    },
  },
};

// ---------------------------------------------------------------- run

async function run(name) {
  const p = providers[name];
  if (!p) throw new Error(`unknown provider ${name}; known: ${Object.keys(providers).join(', ')}`);
  const key = process.env[p.env];
  if (!key) throw new Error(`set ${p.env} in the environment (never in a file)`);
  const anchors = JSON.parse(await readFile(path.join(RUNS, 'anchors.json'), 'utf8'));
  const dir = path.join(RUNS, `${TODAY}-${name}`);
  await mkdir(dir, { recursive: true });
  const manifest = { provider: name, date: TODAY, requests: 0, anchors: [] };

  for (const a of anchors) {
    process.stdout.write(`${name} ← ${a.id} ${a.artist} — ${a.title} … `);
    let out;
    try { out = await p.query(a, key); }
    catch (err) { out = { status: -1, latencyMs: 0, error: String(err), results: [], raw: null }; }
    manifest.requests += 1;
    const rec = { anchor: a, provider: name, date: TODAY, ...out };
    await writeFile(path.join(dir, `${a.id}.json`), JSON.stringify(rec, null, 2));
    manifest.anchors.push({ id: a.id, status: out.status, latencyMs: out.latencyMs, results: out.results.length, sourceResolved: out.sourceResolved, error: out.error || null });
    console.log(`${out.status} · ${out.results.length} results · ${out.latencyMs} ms`);
  }
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\nwrote ${dir}`);
}

// ---------------------------------------------------------------- blind review

const VERSION_RE = /\b(live|remix|remaster(ed)?|acoustic|instrumental|sped[- ]?up|slowed|karaoke|cover|version|edit|mix|demo|radio)\b/i;

function norm(s) { return (s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }

async function blind() {
  const anchors = JSON.parse(await readFile(path.join(RUNS, 'anchors.json'), 'utf8'));
  const dirs = (await readdir(RUNS)).filter((d) => /^\d{4}-\d{2}-\d{2}-(musicatlas|cyanite)$/.test(d));
  if (!dirs.length) throw new Error('no provider runs found — run a provider first');

  // Load latest run per provider.
  const latest = {};
  for (const d of dirs.sort()) latest[d.split('-').slice(3).join('-')] = d;

  const queue = []; // blind items
  const key = {};   // item id -> provenance (written to a separate answer file)
  for (const a of anchors) {
    const seen = new Map();
    for (const [prov, d] of Object.entries(latest)) {
      const f = path.join(RUNS, d, `${a.id}.json`);
      if (!existsSync(f)) continue;
      const rec = JSON.parse(await readFile(f, 'utf8'));
      for (const r of rec.results.slice(0, 5)) {
        const k = norm(r.title) + '|' + norm(r.artist || '');
        const flags = [];
        if (VERSION_RE.test(r.title || '')) flags.push('alternate-version?');
        if (norm(r.artist) && norm(r.artist) === norm(a.artist)) flags.push('same-artist');
        if (seen.has(k)) { seen.get(k).providers.push({ prov, rank: r.rank }); continue; }
        const id = `${a.id}-${String(queue.length + 1).padStart(3, '0')}`;
        const item = { id, anchor: a.id, title: r.title, artist: r.artist, spotifyId: r.spotifyId, urls: r.urls || null, flags, providers: [{ prov, rank: r.rank }] };
        seen.set(k, item);
        queue.push(item);
      }
    }
  }
  // Shuffle within anchor so provider order isn't inferable.
  for (const a of anchors) {
    const idx = queue.map((q, i) => (q.anchor === a.id ? i : -1)).filter((i) => i >= 0);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[idx[i]], queue[idx[j]]] = [queue[idx[j]], queue[idx[i]]]; }
  }
  for (const q of queue) key[q.id] = q.providers;

  const html = renderBlind(anchors, queue.map(({ providers: _p, ...rest }) => rest));
  const out = path.join(RUNS, `${TODAY}-blind-review.html`);
  await writeFile(out, html);
  await writeFile(path.join(RUNS, `${TODAY}-blind-review.answer-key.json`), JSON.stringify(key, null, 2));
  console.log(`wrote ${out}\nanswer key kept separately — don't open it until you've rated.`);
}

function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function renderBlind(anchors, items) {
  const byAnchor = Object.fromEntries(anchors.map((a) => [a.id, items.filter((i) => i.anchor === a.id)]));
  const sections = anchors.map((a) => `
  <section>
    <h2>${esc(a.id)} · ${esc(a.artist)} — ${esc(a.title)}</h2>
    <p class="hint">${esc(a.note || '')}</p>
    ${byAnchor[a.id].map((it) => `
    <div class="item" data-id="${esc(it.id)}">
      <div class="head">
        <div><strong>${esc(it.title)}</strong> — ${esc(it.artist || '?')}</div>
        <div class="links">${it.spotifyId ? `<a href="https://open.spotify.com/track/${esc(it.spotifyId)}" target="_blank" rel="noopener">Spotify</a>` : ''}
          <a href="https://music.youtube.com/search?q=${encodeURIComponent((it.title || '') + ' ' + (it.artist || ''))}" target="_blank" rel="noopener">YouTube</a></div>
        ${it.flags.length ? `<div class="flags">${it.flags.map(esc).join(' · ')}</div>` : ''}
      </div>
      <div class="row"><label>Connection 0–3</label>${[0, 1, 2, 3].map((n) => `<label class="r"><input type="radio" name="c-${esc(it.id)}" value="${n}">${n}</label>`).join('')}</div>
      <div class="row"><label>Like the reference group?</label>${['yes', 'partly', 'no'].map((v) => `<label class="r"><input type="radio" name="g-${esc(it.id)}" value="${v}">${v}</label>`).join('')}</div>
      <div class="row"><label>Appeal 0–3</label>${[0, 1, 2, 3].map((n) => `<label class="r"><input type="radio" name="a-${esc(it.id)}" value="${n}">${n}</label>`).join('')}</div>
      <div class="row"><label>Dominant connection</label><select name="d-${esc(it.id)}"><option value="">—</option>${['melody/phrasing', 'groove', 'instrumentation', 'production texture', 'harmony', 'combination', 'none'].map((v) => `<option>${v}</option>`).join('')}</select></div>
      <div class="row"><label>What sounds related?</label><input name="w-${esc(it.id)}" placeholder="in your words"></div>
    </div>`).join('')}
  </section>`).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Resonance — Blind Listening Review</title>
<style>
:root{color-scheme:dark;--bg:#0a0a14;--fg:#fff;--dim:rgba(255,255,255,.55);--line:rgba(255,255,255,.08);--acc:#b7afff}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 Inter,system-ui,sans-serif;padding:24px 16px 96px;max-width:760px;margin-inline:auto}
h1{font-family:"Cormorant Garamond",serif;font-weight:400;font-size:32px;margin:0 0 4px}
h2{font-size:18px;margin:40px 0 4px}
.hint{color:var(--dim);margin:0 0 16px}
.item{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:12px 0}
.head{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:baseline;margin-bottom:8px}
.links a{color:var(--acc);margin-right:10px}
.flags{color:#c9ad7a;font-size:13px}
.row{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin:6px 0}
.row>label:first-child{min-width:170px;color:var(--dim);font-size:13px}
.r{display:inline-flex;gap:4px;align-items:center;padding:4px 8px;border:1px solid var(--line);border-radius:999px}
input[type=text],input:not([type]),select{background:transparent;color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:200px}
.bar{position:fixed;left:0;right:0;bottom:0;background:rgba(10,10,20,.92);backdrop-filter:blur(8px);border-top:1px solid var(--line);padding:12px 16px;display:flex;gap:12px;justify-content:center}
button{background:#6258c8;color:#fff;border:0;border-radius:999px;padding:10px 18px;font:inherit}
.note{color:var(--dim);font-size:13px}
</style></head><body>
<h1>Blind Listening Review</h1>
<p class="note">Provider, rank, scores and captions are hidden. Listen to the anchor first, then each item. Rate connection before appeal. Answers save to this browser as you go; Export when done.</p>
${sections}
<div class="bar"><button id="export">Export ratings (JSON)</button><button id="clear">Clear</button></div>
<script>
const KEY='resonance.blind.${TODAY}';
const form=document.body;
let state={};try{state=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
for(const el of form.querySelectorAll('input,select')){const k=el.name;if(!k)continue;if(el.type==='radio'){if(state[k]===el.value)el.checked=true}else if(k in state)el.value=state[k];
 el.addEventListener('change',()=>{state[k]=el.type==='radio'?(el.checked?el.value:state[k]):el.value;try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}})}
document.getElementById('export').onclick=()=>{const out={date:'${TODAY}',ratings:{}};for(const [k,v] of Object.entries(state)){const [t,...rest]=k.split('-');const id=rest.join('-');out.ratings[id]??={};out.ratings[id][{c:'connection',g:'likeGroup',a:'appeal',d:'dominant',w:'whatRelated'}[t]]=v}
 const b=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='blind-ratings-${TODAY}.json';a.click()};
document.getElementById('clear').onclick=()=>{if(confirm('Clear all ratings?')){localStorage.removeItem(KEY);location.reload()}};
</script></body></html>`;
}

// ---------------------------------------------------------------- main
const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === 'run') await run(arg);
  else if (cmd === 'blind') await blind();
  else { console.log('usage: providers.mjs run <musicatlas|cyanite> | blind'); process.exit(1); }
} catch (err) { console.error('error:', err.message); process.exit(1); }
