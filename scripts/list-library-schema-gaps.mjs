/**
 * Dev list: per area, library rows that are expired, unreviewed, unverified, or missing evidenceTier.
 * Does not edit content-library.json.
 *
 * Usage: node scripts/list-library-schema-gaps.mjs
 */
import {
  getLibraryEntries,
  libraryEntryGateFlags,
  libraryTodayKey,
} from '../mobile-app/js/features/feed/content-library.js';

const today = libraryTodayKey(process.env.OBRIUM_TODAY || new Date());
const AREAS = ['sleep', 'move', 'nutrition', 'labs', 'stress', 'longevity', 'skin', 'cardio', 'mental'];

const byArea = Object.fromEntries(AREAS.map((area) => [area, []]));
for (const entry of getLibraryEntries()) {
  const area = String(entry?.focusArea || '');
  if (!byArea[area]) byArea[area] = [];
  const flags = libraryEntryGateFlags(entry, today);
  if (flags.expired || flags.unreviewed || flags.unverified || flags.missingTier || flags.tierWordingBlocked) {
    byArea[area].push({
      id: entry.id,
      kind: entry.kind === 'action' ? 'action' : 'fact',
      expired: flags.expired,
      unreviewed: flags.unreviewed,
      unverified: flags.unverified,
      missingTier: flags.missingTier,
      tierWordingBlocked: flags.tierWordingBlocked,
    });
  }
}

console.log(`library schema gaps as of ${today}`);
for (const area of AREAS) {
  const rows = byArea[area] || [];
  console.log(`\n[${area}] ${rows.length}`);
  for (const row of rows) {
    const bits = [];
    if (row.expired) bits.push('expired');
    if (row.unreviewed) bits.push('unreviewed');
    if (row.unverified) bits.push('unverified');
    if (row.missingTier) bits.push('missingTier');
    if (row.tierWordingBlocked) bits.push('tierWordingBlocked');
    console.log(`  ${row.kind} ${row.id}: ${bits.join(', ')}`);
  }
}
