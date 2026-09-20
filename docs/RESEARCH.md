# Resonance — Research & Audit Reconciliation

*Dated findings on providers, models, audio permissions, and language data.
Every claim is labelled. Last updated 2026-09-20.*

Labels: **VERIFIED-CODE** (read in the repo) · **MEASURED** (observed at
runtime, with the query) · **DOCUMENTED** (official provider docs/paper, URL
given) · **HYPOTHESIS** (plausible, untested) · **UNVERIFIED** (could not
confirm).

---

## 0. Objective revision (2026-09-20) and what it changes

Andrew's reference groups (see `docs/ANCHORS.md`) broaden the target from
"melodic similarity" to an **audible, specific musical connection** carried
by melody/phrasing *or* by a distinctive combination of rhythm,
instrumentation, production texture and bass. Generic genre/era/mood/
popularity overlap is still insufficient.

Consequences for the findings below:
- Cyanite's documented model inputs — "rhythm, harmony, instruments, timbre,
  and movement" — were a weak fit for melody-first and are a **plausible fit**
  for the revised objective. It moves from "worth a trial" to the lead
  candidate for retrieval. Fit is still unproven until Andrew listens.
- Version-identification models (Discogs-VINet) lose priority: they are
  built to ignore timbre and instrumentation, which the revised objective
  treats as legitimate routes to similarity. Reconsider only if hosted
  retrieval fails.
- The evaluation records a *dominant connection* per result rather than a
  melody score, and imposes no fixed feature weights before listening.
- The three groups are development examples, not holdouts.

## 1. Reconciliation of earlier claims

| Earlier claim | Status now | Basis |
|---|---|---|
| Browser defaults enabled all voice-processing features | **HYPOTHESIS → instrumented.** Requested vs *applied* settings are now recorded per attempt (`src/utils/diagnostics.js`, `?diag=1`). Applied values differ by browser/device; nothing is asserted until the CSV shows it. | `MediaStreamTrack.getSettings()` |
| Mic processing is the most likely cause of wrong matches | **HYPOTHESIS.** Untested. `docs/EVAL.md` runs A0→A1 hold capture length constant to isolate it. | — |
| No hosted API provides melodic similarity at any price | **WITHDRAWN.** Replaced with §3: of the providers examined, none *documents* melody as a similarity input; two search a hosted catalogue by ID and are worth trialling. | Cyanite docs, MusicAtlas docs |
| Cyanite ≈ $30,000/month | **WITHDRAWN — wrong product.** That figure applied the AWS SageMaker *tagging* listing ($1/inference) to similarity *search*. Actual entry point: API fee stated as €290/month (blog dated 2025-10-06, updated 2026-05-06) plus a quotable search subscription; free test environment on request. Per-search price UNVERIFIED. | https://cyanite.ai/blog/music-analysis-api/ |
| Discogs-VINet is the model for this product | **CANDIDATE only.** Trained for versions of the *same* work; usefulness on different-song melodic kinship is unproven and must be shown on reserved anchors. | arXiv:2410.17400 |
| Transient preview processing + persistent vectors is commercially clean | **WITHDRAWN.** Apple's archived Search API terms restrict previews to promotional use, "streamed only, and not downloaded, saved, cached." Deleting audio after analysis does not create permission. Not a production path without written clarification. | Apple iTunes Search API docs (archived) |
| ISRC makes language filtering "solved" | **MEASURED: no.** 25 real candidates → 11 with a usable language (44%). See §5. | MusicBrainz `/ws/2/isrc/` |
| The eval matrix has 60 trials | **Arithmetic documented:** 48 quiet (12×4) + 12 noisy choruses = 60. Full 96 optional. Now explicit in EVAL.md. | — |
| `listeners` shown on cards is real | **VERIFIED-CODE: it was synthesised** from Spotify popularity by a log curve and displayed as telemetry. Removed in `9d31e10`; cards now show `Popularity NN` (real, 0–100). `sim` is a rank prior and is documented as such where it feeds the Discovery Dial. | `src/main.js`, `src/services/reccobeatsService.js` |
| Re-rank ReccoBeats candidates with a melody model as the first increment | **WITHDRAWN.** Candidate pools are incoherent (§2); a re-ranker cannot recover songs it never receives. | MEASURED |

---

## 2. Candidate retrieval — ReccoBeats (MEASURED 2026-09-19)

Queries via the live proxy `https://resonance-app-two.vercel.app/api/reccobeats`.

- **Size cap.** `size=100` returned 50; `size=20` returned 16 and, on another
  call, 40+. Returned count is not the requested count.
- **Seed influence is weak.** Seed "Blinding Lights" (The Weeknd): pool
  included regional Mexican banda, Turkish rap, a Disney cast recording,
  Van Halen, OneRepublic. Seed "Shape of You": Brazilian funk, K-pop, a
  Persona game OST, country. Seed Gunna (ReccoBeats UUID): Sabaton, Kesha,
  Stereophonics, The Minions.
- **Feature targeting exists but does not help our objective.** Flat params
  `acousticness, danceability, energy, instrumentalness, liveness,
  speechiness, valence, tempo, loudness, key, mode, popularity`, plus
  `featureWeight` (int 1–5) and `negativeSeeds` (DOCUMENTED existence via
  changelog 2025-05-24 / 2025-06-17; names MEASURED by probing; the docs
  parameter table is client-rendered and unfetchable). Passing the anchor's
  full feature vector at `featureWeight=5` still returned Megadeth, a
  Bollywood item song and George Benson for a synth-pop seed.
- **Reading.** ReccoBeats' own description is "clusters … audio features."
  Nine scalar features are genre-, language- and melody-blind by
  construction. It is a mood/energy neighbour finder, not a music-similarity
  engine. **Decision (per the §6 rule): retrieval is the bottleneck; do not
  build a re-ranker on this pool.**
- **Bounded verification (2026-09-20, MEASURED; files in
  `docs/eval-runs/2026-09-20-reccobeats/`).** Seed identity confirmed via
  `/track?ids=` for all three anchors. Invalid or missing seed → HTTP 400
  (no silent fallback). Seed-only results are **deterministic** (cache-busted
  repeats identical, 17–19 items for size=20) and are returned sorted by
  ReccoBeats UUID — no relevance order is exposed. Pools track the seed's
  popularity band (seed pop 55 → results 47–66; 76 → 59–91; 87 → 55–77) with
  no detectable musical affinity; no known positive reference appeared for
  any anchor. With the anchor's own features at `featureWeight=5`, **all
  three anchors returned the same 44-track pool** and `size` was ignored;
  `popularity=15` was not honoured. ID→track mapping verified on 9/9 Spotify
  links. **Conclusion: poor relevance in every tested configuration.**
  Retrieval from ReccoBeats is set aside; audio-features lookups stay.
- ToS: free for commercial use; metadata originates from Spotify and
  compliance with Spotify's terms is on us; may be shut down at any time.
  https://reccobeats.com/docs/documentation/terms-of-service

---

## 3. Hosted catalogue-similarity providers (DOCUMENTED, 2026-09-19)

The constraint that matters: we cannot lawfully bulk-fetch commercial audio,
so a provider that searches **its own catalogue by track ID** sidesteps the
audio-access problem for retrieval.

### Cyanite (api-docs.cyanite.ai)
- **Spotify-ID query → Spotify-catalogue results, no audio upload:**
  `spotifyTrack(id).similarTracks(target:{spotify:{}}, first:N)` and the
  newer `advancedSearch(trackID, target:{spotify:{}})`. DOCUMENTED.
- **Segment search:** `searchMode: {interval:{start,end}}` or
  `mostRepresentative`; `advancedSearch` can return per-segment scores.
  Spotify anchors are analysed from the **30-second preview**, so intervals
  must fall inside it.
- **Anchor must already be analysed**; otherwise `spotifyTrackEnqueue`
  (fails if the track has no Spotify preview). Spotify analysis and
  similarity are **permission-gated** on new accounts (`notEligible`,
  "not authorized … v7") — contact sales to enable.
- **Model inputs, verbatim:** "rhythm, harmony, instruments, timbre, and
  movement"; marketing: "sound, vibe, and era." **Melody is never claimed.**
  Expect production/mood neighbours; melodic recall is the thing to measure.
- **Filters:** bpm, genre, key, voice (e.g. instrumental); no language or
  region filter on similarity.
- **Terms:** service-bureau restriction and a "Users" definition that does
  not clearly cover anonymous consumers. Needs written confirmation.
- **Cost:** €290/month API fee (blog, dated) + search subscription (quote).
  Per-search price UNVERIFIED. Free test environment on request.
- Independent quality evaluations: none found.

### MusicAtlas (musicatlas.ai) — DOCUMENTED 2026-09-20
- `POST https://musicatlas.ai/api/similar_tracks` with `{artist, track}`;
  Bearer key, self-serve at musicatlas.ai/developer/request-key. Optional
  `embed=1` **skips validation/resolution — do not use** for evaluation.
  Response: `source_track` (with `in_catalog`, "did you mean" suggestion)
  and matches with `artist, title, platform_ids {spotify, youtube,
  apple_music, deezer}, platform_urls`. No scores, no language field, no
  segment search.
- Tiers: Free 100 req/day; Builder $49/mo (1,000/day); Pro $199/mo
  (10,000/day); rolling 24-h window.
- Terms page is skeletal: prohibits scraping and redistribution "without
  permission"; silent on end-user display, caching, attribution. Needs a
  written answer before production use.
- Quality UNVERIFIED. Cheapest trial; blocked only on a key.

### Ruled out
- **Musiio** — API shut down Feb 2026. **AIMS** — searches *your* catalogue
  only (needs audio). **ACRCloud Cover Song ID** — identification of
  versions, not graded retrieval; no pricing.

### Self-hosted candidates (for the offline experiment only)
| Model | Code | Weights | What it encodes | Note |
|---|---|---|---|---|
| Discogs-VINet | MIT | released | melodic/harmonic contour, version-invariant (CQT) | 5.2M params, CPU-viable; different-song behaviour unproven |
| basic-pitch (Spotify) | Apache-2.0 | released | polyphonic note transcription | official README: works best on one instrument at a time — treat as experimental on dense mixes |
| LAION-CLAP | CC0 | released | semantic/mood/texture | secondary signal only |
| MERT / MuQ / MERIT / MelodySim | MIT code | **CC-BY-NC** | general music SSL / melody heads | non-commercial weights → not production dependencies |

The cited MERT/MuQ result (~8–9% top-1 on cross-performance jazz-standard
recognition, arXiv:2607.00777) is a *tune-identity* task on 10-s windows;
it supports "general SSL embeddings favour performer/recording similarity,"
not "MERT is useless for recommendation." Setup to re-read before relying on
it further.

---

## 4. Audio permissions (the five questions)

| Source | Code usable | Weights usable | Audio may be analysed for this purpose | Derived features storable commercially | Other restrictions |
|---|---|---|---|---|---|
| iTunes Search previews | n/a | n/a | **UNVERIFIED — terms say promotional use, "streamed only, not downloaded, saved, cached"** (archived doc) | UNVERIFIED | affiliate-context framing |
| Deezer previews | n/a | n/a | **No** — non-commercial only (developer terms) | No | anti-circumvention clause |
| Jamendo | n/a | n/a | non-commercial free; commercial by contract | by contract | attribution + backlink; no caching |
| Free Music Archive | n/a | n/a | per-track CC licence (many NC/ND) | per licence | catalogue is not what users search for |
| **Andrew's own purchased/streamed library** | — | — | **private offline analysis for R&D is the safe path for the experiment** | not a distribution question | never redistribute |

**Position:** run the offline model comparison on Andrew's own library and
CC audio. Do not build production around preview analysis. Provider question
to send Apple/legal if we ever want to: *"Does transient, in-memory analysis
of a Search API preview to derive a non-reversible feature vector, with no
audio retained, fall within the promotional-use terms?"* Assume **no** until
answered.

---

## 5. Language data — MusicBrainz via ISRC (MEASURED 2026-09-19)

25 real recommendation candidates (English pop, regional Mexican, Turkish
rap, Bollywood, Brazilian, J-pop, rap), queried
`/ws/2/isrc/<isrc>?inc=work-rels&fmt=json` sequentially at ≤1 req/s.

| Outcome | Count |
|---|---|
| Resolved to a recording | 21 / 25 |
| Has a work relation | 13 / 25 |
| **Specific language available** | **11 / 25 (44%)** — 9 eng, 1 hin, 1 spa |
| Work linked but `languages` empty | 2 |
| `zxx` (instrumental) | 0 |
| 404 | 4 (Turkish, Brazilian, two regional Mexican) |

Every language that *was* present looked correct. Coverage collapses on
2024–2026 releases (6 of 7 had no work link or 404'd) and on non-Anglo
repertoire (no Turkish, Brazilian or J-pop candidate resolved to a language).

**Implication.** MusicBrainz is a high-precision, low-recall signal. It can
label; it cannot gate. Design: `languages` known → filter applies;
unknown (~55%+) → included by default, labelled "Language unknown," with a
one-tap "include unknown" policy the user controls. A lyrics-text fallback
(LRCLIB + fastText `lid.176.ftz`, with a romanisation guard) is the next
recall lever; Musixmatch has the ideal schema (`lyrics_language`,
`instrumental`) but its commercial terms are UNVERIFIED. Rate limit 1 req/s
means resolution is asynchronous and cached, never in the request path.

Language, artist country, release country and `availableCountries`
(distribution territory) are four different things and stay in four
different fields.

---

## 6. Recognition providers (DOCUMENTED, 2026-09-17)

- **AudD:** `return` valid values `musicbrainz, apple_music, spotify, deezer`
  (`timecode` always present; not a return value). Confidence `score` is
  plan-gated (Startup+) and the docs/glossary conflict on whether the
  standard endpoint returns it — **ask AudD in writing before paying for
  it.** Standard endpoint returns a single top match, no candidate list.
  Guidance: analyses up to ~12 s, more helps. $5/1,000 PAYG, 300 free.
- **ACRCloud:** `score` is mandatory, documented 70–100 for music; returns
  `language` (optional field, fill rate unpublished) and `play_offset_ms`;
  SDKs default to 10 s; prefers `data_type=fingerprint` client-side.
  Pricing quote-only; ToS requires displaying ACRCloud branding.
- **ShazamKit:** on-device SDK only, no web/REST surface. Unofficial RapidAPI
  wrappers: unlicensed, high risk.
- **AcoustID:** designed for full files; FAQ says short noisy snippets are
  out of scope.

---

## 7. Open provider questions (send before spending)

1. **Cyanite** — consumer display rights under the AGB "Users"/service-bureau
   clause; billing split between `spotifyTrackEnqueue` analyses and Spotify-
   target searches at ~1,500/mo and ~30,000/mo; whether the embedding
   includes any melodic/pitch features.
2. **AudD** — does the *standard* endpoint return `score` on a Startup plan?
3. **MetaBrainz** — is `work_language` in the CC0 core data set, and does a
   pre-revenue public app qualify for the $0 "Stealth Start-Up" tier?
