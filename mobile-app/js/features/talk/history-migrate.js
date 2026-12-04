// On-device Talk history migration. Pure functions, no storage, no network.
// @owner: talk
// @role: logic

/** "Want to answer the Sleep duration question now?" -> lowercase label (older builds stored it capitalized). */
const DECLINED_FOLLOW_UP = /^(Want to answer the )(.+?)( question now\?)$/;
/** "Last time you said X for Sleep duration. Anything changed?" -> lowercase label. */
const ANSWERED_FOLLOW_UP = /^(Last time you said .+ for )([^.]+?)(\. Anything changed\?)$/;

/** Lowercase the field label inside a stored follow-up sentence. Other text is returned unchanged. */
export function normalizeFollowUpText(text) {
  const raw = String(text == null ? '' : text);
  const trimmed = raw.trim();
  for (const pattern of [DECLINED_FOLLOW_UP, ANSWERED_FOLLOW_UP]) {
    const match = trimmed.match(pattern);
    if (match) {
      const next = `${match[1]}${match[2].toLowerCase()}${match[3]}`;
      return next === trimmed ? raw : next;
    }
  }
  return raw;
}

/** Answer reactions from older builds carried the next question's path, so its controls showed under "Saved:". */
const ANSWER_REACTION = /^(Saved: |Okay, skipped\.)/;

/** True for the bot reply to a profile answer or decline ("Saved: …" / "Okay, skipped."). */
export function isAnswerReactionText(text) {
  return ANSWER_REACTION.test(String(text == null ? '' : text).trim());
}

function pendingKey(msg) {
  if (msg.profilePromptPath) return `prompt|${msg.profilePromptPath}`;
  if (msg.followUpRef) return `followup|${msg.followUpRef}`;
  return '';
}

/**
 * Migrate stored Talk history without deleting other history:
 *  - the same pending question (same prompt path, or same follow-up ref, with no user message in
 *    between) is kept once, the oldest copy;
 *  - capitalized follow-up labels from older builds are lowercased;
 *  - an answer reaction ("Saved: …" / "Okay, skipped.") loses the question path older builds pinned on
 *    it; its text is kept.
 * Idempotent.
 *
 * @param {Array<object>} history
 * @returns {{ history: Array<object>, changed: boolean }}
 */
export function migrateTalkHistory(history) {
  const list = Array.isArray(history) ? history : [];
  const out = [];
  let changed = false;
  let pending = new Set();
  for (let msg of list) {
    if (!msg || typeof msg !== 'object') {
      out.push(msg);
      continue;
    }
    if (msg.type !== 'user' && msg.profilePromptPath && isAnswerReactionText(msg.text)) {
      const { profilePromptPath: _drop, ...rest } = msg;
      msg = rest;
      changed = true;
    }
    const isUser = msg.type === 'user';
    if (isUser) {
      pending = new Set();
      out.push(msg);
      continue;
    }
    const key = pendingKey(msg);
    if (key) {
      if (pending.has(key)) {
        changed = true;
        continue;
      }
      pending.add(key);
    }
    const text = typeof msg.text === 'string' ? normalizeFollowUpText(msg.text) : msg.text;
    if (text !== msg.text) {
      changed = true;
      out.push({ ...msg, text });
    } else {
      out.push(msg);
    }
  }
  return { history: out, changed };
}
