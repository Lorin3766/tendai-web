// Today block: greeting by local time + one local step for the active slot. No Gemini.
// Task 13b / 14b: compact single-row presentation (~44–52 px). Behavior unchanged from Tasks 10/13.
// @owner: feed
// @role: ui

import { t } from '../../i18n/index.js';
import { dayState, profileState } from '../../state.js';
import { getVisibleFocusAreaIds } from '../human-os/focus-areas.js';
import { obriumNow, localDateKey } from '../../core/obrium-clock.js';
import { isContentPreviewEnabled } from './content-library.js';
import {
  acknowledgment,
  contactSlotsPerDay,
  loadTodaySteps,
  resolveTodayDisplay,
  saveTodayStep,
} from './today-steps.js';

function daySnapshot() {
  const today = dayState.loadDayStateForToday();
  return {
    sleepHours: today?.sleep?.hours ?? null,
    energy: today?.energy ?? null,
    stressLevel: today?.stressLevel ?? null,
    water: today?.water ?? null,
  };
}

function displayOptions() {
  return {
    now: obriumNow(),
    slotsPerDay: contactSlotsPerDay(),
    areas: getVisibleFocusAreaIds(),
    history: loadTodaySteps(),
    day: daySnapshot(),
    profile: profileState.get?.() || {},
    preview: isContentPreviewEnabled(),
  };
}

function clearNode(node) {
  if (!node) return;
  node.replaceChildren();
}

let offeredCheckin = null;

function button(label, className, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

/** 14b: greeting by local hour. Never "Guest"; name only if the user entered one. */
export function feedGreetingFor(now = obriumNow(), profile = profileState.get?.() || {}) {
  const d = now instanceof Date ? now : new Date(now);
  const h = d.getHours();
  let hello = t('feed.greeting.evening');
  if (h < 12) hello = t('feed.greeting.morning');
  else if (h < 17) hello = t('feed.greeting.afternoon');
  const raw =
    profile?.body?.preferredName ||
    profile?.lifestyle?.preferredName ||
    profile?.preferredName ||
    profile?.displayName ||
    '';
  const name = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40);
  if (!name || /^guest$/i.test(name)) return hello;
  return t('feed.greeting.named', { hello: hello.replace(/\.$/, ''), name });
}

function lineLabel(view) {
  const step = view.step;
  if (view.mode === 'recorded') {
    if (view.record?.status === 'skipped') return t('feed.today.notToday');
    return t('feed.today.doneToday');
  }
  if (step?.kind === 'checkin') {
    if (step.id === 'checkin-sleep') return t('feed.today.logSleep');
    return t('feed.today.logDay');
  }
  const short = String(step?.text || t('feed.today.step')).replace(/\s+/g, ' ').trim();
  const clipped = short.length > 40 ? `${short.slice(0, 38)}…` : short;
  return clipped;
}

function renderRecorded(record, step, actions, ack, textEl, slotEl, rowEl, root) {
  clearNode(actions);
  if (slotEl) slotEl.textContent = '';
  if (rowEl) rowEl.hidden = false;
  const pendingRating = record.status === 'done' && step.kind === 'action' && record.rating == null;
  if (textEl) {
    if (record.status === 'skipped') textEl.textContent = t('feed.today.notToday');
    else textEl.textContent = pendingRating ? t('feed.today.doneTodayPlain') : t('feed.today.doneToday');
  }
  // 15c-2: status lives in the row; keep ack text for screen readers / tests that read it.
  ack.hidden = false;
  ack.textContent = acknowledgment({ ...record, kind: step.kind });
  if (root) {
    root.classList.toggle('today-block--settled', !pendingRating);
  }
  if (pendingRating) {
    if (root) root.classList.remove('today-block--settled');
    for (let n = 1; n <= 5; n += 1) {
      const value = n;
      actions.appendChild(
        button(String(value), 'btn today-block__chip', () => {
          saveTodayStep({ ...record, rating: value });
          renderTodayBlock();
        }),
      );
    }
    actions.appendChild(
      button(t('feed.today.skip'), 'btn today-block__chip today-block__chip--quiet', () => {
        clearNode(actions);
        if (textEl) textEl.textContent = t('feed.today.doneToday');
        if (root) root.classList.add('today-block--settled');
        ack.hidden = false;
        ack.textContent = acknowledgment(record);
      }),
    );
  }
}

function setTodayBecause(step, becauseEl) {
  if (!becauseEl) return;
  const because = String(step?.because || '').trim();
  if (step?.kind === 'action' && because) {
    becauseEl.hidden = false;
    becauseEl.textContent = because;
  } else {
    becauseEl.hidden = true;
    becauseEl.textContent = '';
  }
}

function setTodaySource(step, sourceEl, expandEl) {
  const short = String(step?.sourceShort || '').trim();
  const isLibraryAction = step?.kind === 'action' && short;
  if (sourceEl) {
    if (isLibraryAction) {
      sourceEl.hidden = false;
      sourceEl.textContent = t('feed.today.source', { source: short });
    } else {
      sourceEl.hidden = true;
      sourceEl.textContent = '';
    }
  }
  if (expandEl) {
    expandEl.hidden = !isLibraryAction;
  }
}

export function renderTodayBlock() {
  const root = document.getElementById('todayBlock');
  const greetEl = document.getElementById('todayGreeting');
  const rowEl = document.getElementById('todayBlockRow');
  const slotEl = document.getElementById('todayBlockSlot');
  const textEl = document.getElementById('todayBlockText');
  const becauseEl = document.getElementById('todayBlockBecause');
  const sourceEl = document.getElementById('todayBlockSource');
  const expandEl = document.getElementById('todayBlockExpand');
  const actions = document.getElementById('todayBlockActions');
  const ack = document.getElementById('todayBlockAck');
  if (!root || !textEl || !actions || !ack) return;

  const now = obriumNow();
  const profile = profileState.get?.() || {};
  if (greetEl) greetEl.textContent = feedGreetingFor(now, profile);

  const view = resolveTodayDisplay(displayOptions());
  root.hidden = false;
  root.classList.add('today-block--compact');
  root.classList.remove('today-block--settled');
  clearNode(actions);
  ack.hidden = true;
  ack.textContent = '';
  if (greetEl) greetEl.hidden = false;

  // 14b: if nothing is eligible, show only the greeting
  if (view.mode === 'hidden' || !view.step?.text) {
    offeredCheckin = null;
    if (rowEl) rowEl.hidden = true;
    textEl.textContent = '';
    setTodayBecause(null, becauseEl);
    setTodaySource(null, sourceEl, expandEl);
    return;
  }
  if (rowEl) rowEl.hidden = false;

  if (view.mode === 'recorded') {
    offeredCheckin = null;
    // Settled row is status-only — no source / disclaimer under the line.
    setTodayBecause(null, becauseEl);
    setTodaySource(null, sourceEl, expandEl);
    renderRecorded(view.record, view.step, actions, ack, textEl, slotEl, rowEl, root);
    return;
  }

  const step = view.step;
  const dateKey = view.dateKey || localDateKey(now);
  const slot = view.slot || (step.slot === 'evening' ? 'evening' : 'morning');
  if (slotEl) slotEl.textContent = '';
  textEl.textContent = lineLabel(view);
  setTodayBecause(step, becauseEl);
  setTodaySource(step, sourceEl, expandEl);

  if (step.kind === 'checkin') {
    offeredCheckin = { date: dateKey, slot, actionId: step.id, area: step.area };
    setTodayBecause(null, becauseEl);
    setTodaySource(null, sourceEl, expandEl);
    actions.appendChild(
      button(t('feed.today.log'), 'btn btn-initialize today-block__btn today-block__btn--primary', () => {
        if (typeof window.openDayCheckin === 'function') window.openDayCheckin(step.focus);
      }),
    );
    return;
  }
  offeredCheckin = null;
  actions.appendChild(
    button(t('feed.today.done'), 'btn btn-initialize today-block__btn today-block__btn--primary', () => {
      saveTodayStep({ date: dateKey, slot, actionId: step.id, area: step.area, status: 'done' });
      renderTodayBlock();
    }),
  );
  actions.appendChild(
    button(t('feed.today.notToday'), 'btn today-block__btn today-block__btn--quiet', () => {
      saveTodayStep({ date: dateKey, slot, actionId: step.id, area: step.area, status: 'skipped' });
      renderTodayBlock();
    }),
  );
}

function completeCheckinStep() {
  const pending = offeredCheckin;
  if (!pending) return;
  const day = daySnapshot();
  const loggedEnergy = day.energy != null && day.energy !== '';
  const loggedStress = day.stressLevel != null && day.stressLevel !== '';
  const done =
    pending.actionId === 'checkin-sleep'
      ? day.sleepHours != null && day.sleepHours !== ''
      : loggedEnergy || loggedStress;
  if (!done) return;
  offeredCheckin = null;
  saveTodayStep({ ...pending, status: 'done' });
  renderTodayBlock();
}

function init() {
  renderTodayBlock();
  window.addEventListener('obrium:checkin-saved', () => completeCheckinStep());
  window.renderTodayBlock = renderTodayBlock;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
