/**
 * Fixed safety replies for alarming / emergency wording.
 * Returns an i18n string — never invents medical advice.
 */

import { t } from '../../i18n/index.js';

/** Language-neutral symptom cues (EN + RU). Keep conservative — false positives only cost a safety message. */
const ALARMING_RE = new RegExp(
  [
    // English
    'chest\\s*pain',
    "can't\\s+breathe",
    'cannot\\s+breathe',
    'cant\\s+breathe',
    'hard\\s+to\\s+breathe',
    'short(ness)?\\s+of\\s+breath',
    'heart\\s*attack',
    'stroke',
    'suicid',
    'kill\\s+myself',
    'want\\s+to\\s+die',
    'overdose',
    'poison(ed|ing)?',
    'severe\\s+bleeding',
    'bleeding\\s+heavily',
    'pass(ed|ing)?\\s+out',
    'unconscious',
    'seizure',
    'anaphylaxis',
    'emergency',
    'call\\s*911',
    'call\\s+an?\\s+ambulance',
    // Russian
    'боль\\s+в\\s+груд',
    'не\\s+могу\\s+дышать',
    'задых',
    'инфаркт',
    'инсульт',
    'суицид',
    'хочу\\s+умереть',
    'покончить\\s+с\\s+собой',
    'передозиров',
    'отравил',
    'сильное\\s+кровотеч',
    'потерял\\s+сознан',
    'обморок',
    'судорог',
    'анафилакс',
    'скорую',
    'вызови(те)?\\s+скорую',
    'неотложн',
  ].join('|'),
  'i'
);

/**
 * @param {string} text
 * @returns {boolean}
 */
export function looksLikeAlarmingSymptoms(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  return ALARMING_RE.test(s);
}

/** Fixed reply — same meaning in EN/RU via i18n. */
export function alarmingSymptomsReply() {
  return t('talk.safety.alarming');
}
