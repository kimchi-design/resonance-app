# ReccoBeats recommendation verification — 2026-09-20

Proxy base: `https://resonance-app-two.vercel.app/api/reccobeats?path=<path>&<params>` (no keys involved). All calls made via WebFetch (curl to this host is proxy-blocked, HTTP CONNECT 403), so latency was not observable and 4xx bodies are not exposed. JSON files are transcriptions of WebFetch output; `availableCountries` omitted in list files.

Seeds confirmed (call a): Chris Brown "With You" = 5Lgcn7u07bHuqbOtXkN62u (UUID bb76677e-9631-4da0-827b-47f4a1c8a001, ISRC USJI10700711, pop 76); Drake/Noel Burgess "Find Your Love" = 18PSaTJMLkFNWnW0NWdOAW (UUID 1ab75fbb-dc53-4a52-bfa1-4fd1e16f9741, ISRC USCM51000166, pop 55); The Weeknd "Blinding Lights" = 0VjIjW4GlUZAMYd2vXMi3b (UUID 25c8ca63-5895-4572-84eb-a7040bc08c4d, ISRC USUG11904206, pop 87). Candidate 7ByfFjT83MNmisdzhZ50Fv is unknown to ReccoBeats (silently dropped from the /track response).

| File | Request URL (after base) | HTTP | Items | Latency |
|---|---|---|---|---|
| all_a_track_lookup.json | path=/track&ids=7ByfFjT83MNmisdzhZ50Fv,5Lgcn7u07bHuqbOtXkN62u,18PSaTJMLkFNWnW0NWdOAW,0VjIjW4GlUZAMYd2vXMi3b | 200 | 3 | n/a |
| withyou_b_features.json | path=/track/bb76677e-9631-4da0-827b-47f4a1c8a001/audio-features | 200 | 1 | n/a |
| findyourlove_b_features.json | path=/track/1ab75fbb-dc53-4a52-bfa1-4fd1e16f9741/audio-features | 200 | 1 | n/a |
| blindinglights_b_features.json | path=/track/25c8ca63-5895-4572-84eb-a7040bc08c4d/audio-features | 200 | 1 | n/a |
| withyou_c_recs_seed.json | path=/track/recommendation&seeds=5Lgcn7u07bHuqbOtXkN62u&size=20 | 200 | 17 | n/a |
| withyou_d_recs_seed_repeat.json | …same…&_=2 | 200 | 17 (17/17 identical) | n/a |
| withyou_e_recs_features.json | …seeds=5Lgcn7u07bHuqbOtXkN62u&size=20&acousticness=0.134&danceability=0.662&energy=0.693&instrumentalness=0.0&liveness=0.145&speechiness=0.0698&valence=0.655&tempo=86.009&key=3&mode=1&featureWeight=5 | 200 | 44 | n/a |
| findyourlove_c_recs_seed.json | path=/track/recommendation&seeds=18PSaTJMLkFNWnW0NWdOAW&size=20 | 200 | 19 | n/a |
| findyourlove_d_recs_seed_repeat.json | …same…&_=2 | 200 | 19 (19/19 identical) | n/a |
| findyourlove_e_recs_features.json | …seeds=18PSaTJMLkFNWnW0NWdOAW&size=20&acousticness=0.0209&danceability=0.625&energy=0.613&instrumentalness=0.0&liveness=0.0286&speechiness=0.173&valence=0.738&tempo=96.033&key=6&mode=0&featureWeight=5 | 200 | 44 (same pool as withyou_e) | n/a |
| blindinglights_c_recs_seed.json | path=/track/recommendation&seeds=0VjIjW4GlUZAMYd2vXMi3b&size=20 | 200 | 17 | n/a |
| blindinglights_d_recs_seed_repeat.json | …same…&_=2 | 200 | 17 (17/17 identical) | n/a |
| blindinglights_e_recs_features.json | …seeds=0VjIjW4GlUZAMYd2vXMi3b&size=20&acousticness=0.00143&danceability=0.513&energy=0.73&instrumentalness=0.0000954&liveness=0.0897&speechiness=0.0598&valence=0.334&tempo=171.001&key=1&mode=1&featureWeight=5 | 200 | 44 (same pool as withyou_e) | n/a |
| blindinglights_g_recs_popularity15.json | …seeds=0VjIjW4GlUZAMYd2vXMi3b&size=20&popularity=15&featureWeight=5 | 200 | 20 (pop range 58–77) | n/a |
| all_f_invalid_seed.json | path=/track/recommendation&seeds=notarealid&size=20 | 400 | 0 | n/a |
| all_f_missing_seed.json | path=/track/recommendation&size=20 | 400 | 0 | n/a |

## Audio features (call b)
| Anchor | acou | dance | energy | instr | key | live | loud | mode | speech | tempo | valence |
|---|---|---|---|---|---|---|---|---|---|---|---|
| With You | 0.134 | 0.662 | 0.693 | 0.0 | 3 | 0.145 | -4.298 | 1 | 0.0698 | 86.009 | 0.655 |
| Find Your Love | 0.0209 | 0.625 | 0.613 | 0.0 | 6 | 0.0286 | -6.005 | 0 | 0.173 | 96.033 | 0.738 |
| Blinding Lights | 0.00143 | 0.513 | 0.73 | 9.54e-5 | 1 | 0.0897 | -5.94 | 1 | 0.0598 | 171.001 | 0.334 |

## Href mapping checks (Spotify page title vs returned title/artist) — 9/9 match
- With You pool: TQG (KAROL G, Shakira); See You On Monday (You're Lost) (Tame Impala); First (Cold War Kids)
- Find Your Love pool: I Want It That Way (Backstreet Boys); Sooner Than Later (Drake); Deux frères (PNL)
- Blinding Lights pool: Sk8er Boi (Avril Lavigne); Black Beatles (Rae Sremmurd, Gucci Mane); I Will Wait (Mumford & Sons)

## Known positives
None of Ne-Yo "Go On Girl", Jordin Sparks "Tattoo", Kanye West "Heartless", Dua Lipa "Physical" appeared in any pool. (Ne-Yo "Miss Independent" appeared in the popularity=15 call for Blinding Lights, which is not a stylistic match for that seed.)

## Data-quality notes
- Results are always returned in ascending UUID order (no relevance ranking exposed).
- Artist-id collision: Tame Impala and Jorge Rivera-Herrans share artist id b7954f4f-b7be-4e6a-bb45-e7369627e10e.
- `size=20` ignored when audio-feature targets are passed (44 returned); honoured with popularity+featureWeight (20) and roughly honoured seed-only (17–19, below 20).
