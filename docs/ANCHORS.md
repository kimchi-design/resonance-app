# Resonance — Anchor Benchmark

*The listening benchmark that defines what "a good recommendation" means for
this product. Owner: Andrew. Started 2026-09-19; objective revised 2026-09-20.*

This is the ground truth every retrieval or ranking experiment is scored
against. It encodes Andrew's intent, not a model's.

## What "sounds similar" means (revised 2026-09-20)

A recommendation succeeds when there is an **audible, specific musical
connection** to the anchor. Melody and phrasing are one route. A distinctive
combination of rhythm, instrumentation, production texture, bass and phrasing
is another, equally valid route. What does **not** count: shared genre,
decade, artist, mood, or popularity on its own. Differences in atmosphere,
energy or tempo are welcome when the connection survives them.

This replaces the earlier melody-first brief. Consequences: the evaluation
records the *dominant connection* per recommendation instead of scoring
melody alone; provider models built on rhythm/instrumentation/timbre are in
scope rather than disqualified; and no fixed feature weights are imposed
before listening tests.

## What we are matching — the default

A recognition clip covers ~10 s of whatever was playing; a catalogue preview
covers 30 s chosen by the label; a whole song may contain several ideas.
**Default for v1: match the song's most representative passage — usually its
main hook or chorus — not the specific seconds the microphone heard.** It is
what previews and hosted indexes contain, it is what people mean by "songs
like this one," and it avoids a new user-facing mode. Passage-specific
matching stays a documented future option.

## Reference groups (Andrew's positive examples)

These are preference examples, not claims about production credits, shared
melodies, tempos or technical relationships. Descriptions of *why* they
connect are Andrew's listening impressions unless marked verified.

### Group A — acoustic R&B connection
- **Query anchor A-01:** Chris Brown — "With You" (2007, *Exclusive*). Spotify `5Lgcn7u07bHuqbOtXkN62u` (identity confirmed via ReccoBeats track lookup 2026-09-20).
- Positive references: Ne-Yo — "Go On Girl"; Jordin Sparks — "Tattoo".
- What Andrew responds to: acoustic-guitar-driven pop/R&B character, melodic singing, rhythmic production.
- Success test: does the list reproduce that *combination*, or just return other 2000s R&B?

### Group B — electronic R&B / hip-hop production connection
- **Query anchor A-02:** Drake — "Find Your Love" (2010, *Thank Me Later*). Spotify `18PSaTJMLkFNWnW0NWdOAW` (identity confirmed 2026-09-20).
- Positive reference: Kanye West — "Heartless".
- What Andrew responds to: electronic drum-machine textures, rhythmic punch, melodic vocal delivery, emotionally cool production.
- Open question to answer by listening, not assumption: which elements actually carry the connection. Do not assume identical drum sounds, samples or melodic content.

### Group C — driving synth-pop connection
- **Query anchor A-03:** The Weeknd — "Blinding Lights" (2019). Spotify `0VjIjW4GlUZAMYd2vXMi3b` (identity confirmed).
- Positive reference: Dua Lipa — "Physical".
- What Andrew responds to: energetic synth production, strong rhythmic pulse, prominent bass, urgent melodic delivery.
- Do not assume matching BPM, interchangeable vocals or harmonic compatibility without verification.

**Initial test design:** each query anchor is searched alone. The reference
songs are *not* added as extra seeds (that answers a different question). A
reference appearing in results is useful evidence; its absence is not
automatic failure — record catalogue availability separately.

**Status of these groups:** development examples. All three have been used
to choose settings, so none is a holdout. When an approach looks promising,
a small set of *new* anchors will be requested for independent validation.

## Rating scales (rate each separately)

**Musical connection (0–3)** — the core promise
- **3** — an audible, specific shared musical idea (melodic phrase, groove, riff, texture combination)
- **2** — clearly related; the connection is real but partial
- **1** — same vibe, era or production family only
- **0** — no musical relationship; genre or popularity match at best

**Resembles the reference group** — does the connection feel like the kind Andrew likes in that group? `yes / partly / no`

**Personal appeal (0–3)** — would you want this in the list?

**Explanation accuracy** — for the caption shown *after* rating: `true / vague / false`

**Dominant connection** (when connection ≥ 2): `melody/phrasing · groove · instrumentation · production texture · harmony · combination`

A track can score high on appeal and 0 on connection. Record both. Only
connection ≥ 2 counts toward the product's core metric.

## Independent validation

The three groups above are development examples. Before any provider is
selected for production, Andrew supplies 3–5 *new* anchors (different
languages, release periods, popularity levels) that were never used to tune
anything. Those are the holdout.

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
