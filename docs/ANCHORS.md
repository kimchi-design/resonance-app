# Resonance — Anchor Benchmark

*The listening benchmark that defines what "a good recommendation" means for
this product. Owner: Andrew. Started 2026-09-19.*

This is the ground truth every retrieval or ranking experiment is scored
against. It encodes Andrew's intent, not a model's. Fill it in a few anchors
at a time; do not try to complete it in one sitting.

## What we are matching — the default

A recognition clip covers ~10 s of whatever was playing; a catalogue preview
covers 30 s chosen by the label; a whole song may contain several melodic
ideas. These can describe unrelated passages of the same track.

**Default for v1: match the song's most representative passage — usually its
main hook or chorus — not the specific seconds the microphone heard.**
Rationale: it is what previews and hosted similarity indexes actually contain,
it is what people mean when they say "songs like this one," and it avoids
adding a user-facing mode. Passage-specific matching stays a documented
future option, not a v1 control.

## Rating scales (rate each separately)

**Melodic connection** — the core promise
- **3** — a recognisable shared melodic idea: contour, phrasing, hook shape, riff
- **2** — musically related; harmony or phrasing rhymes, the melody doesn't
- **1** — same vibe or production only
- **0** — no musical relationship; genre or popularity match at best

**Overall appeal** — would you actually want this in the list? `yes / maybe / no`

**Explanation accuracy** — for whatever caption the app showed: `true / vague / false`

A track can be a `yes` on appeal and a `0` on melody. Record both. Only
melody ≥ 2 counts toward the product's core metric.

## Reserved set

Mark ~3 anchors `RESERVED`. They are never used for tuning, only for the final
before/after comparison. Pick them before seeing any model output.

---

## Anchors

Copy this block per anchor. Aim for 10–15 total, spanning: English pop, rap,
rock, a non-English language you listen to, an instrumental, a sparse
acoustic track, and something old.

```
### A-01 — <Title> — <Artist>
Version:        <album / single / live / remaster; Spotify link if handy>
Passage:        <mm:ss–mm:ss of the part that IS the song to you>
Target type:    vocal melody | instrumental riff | hook | broader phrase
Reserved:       no

Good matches (different songs you already know feel connected):
  - <Title — Artist> · why: <what they share, in your words>
  - <Title — Artist> · why:

Weak matches (things a naive system would return, and why they fail):
  - <Title — Artist> · why it fails: <e.g. same producer, unrelated melody>

Hard cases worth listing if you know one:
  - similar production, unrelated melody:
  - similar melody, different instrumentation or mood:
  - same artist, unrelated song:
  - different language, strong musical connection:
  - cover / alternate version (label as COVER, not a discovery):
```

---

## Known anchors from live testing

### A-00 — Superhero (Heroes & Villains) — Metro Boomin, Future, Chris Brown
Version:        HEROES & VILLAINS (2022)
Passage:        tbd
Target type:    tbd
Reserved:       no
Observed current output (2026-08): Cry Baby — Melanie Martinez; Why Don't
You Get A Job — The Offspring; A Sky Full of Stars — Coldplay; DRIP —
BABYMONSTER; Bandida — Luis R Conriquez. Descriptors shown: Drifting ·
Wistful · Electronic; DEPTH 6.
Andrew's rating of that output: tbd
