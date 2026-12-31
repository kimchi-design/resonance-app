#!/usr/bin/env node
/**
 * Build the Resonance blind listening study.
 *
 *   node tools/eval/study.mjs [YYYY-MM-DD]
 *
 * Reads docs/eval-runs/anchors.json + the provider run(s) for that date and
 * the hidden benchmarks below, and writes:
 *
 *   public/eval/<date>/index.html           live study (deploys with the site)
 *   public/eval/<date>/ballot.html          printable ballot, canonical order
 *   docs/eval-runs/<date>-study/answer-key.json     PRIVATE: identities, source, rank, controls
 *   docs/eval-runs/<date>-study/passage-sheet.md    PRIVATE: Andrew's four-row sheet
 *   docs/eval-runs/<date>-study/tally-sheet.csv     blank tally
 *   docs/eval-runs/<date>-study/ANALYSIS.md         analysis plan
 *
 * Study design (2026-12-30):
 *   - 3 sets (one per seed song); provider top 5 per set + hidden benchmarks
 *     = 18 comparisons. Benchmarks are never seeds; they are planted among
 *     provider results and flagged `control` in the private key only. A
 *     benchmark the provider ALSO returned is kept once, flagged both ways,
 *     with its provider rank recorded.
 *   - Every numbered comparison shows a Reference player and a Candidate
 *     player side by side (official Spotify embeds; nothing hosted by us).
 *   - Candidate order varies per listener: a per-session seed shuffles each
 *     set client-side, and the order is sent with the submission.
 *   - Questions, per comparison: melody (0–3 + Can't tell), overall musical
 *     connection (0–3), playlist fit (0–3), optional "what influenced your
 *     melody score". Per set: closest melody (candidate / tie / none).
 *   - Submissions POST to /api/ratings (Vercel Blob). Copy fallback kept.
 *
 * Known limitation: Spotify previews are label-chosen 30 s windows, so clip
 * excerpt and loudness are not controlled. Documented, not hidden.
 */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNS = path.join(ROOT, 'docs', 'eval-runs');
const TOP_N = 5;

/** Andrew's personal matches — hidden benchmarks. Spotify IDs verified 2026-12-30. */
const BENCHMARKS = {
  'A-01': [
    { title: 'Go On Girl', artist: 'Ne-Yo', spotifyId: '3QE7ObGjkt1kYnhLvZPRUy' },
    { title: 'Tattoo', artist: 'Jordin Sparks', spotifyId: '3Ui2jdyxbZQrZohfM0NOgG' },
  ],
  'A-02': [{ title: 'Heartless', artist: 'Kanye West', spotifyId: '4EWCNWgDS8707fNSZ1oaA5' }],
  'A-03': [{ title: 'Physical', artist: 'Dua Lipa', spotifyId: '3AzjcOeAmA57TIOr9zF1ZW' }],
};

/**
 * Spotify IDs the provider omitted but which exist. Keyed by normalised
 * "title|artist". Used ONLY to attach a player; the candidate, its rank and
 * its identity are unchanged. Each entry notes how the ID was verified.
 */
const SPOTIFY_ID_FIXES = {
  // MusicAtlas returned "War Album Version" with a Deezer ID only. Verified
  // 2026-12-30 via ReccoBeats track lookup (title War, Jay Sean, ISRC
  // USCM50900808) and the open.spotify.com track page (All Or Nothing, 2009).
  'war album version|jay sean': '6TZwL2ZR7NFkuIiQrnaZ4P',
};

const argDate = process.argv[2];
const anchors = JSON.parse(await readFile(path.join(RUNS, 'anchors.json'), 'utf8'));
const dirs = (await readdir(RUNS)).filter((d) => /^\d{4}-\d{2}-\d{2}-(musicatlas|cyanite)$/.test(d)).sort();
if (!dirs.length) { console.error('no provider runs found'); process.exit(1); }
const DATE = argDate || dirs[dirs.length - 1].slice(0, 10);
const runDirs = dirs.filter((d) => d.startsWith(DATE));
if (!runDirs.length) { console.error(`no runs for ${DATE}`); process.exit(1); }

const norm = (s) => (s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VERSION_RE = /\b(live|remix|remaster(ed)?|acoustic|instrumental|sped[- ]?up|slowed|karaoke|cover|version|edit|mix|demo|radio)\b/i;

// ---------------------------------------------------------------- assemble
const sets = [];
const key = { test: DATE, runs: runDirs, generated: new Date().toISOString(), note: 'PRIVATE. Candidate numbering here is the canonical (ballot) order; the live page shuffles per listener and reports its order in each submission.', sets: [] };

for (const [ai, a] of anchors.entries()) {
  const seen = new Map(); const items = [];
  for (const d of runDirs) {
    const f = path.join(RUNS, d, `${a.id}.json`);
    if (!existsSync(f)) continue;
    const rec = JSON.parse(readFileSync(f, 'utf8'));
    const prov = d.slice(11);
    for (const r of rec.results.slice(0, TOP_N)) {
      const k = norm(r.title) + '|' + norm(r.artist);
      if (seen.has(k)) { seen.get(k).providers.push({ prov, rank: r.rank }); continue; }
      const fixed = !r.spotifyId && SPOTIFY_ID_FIXES[k] ? SPOTIFY_ID_FIXES[k] : null;
      const it = { title: r.title, artist: r.artist, spotifyId: r.spotifyId || fixed || null, spotifyIdSource: r.spotifyId ? 'provider' : (fixed ? 'manual' : null), flags: [], providers: [{ prov, rank: r.rank }], control: false };
      if (VERSION_RE.test(r.title || '')) it.flags.push('alternate version?');
      if (norm(r.artist) === norm(a.artist)) it.flags.push('same artist');
      seen.set(k, it); items.push(it);
    }
  }
  for (const b of BENCHMARKS[a.id] || []) {
    const k = norm(b.title) + '|' + norm(b.artist);
    if (seen.has(k)) { seen.get(k).control = true; seen.get(k).benchmark = 'retrieved-by-provider'; continue; }
    const it = { ...b, flags: [], providers: [], control: true, benchmark: 'added' };
    seen.set(k, it); items.push(it);
  }
  // Canonical order: deterministic, benchmarks interleaved, not clustered.
  const seed = `${DATE}:${a.id}`; let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6D2B79F5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  items.sort((x, y) => (y.spotifyId ? 1 : 0) - (x.spotifyId ? 1 : 0)); // player-less last
  items.forEach((it, i) => { it.id = `S${ai + 1}-${i + 1}`; });
  sets.push({ n: ai + 1, anchor: a, items });
  key.sets.push({ set: ai + 1, anchor: { id: a.id, title: a.title, artist: a.artist, spotifyId: a.spotifyId }, items: items.map((it) => ({ id: it.id, title: it.title, artist: it.artist, spotifyId: it.spotifyId, spotifyIdSource: it.spotifyIdSource || (it.control ? 'benchmark' : null), control: it.control, benchmark: it.benchmark || null, providers: it.providers, flags: it.flags })) });
}
const TOTAL = sets.reduce((n, s) => n + s.items.length, 0);

// ---------------------------------------------------------------- live page
const embed = (id, h = 80) => id
  ? `<iframe class="sp" src="https://open.spotify.com/embed/track/${esc(id)}?theme=0" height="${h}" width="100%" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" title="Spotify player"></iframe>`
  : `<div class="noplayer">No player available for this one</div>`;
const yt = (t, a) => `https://music.youtube.com/search?q=${encodeURIComponent(`${t} ${a}`)}`;
const scale = (name, opts) => opts.map(([v, t]) => `<label class="r"><input type="radio" name="${name}" value="${v}">${t}</label>`).join('');
const S03 = [['0', '0 · None'], ['1', '1 · Faint'], ['2', '2 · Clear'], ['3', '3 · Strong']];
const FIT = [['0', '0 · No'], ['1', '1 · Maybe'], ['2', '2 · Yes'], ['3', '3 · Definitely']];

const CSS = `
:root{--bg:#0a0a14;--fg:#fff;--dim:rgba(255,255,255,.55);--line:rgba(255,255,255,.08);--acc:#6258c8;--glow:#b7afff;--warm:#c9ad7a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 Inter,system-ui,sans-serif;padding:28px 16px 120px;max-width:760px;margin-inline:auto}
h1{font:400 34px/1.1 "Cormorant Garamond",serif;margin:0 0 6px}
h2{font:500 26px/1.2 "Cormorant Garamond",serif;margin:46px 0 4px}
h3{font:600 13px/1.3 Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--glow);margin:0 0 8px}
.lead{color:var(--dim);margin:0 0 14px}
.how{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:18px 0 8px;color:var(--dim)}.how b{color:var(--fg);font-weight:600}
.cmp{border:1px solid var(--line);border-radius:16px;padding:16px;margin:14px 0}
.cmp.done{border-color:rgba(201,173,122,.5)}
.pair{display:grid;gap:12px;grid-template-columns:1fr}@media(min-width:620px){.pair{grid-template-columns:1fr 1fr}}
.lab{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--dim);margin-bottom:4px}
.lab.ref{color:var(--glow)}
.sp{border-radius:12px;display:block;border:0}
.noplayer{height:80px;border:1px dashed var(--line);border-radius:12px;display:flex;align-items:center;justify-content:center;color:var(--dim);font-size:13px}
.alt{font-size:12px;color:var(--dim);margin-top:4px}.alt a{color:var(--glow)}
.q{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:10px 0 2px}
.q .l{flex-basis:100%;color:var(--dim);font-size:13px}
.r{display:inline-flex;align-items:center;padding:7px 12px;border:1px solid var(--line);border-radius:999px;cursor:pointer;user-select:none;font-size:14px;position:relative}
.r:has(input:checked){background:var(--acc);border-color:var(--acc)}
.r input{position:absolute;opacity:0;pointer-events:none}
input[type=text]{width:100%;background:transparent;color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:9px 11px;font:inherit;margin-top:6px}
.setq{border:1px solid rgba(183,175,255,.35);background:rgba(98,88,200,.08);border-radius:16px;padding:16px;margin:18px 0 8px}
.bar{position:fixed;left:0;right:0;bottom:0;background:rgba(10,10,20,.94);backdrop-filter:blur(10px);border-top:1px solid var(--line);padding:12px 16px}
.barin{max-width:760px;margin:0 auto;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.prog{color:var(--dim);font-size:13px;flex:1}
button{background:var(--acc);color:#fff;border:0;border-radius:999px;padding:10px 18px;font:inherit;font-weight:500;cursor:pointer}
button.ghost{background:transparent;border:1px solid var(--line)}button[disabled]{opacity:.5;cursor:default}
.toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:var(--acc);color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;opacity:0;transition:opacity .2s;pointer-events:none}.toast.show{opacity:1}
.thanks{display:none;border:1px solid rgba(201,173,122,.5);border-radius:16px;padding:18px;margin:20px 0}
textarea.out{width:100%;height:110px;background:#0f0f1c;color:var(--dim);border:1px solid var(--line);border-radius:10px;padding:10px;font:12px/1.4 ui-monospace,monospace;display:none;margin-top:10px}
`;

const setHtml = (s) => `
<section data-set="${s.n}">
<h2>Set ${s.n}</h2>
<p class="lead">${s.items.length} comparisons. The reference is the same song in every one.</p>
<div id="set-${s.n}-items">
${s.items.map((it, i) => `
<div class="cmp" data-id="${it.id}">
  <h3>Set ${s.n} · Comparison <span class="num">${i + 1}</span> of ${s.items.length}</h3>
  <div class="pair">
    <div><div class="lab ref">Reference</div>${embed(s.anchor.spotifyId)}</div>
    <div><div class="lab">Candidate</div>${embed(it.spotifyId)}${it.spotifyId ? '' : `<div class="alt"><a href="${yt(it.title, it.artist)}" target="_blank" rel="noopener">Listen on YouTube Music ↗</a></div>`}</div>
  </div>
  <div class="q"><span class="l">1 · How similar are the tunes you could hum?</span>${scale(`m-${it.id}`, [...S03, ['x', "Can't tell"]])}</div>
  <div class="q"><span class="l">2 · Overall musical connection — groove, instruments, texture, feel</span>${scale(`c-${it.id}`, S03)}</div>
  <div class="q"><span class="l">3 · Would you put it in a playlist next to the reference?</span>${scale(`f-${it.id}`, FIT)}</div>
  <div class="q"><span class="l">Optional · What did you hear that most influenced your melody score?</span><input type="text" name="w-${it.id}" placeholder="a phrase, the chorus tune, the beat, the guitar…"></div>
</div>`).join('')}
</div>
<div class="setq">
  <h3>End of Set ${s.n}</h3>
  <div class="q"><span class="l">Which candidate had the closest melody to the reference?</span>
    <span id="set-${s.n}-picks">${s.items.map((it, i) => `<label class="r" data-pick="${it.id}"><input type="radio" name="p-${s.n}" value="${it.id}">Comparison <span class="num">${i + 1}</span></label>`).join('')}</span>
    <label class="r"><input type="radio" name="p-${s.n}" value="tie">Tie</label>
    <label class="r"><input type="radio" name="p-${s.n}" value="none">None</label>
  </div>
</div>
</section>`;

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Resonance — Listening Study</title><meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Inter:wght@400;500;600&display=swap">
<style>${CSS}</style></head><body>
<h1>Resonance — Listening Study</h1>
<p class="lead">${TOTAL} short comparisons in three sets. About 20 minutes. There are no right answers.</p>
<div class="how">
  <b>How it works.</b> Each comparison has two players: the <b>Reference</b> (the same song throughout a set) and a <b>Candidate</b>. Play 20–30 seconds of each, then answer three quick questions. The first is about the <b>tune</b> — the part you could hum. The second is about everything else musical: groove, instruments, texture, feel. The third is simply whether you'd want them together in a playlist.
  <div style="margin-top:8px">Players give a 30-second preview; sign in to Spotify inside the player for the full track. Your progress saves on this device; tap <b>Submit</b> at the end.</div>
</div>
<div class="q"><span class="l">Your name or initials</span><input type="text" id="who" placeholder="so we know whose ears these are"></div>
${sets.map(setHtml).join('')}
<h2>Submit</h2>
<p class="lead">Your answers are sent to the study directly. If that fails, a Copy button appears.</p>
<div class="thanks" id="thanks"><b>Thank you.</b> Your answers are in. You can close this page.</div>
<textarea class="out" id="out" readonly></textarea>
<div class="bar"><div class="barin"><span class="prog" id="prog"></span><button class="ghost" id="copy" style="display:none">Copy results</button><button id="submit">Submit</button></div></div>
<div class="toast" id="toast"></div>
<script>
const TEST='${DATE}', KEY='resonance.study.'+TEST;
const SETS=${JSON.stringify(sets.map((s) => ({ n: s.n, ids: s.items.map((i) => i.id) })))};
let st={};try{st=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch{}};
// Per-listener session + order. Seeded by the session id so a reload keeps the same order.
if(!st.sessionId){st.sessionId=Math.random().toString(36).slice(2,10);save()}
function rng(seed){let h=2166136261;for(const c of seed){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return()=>{h+=0x6D2B79F5;let t=Math.imul(h^(h>>>15),1|h);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296}}
st.order={};
for(const s of SETS){const ids=[...s.ids];const r=rng(st.sessionId+':'+s.n);for(let i=ids.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}
  st.order[s.n]=ids;const host=document.getElementById('set-'+s.n+'-items');const picks=document.getElementById('set-'+s.n+'-picks');
  ids.forEach((id,i)=>{const el=host.querySelector('[data-id="'+id+'"]');el.querySelector('.num').textContent=i+1;host.appendChild(el);const p=picks.querySelector('[data-pick="'+id+'"]');p.querySelector('.num').textContent=i+1;picks.appendChild(p)})}
save();
const who=document.getElementById('who');who.value=st.who||'';who.addEventListener('input',()=>{st.who=who.value;save()});
for(const el of document.querySelectorAll('[name]')){const k=el.name;if(el.type==='radio'){if(st[k]===el.value)el.checked=true;el.addEventListener('change',()=>{st[k]=el.value;save();prog()})}else{if(k in st)el.value=st[k];el.addEventListener('input',()=>{st[k]=el.value;save()})}}
const ALL=SETS.flatMap(s=>s.ids);
function prog(){let n=0;for(const id of ALL){const d=['m','c','f'].every(q=>st[q+'-'+id]!=null);document.querySelector('[data-id="'+id+'"]').classList.toggle('done',d);if(d)n++}document.getElementById('prog').textContent=n+' of '+ALL.length+' rated'}
prog();
function payload(){const ratings={};for(const id of ALL)ratings[id]={melody:st['m-'+id]??null,connection:st['c-'+id]??null,fit:st['f-'+id]??null,influence:st['w-'+id]||''};
  const setPicks={};for(const s of SETS)setPicks[s.n]=st['p-'+s.n]??null;
  return{test:TEST,listener:st.who||'',sessionId:st.sessionId,order:st.order,ratings,setPicks,submittedAt:new Date().toISOString()}}
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1800)}
const btn=document.getElementById('submit'),copy=document.getElementById('copy');
btn.onclick=async()=>{const rated=ALL.filter(id=>st['m-'+id]!=null).length;if(rated<ALL.length&&!st.confirmPartial){st.confirmPartial=1;save();toast('Only '+rated+' of '+ALL.length+' rated — tap Submit again to send anyway');return}
  btn.disabled=true;btn.textContent='Sending…';
  try{const r=await fetch('/api/ratings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload())});const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw new Error(j.error||('HTTP '+r.status));
    st.submitted=j.id;save();document.getElementById('thanks').style.display='block';document.getElementById('thanks').scrollIntoView({behavior:'smooth'});btn.textContent='Submitted';toast('Sent — thank you')}
  catch(e){btn.disabled=false;btn.textContent='Retry submit';copy.style.display='inline-block';toast('Could not send ('+e.message+'). Use Copy results.')}};
copy.onclick=async()=>{const t=JSON.stringify(payload());try{await navigator.clipboard.writeText(t);toast('Copied — paste it to Andrew')}catch{const o=document.getElementById('out');o.value=t;o.style.display='block';o.select()}};
if(st.submitted){btn.textContent='Submitted';btn.disabled=true;document.getElementById('thanks').style.display='block'}
</script></body></html>`;

// ---------------------------------------------------------------- ballot (print)
const ballot = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Resonance — Listening Study Ballot</title><meta name="robots" content="noindex">
<style>body{font:12px/1.4 Inter,system-ui,sans-serif;color:#000;background:#fff;margin:24px;max-width:800px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px;page-break-after:avoid}
table{width:100%;border-collapse:collapse;margin-bottom:8px}th,td{border:1px solid #000;padding:5px 6px;text-align:left;vertical-align:top}th{background:#eee;font-weight:600}td.sc{white-space:nowrap;font-family:ui-monospace,monospace}
.note{color:#333;margin:0 0 10px}.sig{margin-top:14px}@media print{.noprint{display:none}}</style></head><body>
<h1>Resonance — Listening Study · Ballot</h1>
<p class="note"><b>Listener:</b> ____________________ &nbsp; <b>Date:</b> __________ &nbsp; <b>Session code (from the web page, if used):</b> __________</p>
<p class="note">Scales: <b>Melody</b> = how similar are the tunes you could hum — 0 none · 1 faint · 2 clear · 3 strong · X can't tell. <b>Connection</b> = overall musical connection (groove, instruments, texture, feel) 0–3. <b>Fit</b> = would you playlist it next to the reference 0–3. Circle one per column. This sheet uses the <b>canonical order</b>; the web page shuffles, so note the song if you also used the page.</p>
${sets.map((s) => `<h2>Set ${s.n} — Reference: ${esc(s.anchor.title)} — ${esc(s.anchor.artist)}</h2>
<table><tr><th style="width:28px">#</th><th>Candidate</th><th style="width:110px">Melody</th><th style="width:90px">Connection</th><th style="width:90px">Fit</th><th>What influenced your melody score? (optional)</th></tr>
${s.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.title)} — ${esc(it.artist)}</td><td class="sc">0 1 2 3 X</td><td class="sc">0 1 2 3</td><td class="sc">0 1 2 3</td><td></td></tr>`).join('')}
</table>
<p class="note"><b>Closest melody in Set ${s.n}:</b> # ____ &nbsp; □ Tie &nbsp; □ None</p>`).join('')}
<p class="sig">Return this sheet to Andrew. Thank you.</p>
<p class="noprint"><button onclick="print()">Print</button></p>
</body></html>`;

// ---------------------------------------------------------------- private sheets
const passage = `# Passage Sheet — PRIVATE (Andrew only)

*Fill this in BEFORE listening to any provider results. It records what you
hear in your own matches so listener comments can be compared against a
stated reason rather than a reconstructed one. Keep it out of the public
folder; it lives in docs/eval-runs, which listeners never see.*

For each pair: the passage in the reference and in the match that sound
alike (mm:ss–mm:ss), whether the connection is there **throughout** or only
in a **particular phrase**, and why in your own words. Mark the last column
if your intended match depends on a passage the Spotify preview does not
play — that pair gets a separate follow-up rather than a bad test.

| # | Reference | Your match | Reference passage | Match passage | Throughout / phrase | Why they connect (your words) | Preview covers it? |
|---|---|---|---|---|---|---|---|
| 1 | With You — Chris Brown | Go On Girl — Ne-Yo | | | | | |
| 2 | With You — Chris Brown | Tattoo — Jordin Sparks | | | | | |
| 3 | Find Your Love — Drake | Heartless — Kanye West | | | | | |
| 4 | Blinding Lights — The Weeknd | Physical — Dua Lipa | | | | | |

When you fill "why," try to name the carrier: **tune shape** (the notes),
**phrase timing** (where the vocal lands against the beat), **beat/groove**,
**instrumentation**, or **production/texture**. The analysis separates these
when listener comments allow it.
`;

const tallyCsv = ['listener,set,comparison,candidate_id,canonical_num,control,melody,connection,fit,influence_text,set_pick']
  .concat(sets.flatMap((s) => s.items.map((it, i) => `,${s.n},,${it.id},${i + 1},${it.control ? 'Y' : ''},,,,,`))).join('\n') + '\n';

const analysis = `# Analysis Plan — ${DATE} study

Data: one JSON per submission in Vercel Blob under \`ratings/${DATE}/\`.
Pull and aggregate with \`node tools/eval/tally.mjs ${DATE}\` (needs
BLOB_READ_WRITE_TOKEN). Andrew submits too, under a known name, so his own
ratings sit in the same table as everyone else's.

Three results, reported separately:

1. **Which personal benchmarks MusicAtlas retrieved on its own.** From the
   answer key, not from listeners. As of this run: Go On Girl (rank 5 for
   With You) — yes; Tattoo, Heartless, Physical — not in the top 20.
   Catalogue availability recorded separately (all four exist in MusicAtlas's
   corpus is NOT established; only that they weren't returned).

2. **Which provider results listeners rated as melodic matches.** Per
   candidate: share of listeners with melody ≥ 2, mean melody, mean
   connection, mean fit, and how often it was picked "closest melody" in its
   set. Controls (benchmarks) are shown in the same table but flagged and
   excluded from provider metrics. Call out any provider result whose melody
   share equals or beats the benchmark(s) in the same set.

3. **Where listeners agreed — with each other and with Andrew's reason.**
   Agreement per item: modal-answer share and spread. Alignment with Andrew:
   how listeners rated the four benchmarks versus his stated passage-sheet
   reason. Influence comments are bucketed by carrier when wording supports
   it — tune/hum/notes/melody → *tune shape*; timing/rhythm of the vocal/
   phrasing → *phrase timing*; beat/drums/groove → *beat*; guitar/synth/piano/
   instrument → *instrumentation*; production/sound/texture/vibe/feel →
   *production*. Comments that don't name a carrier stay unbucketed; nothing
   is inferred.

Disagreement is data. The write-up ends with recurring patterns and a
proposed criteria list for a second test with **new** seed songs. Weights
stay open.

Known limitations to state in the write-up: label-chosen 30 s previews
(excerpt and loudness not controlled); listeners can see titles in the
player; small N.
`;

// ---------------------------------------------------------------- write
const pub = path.join(ROOT, 'public', 'eval', DATE);
const priv = path.join(RUNS, `${DATE}-study`);
await mkdir(pub, { recursive: true }); await mkdir(priv, { recursive: true });
await writeFile(path.join(pub, 'index.html'), page);
await writeFile(path.join(pub, 'ballot.html'), ballot);
await writeFile(path.join(priv, 'answer-key.json'), JSON.stringify(key, null, 2));
if (!existsSync(path.join(priv, 'passage-sheet.md'))) await writeFile(path.join(priv, 'passage-sheet.md'), passage);
await writeFile(path.join(priv, 'tally-sheet.csv'), tallyCsv);
await writeFile(path.join(priv, 'ANALYSIS.md'), analysis);
console.log(`live study : public/eval/${DATE}/index.html  (${TOTAL} comparisons, ${sets.length} sets)`);
console.log(`ballot     : public/eval/${DATE}/ballot.html`);
console.log(`private    : docs/eval-runs/${DATE}-study/{answer-key.json, passage-sheet.md, tally-sheet.csv, ANALYSIS.md}`);
for (const s of key.sets) console.log(`  set ${s.set}: ${s.items.length} items, controls = ${s.items.filter((i) => i.control).map((i) => `${i.id} ${i.title}${i.benchmark === 'retrieved-by-provider' ? ' (also provider rank ' + i.providers[0].rank + ')' : ''}`).join('; ')}`);
