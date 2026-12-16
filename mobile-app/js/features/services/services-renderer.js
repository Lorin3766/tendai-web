// Obrium — Services Renderer
// @owner: services
// @role: ui
// Flat Services rows (Labs / Programs / Focus Areas). Online doctor removed from UI (15d-3).

import { openUltimateAgentCreatorModalAfterPurge } from '../human-os/ultimate-agent-creator-modal.js';
import { t } from '../../i18n/index.js';

/** When false, hide "Labs / Coming soon" (and any other soon rows). Keep the row code. */
const SHOW_COMING_SOON_SERVICES = false;

/** When false, hide the Programs row. Keep the row code and plan-flow handler. */
const SHOW_PROGRAMS_SERVICE = false;

/**
 * Flat list: one 1px border per row. No nested card / chevron.
 * Labs → Coming soon (lab booking / partner flows are not live).
 * Programs → opens the existing Create my plan Talk flow (real).
 * Focus Areas → opens the same Focus Area picker as "+ Add Focus".
 */
function buildFlatRow({ name, soon = false, attrs = {} }) {
  if (soon) {
    const row = document.createElement('div');
    row.className = 'service-flat-row service-flat-row--soon';
    row.setAttribute('aria-disabled', 'true');
    const label = document.createElement('span');
    label.className = 'service-flat-row__name';
    label.textContent = name;
    const soonEl = document.createElement('span');
    soonEl.className = 'service-flat-row__soon';
    soonEl.textContent = t('services.comingSoon');
    row.appendChild(label);
    row.appendChild(soonEl);
    return row;
  }
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'service-flat-row';
  Object.entries(attrs).forEach(([k, v]) => row.setAttribute(k, v));
  const label = document.createElement('span');
  label.className = 'service-flat-row__name';
  label.textContent = name;
  const chevron = document.createElement('span');
  chevron.className = 'service-flat-row__chevron';
  chevron.setAttribute('aria-hidden', 'true');
  chevron.textContent = '›';
  row.appendChild(label);
  row.appendChild(chevron);
  return row;
}

function fillServicesList(listEl) {
  if (!listEl) return;
  listEl.innerHTML = '';
  if (SHOW_COMING_SOON_SERVICES) {
    listEl.appendChild(buildFlatRow({ name: t('services.labs'), soon: true }));
  }
  if (SHOW_PROGRAMS_SERVICE) {
    listEl.appendChild(
      buildFlatRow({
        name: t('services.programs'),
        attrs: { 'data-service': 'mini-program', 'data-program-id': 'create-my-plan' },
      }),
    );
  }
  listEl.appendChild(
    buildFlatRow({
      name: t('services.focusAreas'),
      attrs: { 'data-action': 'open-focus-picker' },
    }),
  );
}

/** Mobile SERVICES screen — flat rows, no Online doctor. */
export function renderAllServicesMobile(container) {
  if (!container) return;
  let list = container.querySelector('#servicesFlatList');
  if (!list) {
    container.innerHTML = '';
    list = document.createElement('div');
    list.className = 'services-flat-list';
    list.id = 'servicesFlatList';
    container.appendChild(list);
  }
  fillServicesList(list);
}

/** Desktop right column — same flat rows. */
export function renderAllServicesDesktop(rightPanel) {
  if (!rightPanel) return;
  // Remove legacy Online doctor card if present.
  rightPanel.querySelector('#onlineDoctorCard')?.remove();

  let list = rightPanel.querySelector('#servicesFlatListDesktop');
  if (!list) {
    // Clear old collapsible cards (labs / programs / agents).
    rightPanel.querySelectorAll('#labsCard, #miniPlansCard, #agentsCard, #onlineDoctorCard').forEach((el) => el.remove());
    list = document.createElement('div');
    list.className = 'services-flat-list services-flat-list--desktop';
    list.id = 'servicesFlatListDesktop';
    rightPanel.appendChild(list);
  }
  fillServicesList(list);
}

/** Open the same Focus Area picker as the Feed "+ Add Focus" pill (Stage 1 catalog). */
export function openServicesFocusPicker() {
  openUltimateAgentCreatorModalAfterPurge(() => {
    if (typeof window.renderAgentReportsSection === 'function') window.renderAgentReportsSection();
    if (typeof window.renderServices === 'function') window.renderServices();
    if (typeof window.updateFeedUI === 'function') window.updateFeedUI();
  });
}

// Kept for callers that still import these names (no-ops after 15d-3 flatten).
export function renderLabs() {}
export function renderOnlineDoctor() {}
export function renderMiniPrograms() {}
export function renderAgentsSection() {}
