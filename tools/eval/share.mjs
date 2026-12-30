#!/usr/bin/env node
/**
 * Build the SHAREABLE listener version of the blind test.
 *
 *   node tools/eval/share.mjs [YYYY-MM-DD]
 *
 * Reads docs/eval-runs/anchors.json and the latest provider run(s) for that
 * date (default: today or the most recent run), and writes a self-contained
 * page to public/eval/<date>/index.html so it deploys with the site at
 *   https://<your-domain>/eval/<date>/
 *
 * Why it lives on the Vercel site and not in a hosted artifact: this page
 * needs inline playback. Spotify's official embed player (an iframe of
 * open.spotify.com) gives listeners a 30-second preview with no login and
 * full playback if they're signed in, with nothing cached or downloaded on
 * our side. Sandboxed artifact pages block third-party iframes and remote
 * audio; our own origin does not.
 *
 * Differences from the analyst page (providers.mjs blind):
 *   - the anchor itself is embedded at the top of each set, so listeners
 *     hear the reference before rating
 *   - anchor notes (which name Andrew's positive references) are HIDDEN,
 *     because one of them appears in the results and would bias ratings
 *   - top 5 per anchor per provider only; three short questions per item
 *   - results are sent back by "Copy results" or a mailto link; the
 *     recipient is taken from a ?to= query param so no address is stored
 *     in the repo or the page
 *   - the shuffle is seeded and deterministic, and the answer key is
 *     written to docs/eval-runs (never to public/)
 */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNS = path.join(ROOT, 'docs', 'eval-runs');
const TOP_N = 5;

const argDate = process.argv[2];
const anchors = JSON.parse(await readFile(path.join(RUNS, 'anchors.json'), 'utf8'));
const dirs = (await readdir(RUNS)).filter((d) => /^\d{4}-\d{2}-\d{2}-(musicatlas|cyanite)$/.test(d)).sort();
if (!dirs.length) { console.error('no provider runs found'); process.exit(1); }
const DATE = argDate || dirs[dirs.length - 1].slice(0, 10);
const runDirs = dirs.filter((d) => d.startsWith(DATE));
if (!runDirs.length) { console.error(`no runs for ${DATE}`); process.exit(1); }

// Seeded PRNG so the order is stable across rebuilds (answer key stays valid).
function rng(seed) { let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h += 0x6D2B79F5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const norm = (s) => (s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const VERSION_RE = /\b(live|remix|remaster(ed)?|acoustic|instrumental|sped[- ]?up|slowed|karaoke|cover|version|edit|mix|demo|radio)\b/i;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const sets = [];
const answerKey = { date: DATE, runs: runDirs, items: {} };
anchors.forEach((a, ai) => {
  const seen = new Map(); const items = [];
  for (const d of runDirs) {
    const f = path.join(RUNS, d, `${a.id}.json`);
    if (!existsSync(f)) continue;
    const rec = JSON.parse(readFileSync(f, 'utf8'));
    const prov = d.slice(11);
    for (const r of rec.results.slice(0, TOP_N)) {
      const k = norm(r.title) + '|' + norm(r.artist);
      if (seen.has(k)) { seen.get(k).providers.push({ prov, rank: r.rank }); continue; }
      const flags = [];
      if (VERSION_RE.test(r.title || '')) flags.push('alternate version?');
      if (norm(r.artist) && norm(r.artist) === norm(a.artist)) flags.push('same artist');
      const it = { title: r.title, artist: r.artist, spotifyId: r.spotifyId || null, flags, providers: [{ prov, rank: r.rank }] };
      seen.set(k, it); items.push(it);
    }
  }
  const rand = rng(`${DATE}:${a.id}`);
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  // Stable partition: items with an inline player first, link-only items last,
  // so a listener's first impression of a set is never a missing player. The
  // answer key records the final order, so this costs nothing analytically.
  items.sort((x, y) => (y.spotifyId ? 1 : 0) - (x.spotifyId ? 1 : 0));
  items.forEach((it, i) => { it.id = `S${ai + 1}-${i + 1}`; answerKey.items[it.id] = { anchor: a.id, title: it.title, artist: it.artist, providers: it.providers }; });
  sets.push({ n: ai + 1, anchor: a, items });
});

const embed = (spotifyId, compact = true) => spotifyId
  ? `<iframe class="sp" src="https://open.spotify.com/embed/track/${esc(spotifyId)}?theme=0" width="100%" height="${compact ? 80 : 152}" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" title="Spotify player"></iframe>`
  : '';
const ytLink = (t, a) => `https://music.youtube.com/search?q=${encodeURIComponent(`${t} ${a}`)}`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Resonance — Listening Test</title>
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Inter:wght@400;500;600&display=swap">
<style>
:root{--bg:#0a0a14;--fg:#fff;--dim:rgba(255,255,255,.55);--line:rgba(255,255,255,.08);--acc:#6258c8;--glow:#b7afff;--warm:#c9ad7a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 Inter,system-ui,sans-serif;padding:28px 16px 110px;max-width:720px;margin-inline:auto}
h1{font:400 34px/1.1 "Cormorant Garamond",serif;margin:0 0 6px;letter-spacing:.02em}
h2{font:500 24px/1.2 "Cormorant Garamond",serif;margin:44px 0 6px}
.lead{color:var(--dim);margin:0 0 14px}
.how{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:18px 0 8px;color:var(--dim)}
.how b{color:var(--fg);font-weight:600}
.anchor{border:1px solid rgba(183,175,255,.35);border-radius:14px;padding:14px 16px;margin:10px 0 18px;background:rgba(98,88,200,.08)}
.tag{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--glow)}
.item{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:12px 0}
.item.done{border-color:rgba(201,173,122,.45)}
.title{font-weight:600}.by{color:var(--dim)}
.flags{color:var(--warm);font-size:12px;margin-top:2px}
.sp{border-radius:12px;margin:10px 0 6px;display:block;border:0}
.alt{font-size:13px;color:var(--dim);margin:8px 0}.alt a{color:var(--glow)}
.q{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:8px 0}
.q .l{min-width:100%;color:var(--dim);font-size:13px}
@media(min-width:520px){.q .l{min-width:190px}}
.r{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:1px solid var(--line);border-radius:999px;cursor:pointer;user-select:none}
.r:has(input:checked){background:var(--acc);border-color:var(--acc)}
.r input{position:absolute;opacity:0;pointer-events:none}
input[type=text]{width:100%;background:transparent;color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:9px 11px;font:inherit}
.bar{position:fixed;left:0;right:0;bottom:0;background:rgba(10,10,20,.94);backdrop-filter:blur(10px);border-top:1px solid var(--line);padding:12px 16px}
.barin{max-width:720px;margin:0 auto;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.prog{color:var(--dim);font-size:13px;flex:1}
button,.btn{background:var(--acc);color:#fff;border:0;border-radius:999px;padding:10px 18px;font:inherit;font-weight:500;cursor:pointer;text-decoration:none;display:inline-block}
button.ghost{background:transparent;border:1px solid var(--line)}
.toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:var(--acc);color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;opacity:0;transition:opacity .2s}
.toast.show{opacity:1}
textarea.out{width:100%;height:120px;background:#0f0f1c;color:var(--dim);border:1px solid var(--line);border-radius:10px;padding:10px;font:12px/1.4 ui-monospace,monospace;display:none}
</style></head><body>
<h1>Resonance — Listening Test</h1>
<p class="lead">About 15 minutes. Three sets. No right answers — your ear is the point.</p>
<div class="how">
  <b>How it works.</b> Each set starts with a <b>reference song</b>. Play 20–30 seconds of it, then play each song below it and answer two quick questions. You're judging whether the song has an <b>audible musical connection</b> to the reference — a shared groove, instrumentation, texture, melody or phrasing — not whether it's the same genre or era, and not whether you like it (that's the second question).
  <div style="margin-top:8px">Players show a 30-second preview; sign in to Spotify in the player for the full track. If a player won't load, use the YouTube link under it.</div>
</div>
<div class="q"><span class="l">Your name or initials</span><input type="text" id="who" placeholder="so Andrew knows whose ears these are"></div>

${sets.map((s) => `
<h2>Set ${s.n}</h2>
<div class="anchor"><div class="tag">Reference song</div><div class="title">${esc(s.anchor.title)}</div><div class="by">${esc(s.anchor.artist)}</div>${embed(s.anchor.spotifyId, false)}<div class="alt"><a href="${ytLink(s.anchor.title, s.anchor.artist)}" target="_blank" rel="noopener">Open on YouTube Music ↗</a></div></div>
${s.items.map((it) => `
<div class="item" data-id="${it.id}">
  <div class="title">${esc(it.title)}</div><div class="by">${esc(it.artist || '')}</div>
  ${it.flags.length ? `<div class="flags">${it.flags.map(esc).join(' · ')}</div>` : ''}
  ${embed(it.spotifyId)}
  <div class="alt">${it.spotifyId ? '' : 'No Spotify player for this one — '}<a href="${ytLink(it.title, it.artist)}" target="_blank" rel="noopener">YouTube Music ↗</a></div>
  <div class="q"><span class="l">Musical connection to the reference</span>
    ${[['0', 'None'], ['1', 'Faint'], ['2', 'Clear'], ['3', 'Strong']].map(([v, t]) => `<label class="r"><input type="radio" name="c-${it.id}" value="${v}">${v} · ${t}</label>`).join('')}</div>
  <div class="q"><span class="l">Would you want this in a playlist with the reference?</span>
    ${[['0', 'No'], ['1', 'Maybe'], ['2', 'Yes'], ['3', 'Definitely']].map(([v, t]) => `<label class="r"><input type="radio" name="a-${it.id}" value="${v}">${v} · ${t}</label>`).join('')}</div>
  <div class="q"><span class="l">What sounds related, if anything? (optional)</span><input type="text" name="w-${it.id}" placeholder="e.g. same guitar feel, similar drums, the vocal rhythm…"></div>
</div>`).join('')}
`).join('')}

<h2>Send your answers</h2>
<p class="lead">Tap <b>Copy results</b> and paste them to Andrew, or use the email button if it appears.</p>
<textarea class="out" id="out" readonly></textarea>

<div class="bar"><div class="barin">
  <span class="prog" id="prog"></span>
  <button class="ghost" id="show">Show results</button>
  <button id="copy">Copy results</button>
  <a class="btn" id="mail" style="display:none">Email results</a>
</div></div>
<div class="toast" id="toast">Copied</div>

<script>
const KEY='resonance.listen.${DATE}';
const ids=${JSON.stringify(sets.flatMap((s) => s.items.map((i) => i.id)))};
let st={};try{st=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch{}};
const who=document.getElementById('who');who.value=st.who||'';who.addEventListener('input',()=>{st.who=who.value;save()});
for(const el of document.querySelectorAll('[name]')){const k=el.name;if(el.type==='radio'){if(st[k]===el.value)el.checked=true;el.addEventListener('change',()=>{st[k]=el.value;save();prog()})}else{if(k in st)el.value=st[k];el.addEventListener('input',()=>{st[k]=el.value;save()})}}
function prog(){let n=0;for(const id of ids){const d=st['c-'+id]!=null&&st['a-'+id]!=null;document.querySelector('[data-id="'+id+'"]').classList.toggle('done',d);if(d)n++}document.getElementById('prog').textContent=n+' of '+ids.length+' rated'}
prog();
function payload(){const r={};for(const id of ids){r[id]={connection:st['c-'+id]??null,appeal:st['a-'+id]??null,related:st['w-'+id]||''}}return {test:'${DATE}',listener:st.who||'',submitted:new Date().toISOString(),ratings:r}}
function text(){return JSON.stringify(payload())}
document.getElementById('show').onclick=()=>{const o=document.getElementById('out');o.value=text();o.style.display='block';o.scrollIntoView({behavior:'smooth',block:'center'})};
document.getElementById('copy').onclick=async()=>{const t=text();try{await navigator.clipboard.writeText(t)}catch{const o=document.getElementById('out');o.value=t;o.style.display='block';o.select()}const el=document.getElementById('toast');el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1500)};
// Recipient comes from ?to= so no address is stored in the page or repo.
const to=new URLSearchParams(location.search).get('to');
if(to){const m=document.getElementById('mail');m.style.display='inline-block';m.onclick=()=>{m.href='mailto:'+encodeURIComponent(to)+'?subject='+encodeURIComponent('Resonance listening test — '+(st.who||'results'))+'&body='+encodeURIComponent(text())}}
</script></body></html>`;

const outDir = path.join(ROOT, 'public', 'eval', DATE);
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, 'index.html'), html);
await writeFile(path.join(RUNS, `${DATE}-listener-test.answer-key.json`), JSON.stringify(answerKey, null, 2));
console.log(`wrote public/eval/${DATE}/index.html  (${sets.reduce((n, s) => n + s.items.length, 0)} items across ${sets.length} sets)`);
console.log(`answer key: docs/eval-runs/${DATE}-listener-test.answer-key.json`);
console.log(`after deploy: https://resonance-app-two.vercel.app/eval/${DATE}/?to=YOUR_EMAIL`);
