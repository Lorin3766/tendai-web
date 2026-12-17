// Focus Area → profile signals. One config for Feed calibration, stage floor, and Talk's next question.
// @owner: profile
// @role: config

import {
  isDeclinedProfileValue,
  isProfileFieldAskable,
  isSectionFieldAnswered,
  isStage1TalkField,
} from './profile-schema.js';
import { getFocusAreaById, getVisibleFocusAreaIds } from '../human-os/focus-areas.js';
import { applyKnownFactsToProfile } from '../facts/facts-read.js';
import { sleepDurationDisplay } from './sleep-duration.js';
import { t, tp } from '../../i18n/index.js';
import { displayFocusAreaName } from '../human-os/focus-areas.js';

/**
 * Least sensitive first. `echo` is how Feed may repeat the answer (9c).
 * `location` is stored on the profile but is not a Talk catalog question.
 * Movement uses body.physicalActivity: lifestyle.activeDays is not in the ask catalog.
 * Skin has no catalog field; location is the only existing signal.
 * Cardiovascular uses smoking and alcohol (self-reported). physicalActivity stays on Movement
 * so one answer updates one card.
 */
export const FOCUS_AREA_SIGNALS = {
  sleep: [
    { section: 'lifestyle', field: 'sleepDuration', echo: 'value' },
    { section: 'lifestyle', field: 'sleepQuality', echo: 'value' },
  ],
  move: [{ section: 'body', field: 'physicalActivity', echo: 'value' }],
  nutrition: [
    { section: 'lifestyle', field: 'dietType', echo: 'value' },
    { section: 'lifestyle', field: 'eatingPattern', echo: 'value' },
  ],
  labs: [{ section: 'health', field: 'lastCheckup', echo: 'value' }],
  stress: [
    { section: 'mind', field: 'stressLevel', echo: 'value' },
    { section: 'mind', field: 'anxietyFrequency', echo: 'generic' },
  ],
  longevity: [
    { section: 'health', field: 'supplements', echo: 'generic' },
    { section: 'goals', field: 'primaryGoals', echo: 'value' },
  ],
  skin: [{ section: 'location', field: 'location', echo: 'generic' }],
  cardio: [
    { section: 'health', field: 'smoking', echo: 'value' },
    { section: 'health', field: 'alcohol', echo: 'value' },
  ],
  mental: [
    { section: 'mind', field: 'mentalEnergy', echo: 'generic' },
    { section: 'mind', field: 'moodChanges', echo: 'generic' },
  ],
};

export function signalsFor(areaId) {
  return FOCUS_AREA_SIGNALS[areaId] || [];
}

export function isSignalAnswered(profile, signal) {
  if (!signal || !profile) return false;
  if (signal.section === 'location') {
    const loc = profile.location;
    // GPS and IP lookup still fill this object for weather. Only a city or ZIP the user typed counts.
    return !!(loc && loc.type === 'manual' && (loc.city || loc.zip));
  }
  return isSectionFieldAnswered(profile, signal.section, signal.field);
}

/** Answered and not declined — counts for "I know N things" / stage / calibration. */
export function isSignalKnown(profile, signal) {
  if (!isSignalAnswered(profile, signal)) return false;
  if (signal.section === 'location') return true;
  return !isDeclinedProfileValue(readSignalValue(profile, signal));
}

export function signalProgress(profile, areaId) {
  const signals = signalsFor(areaId);
  // 14d-3: declined answers are stored (skipped for re-ask) but do not count as knowledge.
  const n = signals.filter((signal) => isSignalKnown(profile, signal)).length;
  return { n, m: signals.length };
}

/** Floor only: at least one mapped signal → stage 1. Callers take the higher of this and stored stage. */
export function stageFloorFromSignals(profile, areaId) {
  if (!areaId || !FOCUS_AREA_SIGNALS[areaId]) return 0;
  return signalProgress(profile, areaId).n >= 1 ? 1 : 0;
}

export function displayMaturityStage(stored, profile, areaId) {
  const floor = stageFloorFromSignals(profile, areaId);
  const n = Math.max(Number(stored) || 0, floor);
  return Math.max(0, Math.min(3, Math.round(n)));
}

/** At least one mapped signal exists in the Talk question catalog. */
export function areaHasAskableSignal(areaId) {
  return signalsFor(areaId).some((signal) => {
    if (!signal || signal.section === 'location') return false;
    return isProfileFieldAskable(signal.section, signal.field);
  });
}

export const SETTINGS_CITY_CALIBRATION = 'Add your city in Settings to personalize this';

export function calibrationLine(profile, areaId) {
  const { n, m } = signalProgress(profile, areaId);
  if (!m || n >= m) return '';
  if (!areaHasAskableSignal(areaId)) return t('feed.card.city');
  // Keep internal progress; user-visible copy avoids "Calibration" / "signals".
  if (n >= 1) return t('feed.card.sharpen');
  return t('feed.card.personalize');
}

/** The calibration button opens Settings when none of the area's signals can be asked in Talk. */
export function calibrationOpensSettings(areaId) {
  return signalsFor(areaId).length > 0 && !areaHasAskableSignal(areaId);
}

/**
 * First unanswered askable signal while any selected Focus Area still has zero signals.
 * @returns {{ section: string, field: string, echo: string, focusArea: string } | null}
 */
/**
 * First unanswered signal for one Focus Area (least sensitive first).
 * Location signals are skipped (Settings city), same as Talk askability.
 * @returns {{ section: string, field: string, echo: string, focusArea: string } | null}
 */
/** Stage 1 askable signals for an area (visible catalog ∩ Talk allowlist). */
function stage1AskSignalsFor(areaId) {
  return signalsFor(areaId).filter(
    (signal) =>
      signal &&
      signal.section !== 'location' &&
      isStage1TalkField(signal.section, signal.field) &&
      isProfileFieldAskable(signal.section, signal.field),
  );
}

export function nextUnansweredSignalForArea(profile, areaId) {
  if (!areaId) return null;
  for (const signal of stage1AskSignalsFor(areaId)) {
    if (!isSignalAnswered(profile, signal)) return { ...signal, focusArea: areaId };
  }
  return null;
}

/**
 * First unanswered Stage 1 signal across visible Focus Areas only.
 * Stored non-Stage-1 areas (e.g. longevity → supplements) are ignored for asks.
 */
export function nextFocusAreaSignal(profile) {
  const data = applyKnownFactsToProfile(profile && typeof profile === 'object' ? profile : {});
  let ids = [];
  try {
    ids = getVisibleFocusAreaIds();
  } catch (_) {
    ids = [];
  }
  if (!ids.length) return null;
  const incomplete = ids.some((id) => {
    const sigs = stage1AskSignalsFor(id);
    return sigs.length > 0 && sigs.every((s) => !isSignalKnown(data, s));
  });
  if (!incomplete) return null;
  for (const id of ids) {
    const sigs = stage1AskSignalsFor(id);
    if (!sigs.length) continue;
    if (sigs.some((s) => isSignalKnown(data, s))) continue;
    for (const signal of sigs) {
      if (!isSignalAnswered(data, signal)) return { ...signal, focusArea: id };
    }
  }
  return null;
}

function readSignalValue(profile, signal) {
  const section = profile?.[signal.section];
  return section && typeof section === 'object' ? section[signal.field] : undefined;
}

function formatValueEcho(signal, value) {
  const path = `${signal.section}.${signal.field}`;
  const shown = Array.isArray(value) ? value.filter(Boolean).join(', ') : String(value ?? '').trim();
  if (path === 'lifestyle.sleepDuration') {
    const phrase = sleepDurationDisplay(value) || shown;
    return t('feed.echo.sleep', { phrase });
  }
  if (path === 'lifestyle.sleepQuality') return t('feed.echo.sleepQuality', { value: shown });
  if (path === 'body.physicalActivity') return t('feed.echo.activity', { value: shown });
  if (path === 'lifestyle.dietType') return t('feed.echo.diet', { value: shown });
  if (path === 'lifestyle.eatingPattern') return t('feed.echo.eating', { value: shown });
  if (path === 'health.lastCheckup') return `You noted your last checkup: ${shown}.`;
  if (path === 'mind.stressLevel') return t('feed.echo.stress', { value: shown });
  if (path === 'goals.primaryGoals') return `You noted your goal: ${shown}.`;
  if (path === 'health.smoking') return `You noted smoking: ${shown}.`;
  if (path === 'health.alcohol') return `You noted alcohol: ${shown}.`;
  return t('feed.echo.generic', { value: shown });
}

const lastTouched = new Map();

/** Remember which mapped field just changed so the card echoes that answer. Not persisted. */
export function noteSignalSaved(section, field) {
  const path = `${section}.${field}`;
  for (const area of focusAreasForField(section, field)) lastTouched.set(area, path);
}

/** Last answered signal, preferring the field just saved. Null when none are answered. */
export function payoffDetail(profile, areaId) {
  const known = signalsFor(areaId).filter((signal) => isSignalKnown(profile, signal));
  if (!known.length) return null;
  const touched = lastTouched.get(areaId);
  const signal = known.find((s) => `${s.section}.${s.field}` === touched) || known[known.length - 1];
  const name = displayFocusAreaName(areaId) || getFocusAreaById(areaId)?.name || areaId;
  const echo = signal.echo === 'generic'
    ? t('feed.echo.card', { name })
    : formatValueEcho(signal, readSignalValue(profile, signal));
  return { echo, field: signal.field, section: signal.section };
}

export function payoffEcho(profile, areaId) {
  return payoffDetail(profile, areaId)?.echo || '';
}

/**
 * Compact Feed headline: the user's own value in short form.
 * Empty areas return '' — cards show the next question instead of "Not answered yet".
 */
export function compactAreaValueHeadline(profile, areaId) {
  // 14d-3: never headline a declined value ("Prefer not to say" is not knowledge).
  const known = signalsFor(areaId).filter((signal) => isSignalKnown(profile, signal));
  if (!known.length) return '';
  const touched = lastTouched.get(areaId);
  const signal =
    known.find((s) => `${s.section}.${s.field}` === touched) || known[known.length - 1];
  const value = readSignalValue(profile, signal);
  if (signal.section === 'lifestyle' && signal.field === 'sleepDuration') {
    return sleepDurationDisplay(value) || '';
  }
  if (Array.isArray(value)) {
    return value.filter(Boolean).join(', ') || '';
  }
  if (value == null || value === '') return '';
  // Scale headlines: label from the card ask ("How stressed… (1–5)?", "…sleep quality (1–5)?").
  const asScale = typeof value === 'number' && Number.isFinite(value)
    ? value
    : (/^[1-5]$/.test(String(value).trim()) ? Number(String(value).trim()) : null);
  if (asScale != null) {
    if (signal.section === 'mind' && signal.field === 'stressLevel') {
      return t('feed.value.stress', { n: asScale });
    }
    if (signal.section === 'lifestyle' && signal.field === 'sleepQuality') {
      return t('feed.value.sleepQuality', { n: asScale });
    }
    return String(asScale);
  }
  const raw = String(value).trim();
  if (!raw || isDeclinedProfileValue(raw)) return '';
  return raw.replace(/-/g, ' ');
}

/** One meta line when the area has answers. No "self-reported". */
export function compactAreaMetaLine(profile, areaId) {
  const n = signalProgress(profile, areaId).n;
  if (n <= 0) return '';
  return n === 1 ? t('feed.meta.one') : tp('feed.meta', n, { n });
}

/**
 * The value-echo sentence for one signal, plus the stored value.
 * Null for generic echoes and for signals the user has not answered.
 */
export function statedValueEcho(profile, signal) {
  if (!signal || signal.echo !== 'value') return null;
  if (!isSignalAnswered(profile, signal)) return null;
  const value = readSignalValue(profile, signal);
  const echo = formatValueEcho(signal, value);
  if (!echo) return null;
  const stored = Array.isArray(value) ? value.filter(Boolean).join(', ') : String(value);
  return { echo, stored };
}

/** Stage, calibration, and payoff. Callers compare this to decide whether Feed actually changed. */
export function visibleCardSnapshot(profile, areaId, storedStage = 0) {
  return [
    displayMaturityStage(storedStage, profile, areaId),
    calibrationLine(profile, areaId),
    payoffEcho(profile, areaId),
  ].join('|');
}

/** Focus areas whose visible card should change when this profile path is saved. */
export function focusAreasForField(section, field) {
  const path = `${section}.${field}`;
  const hits = [];
  for (const [area, signals] of Object.entries(FOCUS_AREA_SIGNALS)) {
    if (signals.some((s) => `${s.section}.${s.field}` === path || (s.section === section && s.field === field))) {
      hits.push(area);
    }
  }
  return hits;
}
