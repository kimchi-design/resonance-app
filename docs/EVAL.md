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

## Test B — Melodic similarity (the one that actually decides the product)

### Why automated scores can't settle this

No published benchmark measures "different song, recognisably similar hook."
Cover-song datasets measure *the same* song across performances. So the only
valid instrument here is a human ear, and it has to be yours, because the
product promise is your taste.

### Build the labelled set

For **10 anchor songs** (reuse tracks 1–10 above), collect the current top 10
recommendations. That's 100 pairs. For each pair, rate melodic connection:

| Score | Meaning |
|---|---|
| **3** | Shares a recognisable melodic idea — contour, phrasing, or hook shape |
| **2** | Musically related; harmony or phrasing rhymes, melody doesn't |
| **1** | Same general vibe or production only |
| **0** | No musical relationship. Genre or popularity match at best |

**Primary metric: proportion of recommendations scoring 2 or 3.** Call it
*melodic precision @10*. Everything else is secondary.

Also log, per pair:
- Was the displayed caption ("Slower pace", "Brighter mood") *accurate*?
- Did the caption describe something you could actually hear?

Caption accuracy is measured separately from similarity on purpose. The current
system generates captions from scalar features *after* selection, so a caption
can be technically correct about a recommendation that is musically irrelevant.
Conflating the two hides that.

### Baseline prediction

Based on the observed Metro Boomin → Coldplay / The Offspring / Melanie
Martinez result, and on a live probe where The Weeknd's "Blinding Lights"
returned Gunna and Ken Carson, I expect current melodic precision @10 to land
**low — plausibly under 0.2**. Record the real number before building anything,
so the eventual comparison is against fact rather than against my guess.

### Side-by-side format

For each anchor, a two-column sheet: current top 10 on the left, candidate-system
top 10 on the right, **with system labels hidden** while rating. Blind matters
more than it sounds — knowing which column is "the new one" will move scores.

---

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
