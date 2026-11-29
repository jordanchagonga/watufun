import type { Theme } from '../../shared/types.ts';

/** Big-screen worlds, in the order the host sees them (DESIGN.md section 14). */
export const THEME_LABELS: Record<Theme, string> = {
  studio: 'Studio',
  space: 'Space',
  earth: 'Earth',
  stadium: 'Stadium',
  history: 'Renaissance hall',
  stage: 'Concert stage',
};

const RULES: [RegExp, Theme][] = [
  [/scien|tech|physic|chemi|biolog|space|astro|planet|math|computer|invent/i, 'space'],
  [/geo|countr|capital|map|world|travel|flag|continent|ocean|africa/i, 'earth'],
  [/sport|football|soccer|athlet|olymp|basket|cricket|rugby|tennis|race|game/i, 'stadium'],
  [/music|song|sing|band|concert|album|artist|rapper|dj\b|hip.?hop|bongo|afrobeat|pop\b|rock\b|jazz|gospel|taarab/i, 'stage'],
  [/histor|ancient|war|king|queen|empire|art|paint|culture|religio|myth/i, 'history'],
];

/** A sensible background for a category name; the host can always pick another. */
export function suggestTheme(category: string | undefined): Theme {
  if (!category || category === 'any') return 'studio';
  return RULES.find(([re]) => re.test(category))?.[1] ?? 'studio';
}
