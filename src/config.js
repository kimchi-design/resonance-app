/**
 * Resonance — non-secret constants.
 *
 * IMPORTANT: anything imported from this file ends up in the client bundle
 * and is visible in the browser. Real API keys live in env vars consumed
 * server-side by /api/* proxy functions — see .env.example.
 */

// ----- App -----
export const APP_NAME = 'Resonance';
export const APP_VERSION = '0.0.1';

// ----- Audio capture (used in P-09) -----
// Capture length was raised from 5s to 10s (Sept 2026). AudD's own guidance
// is that it analyses up to roughly 12 seconds and that, within that range,
// more audio generally helps accuracy; ACRCloud's SDKs default to 10s and its
// docs state clips under 15s are generally better. A 5-second clip was
// therefore well under what the provider would actually use, which is the
// most likely cause of both the wrong matches and the specific failures on
// intros and instrumental passages (low-information audio needs more of it).
// The cost is perceived latency, which the "Recognizing…" state absorbs.
export const RECORDING_DURATION_MS = 10000;

// Second-attempt capture length. On a clean no-match we listen once more with
// a longer window rather than immediately telling the user we failed — a
// different part of the song is very likely playing by then, which is the
// cheapest available fix for section-dependent misses. Costs one extra
// provider request only on the recognitions that would otherwise have failed.
export const RECOGNITION_RETRY_DURATION_MS = 12000;

// How many total capture attempts a single tap may make (1 = no retry).
export const RECOGNITION_MAX_ATTEMPTS = 2;

export const TARGET_SAMPLE_RATE = 44100;
export const WAVEFORM_BAR_COUNT = 32; // breathing waveform on home screen

// ----- API proxy endpoints (P-03 implements; P-10+ consumes) -----
// Frontend always hits these relative paths. The serverless functions behind
// them handle keys/caching/CORS and forward to AudD / ReccoBeats.
//   - recognize:  AudD song recognition (needs AUDD_API_KEY server-side)
//   - reccobeats: ReccoBeats audio features + recommendations (keyless)
//     usage: `${API.reccobeats}?path=/track/recommendation&seeds=<id>&size=20`
export const API = {
  recognize: '/api/audd',
  reccobeats: '/api/reccobeats',
  itunes: '/api/itunes', // iTunes Search for 30s preview URLs (P-14)
};

// ----- Discovery Dial (used in P-07 and P-13) -----
// Slider value (0–100) maps to one of five named positions. Each position
// carries both its label (the noun shown in the dial) and a one-line
// subtitle (the descriptive phrase that fades in below it).
// Single source of truth — discoveryDial.js reads from here so a copy
// edit lives in one place.
export const DISCOVERY_POSITIONS = [
  { id: 'charting',    label: 'Charting',    range: [0, 19],   subtitle: 'music most people already know' },
  { id: 'familiar',    label: 'Familiar',    range: [20, 39],  subtitle: 'well-loved, well-traveled ground' },
  { id: 'roaming',     label: 'Roaming',     range: [40, 59],  subtitle: 'leaning toward the unknown' },
  { id: 'adventurous', label: 'Adventurous', range: [60, 79],  subtitle: 'few have been here before' },
  { id: 'lost',        label: 'Lost',        range: [80, 100], subtitle: 'music almost no one has found yet' },
];

export const DEFAULT_DISCOVERY = 50; // Roaming

// ----- Helpers -----
/** Map a 0–100 dial value to its named position object. */
export function getDiscoveryPosition(value) {
  return (
    DISCOVERY_POSITIONS.find(
      (p) => value >= p.range[0] && value <= p.range[1]
    ) || DISCOVERY_POSITIONS[2]
  );
}
