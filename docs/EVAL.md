# Resonance — Evaluation Protocol

*Reproducible baseline for recognition and recommendation quality. Created 2026-09-17.*

The point of this document is to stop "it feels better" from counting as
evidence. Every change to recognition or recommendations should be measured
against the same fixed inputs, before and after.

**Nothing in this file has been run yet.** The recognition changes in `762f9ce`
are justified by provider documentation, not by measurement. Until Test A is
executed twice — once on the pre-change build, once after — the correct
statement is "changed on documented grounds, effect unmeasured."

---

## Test A — Recognition accuracy and latency

### Why sections matter

The reported failure was section-dependent: intros and instrumental passages
recognise worse than choruses. That is expected — fingerprinting needs
spectral detail, and a sparse intro has less of it. The test must therefore
sample sections deliberately rather than just "play a song."

### Fixed track set

Pick **12 tracks** and keep them forever. Suggested spread — replace with
music you actually own or stream, but keep the distribution:

| # | Track | Why it's in the set |
|---|---|---|
| 1 | A current chart pop song | Easy case, should always pass |
| 2 | Metro Boomin — Superhero (Heroes & Villains) | The known anchor from live testing |
| 3 | A dense rock/metal track | High spectral energy |
| 4 | A sparse acoustic/singer-songwriter track | Low information density |
| 5 | A fully instrumental / ambient track | Hardest case, no vocal anchor |
| 6 | A classical piece | Often poorly fingerprinted |
| 7 | A Hindi-language track | Language-filter test material |
| 8 | A Tamil or Telugu track | Deliberately tests sparse-metadata repertoire |
| 9 | A Korean or Japanese track | Non-Latin script, good catalogue coverage |
| 10 | A Spanish-language track | Well-covered non-English |
| 11 | An indie/long-tail track under ~50k listeners | Catalogue-edge case |
| 12 | A pre-1970 recording | Old master, different mastering profile |

### Sections

For each track, test **4 points**: `intro` · `verse` · `chorus` · `instrumental/bridge`.
Use the same timestamps every run — write them down. 12 × 4 = **48 trials per run**.

### Conditions

Run the whole matrix in **quiet** first (12 × 4 = 48). Then repeat the
**12 choruses only** in **noisy** (TV or conversation at normal volume, phone
~2 m from the speaker) — 12 extra trials. **48 + 12 = 60 trials per run.**

The noisy condition is deliberately restricted to choruses: noise is a
per-condition question, not a per-section one, and 96 trials is more than a
person will repeat reliably. If a noisy-condition result looks surprising,
expand to the full 12 × 4 × 2 = 96 for that run and say so in the run notes.

### Paired comparison design

Configurations must be compared with everything else held constant. The
minimum informative sequence:

| Run | Mic processing | Capture | Retry | Isolates |
|---|---|---|---|---|
| A0 | browser default | 5 s | off | the pre-`762f9ce` baseline (live site today) |
| A1 | raw (EC/NS/AGC off) | 5 s | off | mic processing alone |
| A2 | raw | 10 s | off | capture length alone |
| A3 | raw | 10 s | on | the shipped configuration |

Use `?diag=1` and `window.__resonanceDiagCSV()` to export applied audio
settings and timings per attempt — the *applied* values are the evidence
that a configuration was actually in effect on that browser.

### What to record

| Field | Values |
|---|---|
| `track_id` | 1–12 |
| `section` | intro / verse / chorus / instrumental |
| `condition` | quiet / noisy |
| `outcome` | correct / wrong / no_match / error |
| `attempts` | 1 or 2 (did the retry fire?) |
| `seconds_to_result` | stopwatch from tap to result screen |
| `wrong_match_title` | fill in only when outcome = wrong |

### Metrics that matter

- **Correct rate** overall, and broken out by section. The section breakdown is
  the whole point — a flat improvement in the average could hide intros getting
  worse.
- **Wrong-match rate.** This is the metric to protect. A wrong match is worse
  than a no-match, because the user is confidently misled and every downstream
  recommendation is built on a false anchor. **A change that raises the correct
  rate while also raising the wrong-match rate is a regression.**
- **Median and 90th-percentile time to result.** Capture went 5s → 10s, so
  median time *should* get worse by roughly 5 seconds. That is a deliberate
  trade. The question is whether accuracy paid for it.
- **Retry firing rate.** Each retry is one extra AudD request. At $5/1,000 this
  is the cost lever to watch.

### Honest expectation

The mic-constraint fix should help most on tracks 4, 5, 6 and in the noisy
condition — those are where voice-optimised noise suppression does the most
damage. If it shows no effect there, the hypothesis was wrong and the constraint
change should be reconsidered rather than defended.

---

## Test B — Recommendation quality (the one that decides the product)

Objective revised 2026-09-20: an **audible, specific musical connection**,
by any route — melody/phrasing, groove, instrumentation, production texture,
or a combination. See `docs/ANCHORS.md` for the definition and the three
reference groups.

### Why automated scores can't settle this
No published benchmark measures "different song, convincing musical
connection." The instrument is a human ear, and it has to be Andrew's,
because the product promise is his taste.

### Protocol
1. Query each anchor **alone** on each available provider; keep up to 20
   results per provider in original order with identifiers.
2. Build a **blind** listening queue of the top 5 per anchor per provider:
   provider hidden, scores hidden, captions hidden. Deduplicate across
   providers for listening; keep each provider's ranks for analysis. Flag
   covers / remixes / alternate versions separately.
3. Andrew rates each: connection 0–3, resembles-group, appeal 0–3, and a
   free-text "what sounds related."
4. Then reveal the caption and rate explanation accuracy.
5. Inspect ranks 6–20 only if it decides whether retrieval or ranking is
   failing.

### Metrics
- **Convincing @5**: results with connection ≥ 2 in the top five, per anchor.
- **Group resemblance rate** among convincing results.
- **Known-positive present** (evidence, not a requirement) and **catalogue
  availability** of the positives, recorded separately.
- **Duplicate / alternate-version rate.**
- **Explanation accuracy** (true / vague / false), scored after listening.
- **Language metadata availability** on results, per provider.
- Latency, request count, and cost per anchor.

### Success criteria (product targets, not research thresholds)
A provider is worth expanding to new anchors if it reaches **≥ 3 of 5
convincing** on at least two of the three anchors, with duplicate rate low
enough not to dominate the list. Provisional; set before results are seen.

### Live study (2026-12-30)
Built by `tools/eval/study.mjs` from the 2026-12-13 MusicAtlas run: 18
comparisons (provider top 5 per set + Andrew's four benchmarks as hidden
controls; Go On Girl counts once, provider rank 5). Melody asked first with a
"Can't tell" option, then connection and playlist fit, then per-set closest
melody. Candidate order varies per listener; submissions store to Vercel
Blob via `api/ratings.js`; `tools/eval/tally.mjs` aggregates. Private key,
passage sheet, tally sheet and analysis plan: `docs/eval-runs/2026-12-13-study/`.

### Baseline
Current live output (ReccoBeats, seed-only) for these anchors was verified
2026-09-20: poor relevance in the tested configuration; no known positive
present for any anchor. Files: `docs/eval-runs/2026-09-20-reccobeats/`.

## Test C — Language filter

Not yet implemented. When it is:

| Metric | Definition | Target |
|---|---|---|
| Coverage | share of recommended tracks with a resolved language | measure, don't guess |
| Precision | of tracks labelled language L, share actually sung in L | high — a wrong label is worse than unknown |
| Unknown rate | share resolving to unknown | expected 20–40% overall, worse for Tamil/Telugu/Malayalam |
| Instrumental accuracy | share of instrumental tracks correctly flagged | |
| Latency | added time to first render | must be ~0; resolution is asynchronous |

Deliberate stress cases: a romanised Hindi lyric (the known failure mode of
lyrics-based detection), a code-switched Punjabi/English track, a Latin-script
Japanese title, and a karaoke/instrumental version of a song with lyrics.

---

## Test D — Cost per completed discovery

Per 100 recognitions, record: AudD requests (including retries), MusicBrainz
lookups, iTunes lookups, and any embedding compute. Divide by the number of
recognitions that produced a result the listener actually engaged with.

Current known unit cost: **AudD $5 per 1,000 requests**. Everything else in the
stack is currently free (ReccoBeats keyless, iTunes keyless, MusicBrainz free
for non-commercial use).

---

## Recording results

Keep runs in `docs/eval-runs/` as `YYYY-MM-DD-<label>.csv`, one row per trial,
columns as listed above. Never overwrite a previous run — the comparison *is*
the evidence.
