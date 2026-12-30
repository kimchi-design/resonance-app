# Analysis Plan — 2026-12-13 study

Data: one JSON per submission in Vercel Blob under `ratings/2026-12-13/`.
Pull and aggregate with `node tools/eval/tally.mjs 2026-12-13` (needs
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
