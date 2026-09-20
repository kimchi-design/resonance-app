/**
 * Recognition diagnostics — records what actually happened on each
 * recognition attempt so capture/retry configuration can be evaluated
 * with evidence instead of assumptions.
 *
 * What gets recorded per attempt:
 *   - the audio constraints we REQUESTED and the settings the browser
 *     actually APPLIED (`MediaStreamTrack.getSettings()`). These differ
 *     per browser and device; the applied values are the only ones that
 *     matter for diagnosis.
 *   - timings: capture length, encode/upload, provider response, total
 *   - outcome kind, attempt number, blob size and MIME type
 *   - user agent (for browser/device correlation)
 *
 * What is NEVER recorded: audio bytes, API keys, the match payload beyond
 * title/artist. Entries live in sessionStorage (cleared when the tab
 * closes) under `resonance.diag`, capped at DIAG_MAX entries.
 *
 * Reading them:
 *   - `?diag=1` in the URL prints each entry to the console as it lands.
 *   - `window.__resonanceDiag()` returns the stored array at any time.
 *   - `window.__resonanceDiagCSV()` returns them as CSV for pasting into
 *     the evaluation sheet (docs/EVAL.md, Test A).
 */

const STORAGE_KEY = 'resonance.diag';
const DIAG_MAX = 100;

export const IS_DIAG = (() => {
  try {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('diag') === '1';
  } catch {
    return false;
  }
})();

function readAll() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeAll(entries) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-DIAG_MAX)));
  } catch {
    /* private mode / quota — diagnostics are best-effort */
  }
}

/** Append one attempt record. `entry` is a plain object; see recordAttempt. */
export function recordAttempt(entry) {
  const full = {
    ts: new Date().toISOString(),
    ua: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    ...entry,
  };
  const all = readAll();
  all.push(full);
  writeAll(all);
  if (IS_DIAG) {
    // eslint-disable-next-line no-console
    console.info('[resonance:diag]', full);
  }
  return full;
}

/** Applied audio settings from a live MediaStream — the ground truth for
 *  "was noise suppression really off?" Safe to call with null. */
export function describeStream(stream) {
  try {
    const track = stream && stream.getAudioTracks && stream.getAudioTracks()[0];
    if (!track) return null;
    const s = track.getSettings ? track.getSettings() : {};
    return {
      echoCancellation: s.echoCancellation,
      noiseSuppression: s.noiseSuppression,
      autoGainControl: s.autoGainControl,
      sampleRate: s.sampleRate,
      channelCount: s.channelCount,
      deviceLabel: track.label || '',
    };
  } catch {
    return null;
  }
}

const COLUMNS = [
  'ts', 'buildId', 'profile', 'attempt', 'outcome', 'matchTitle', 'matchArtist',
  'captureMs', 'requestedDurationMs', 'blobBytes', 'mimeType',
  'uploadAndResponseMs', 'totalMs',
  'applied.echoCancellation', 'applied.noiseSuppression', 'applied.autoGainControl',
  'applied.sampleRate', 'applied.channelCount', 'ua',
];

function pick(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function csvCell(v) {
  if (v === undefined || v === null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCSV(entries = readAll()) {
  const rows = [COLUMNS.join(',')];
  for (const e of entries) rows.push(COLUMNS.map((c) => csvCell(pick(e, c))).join(','));
  return rows.join('\n');
}

export function installGlobals() {
  if (typeof window === 'undefined') return;
  window.__resonanceDiag = () => readAll();
  window.__resonanceDiagCSV = () => toCSV();
  window.__resonanceDiagClear = () => writeAll([]);
}
