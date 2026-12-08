// Division codes look like "B3", "B4-Gold", "B4B-E", "B5S-E", "G6-Gold".
// Ported from the website (src/club/config.ts).

export const FALLBACK_DIVISIONS = [
  'B3', 'B4-Gold', 'B4B-E', 'B5-Gold', 'B5S-E', 'B6-Gold', 'B6S-E',
  'B7-Gold', 'B8-Gold', 'B8S-E', 'G5S-E', 'G6-Gold', 'G8-Gold',
];

interface ParsedDivision {
  gender: 'B' | 'G';
  grade: number;
  tier: 'Gold' | 'Silver' | 'Bronze' | '';
  region: 'East' | 'West' | 'North' | '';
}

export function parseDivisionCode(code: string): ParsedDivision | null {
  const match = code
    .trim()
    .match(/^([BG])\s*(\d+)\s*(?:-?\s*(gold|silver|bronze|[SBG]))?\s*(?:-?\s*([EWN]))?$/i);
  if (!match) return null;
  const t = (match[3] || '').toLowerCase();
  const tier = t === 'gold' || t === 'g' ? 'Gold' : t === 'silver' || t === 's' ? 'Silver' : t === 'bronze' || t === 'b' ? 'Bronze' : '';
  const r = (match[4] || '').toUpperCase();
  const region = r === 'E' ? 'East' : r === 'W' ? 'West' : r === 'N' ? 'North' : '';
  return { gender: match[1].toUpperCase() as 'B' | 'G', grade: parseInt(match[2], 10), tier, region };
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return n + (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
}

/** "G6-Gold" -> "Girls 6th Gold", "B5S-E" -> "Boys 5th Silver (East)" */
export function divisionName(code: string): string {
  const p = parseDivisionCode(code);
  if (!p) return code;
  return [p.gender === 'B' ? 'Boys' : 'Girls', ordinal(p.grade), p.tier].filter(Boolean).join(' ') +
    (p.region ? ` (${p.region})` : '');
}

/** Short label for chips: "G6 Gold", "B5 Silver" */
export function divisionShort(code: string): string {
  const p = parseDivisionCode(code);
  if (!p) return code;
  return `${p.gender}${p.grade}${p.tier ? ' ' + p.tier : ''}`;
}

/** The Map-SO team in a division: "Map-SO Girls 6th Gold". */
export function teamDisplayName(code: string): string {
  return `Map-SO ${divisionName(code)}`;
}

const TIER: Record<string, number> = { Gold: 0, Silver: 1, Bronze: 2, '': 3 };
const REGION: Record<string, number> = { East: 0, West: 1, North: 2, '': 3 };

function sortKey(code: string): string {
  const p = parseDivisionCode(code);
  if (!p) return 'z' + code.toLowerCase();
  return [p.gender === 'G' ? '0' : '1', String(p.grade).padStart(2, '0'), TIER[p.tier], REGION[p.region]].join('-');
}

export function sortDivisions(codes: string[]): string[] {
  return Array.from(new Set(codes)).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

export function isMapSo(name: string): boolean {
  return /map-?\s?so/i.test(name);
}
