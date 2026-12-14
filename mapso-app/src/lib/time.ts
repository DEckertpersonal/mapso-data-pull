// Game dates come as "12/3/26" + "6:30 PM", or "2026-12-03T18:30". Parsed by hand
// (never new Date(string)) so they stay in local time. Ported from the website.

export function parseGameDateTime(date: string, time?: string): Date | null {
  if (!date) return null;
  const s = date.trim();
  let y: number, m: number, d: number, hh = 0, mm = 0;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/);
  if (iso) {
    y = +iso[1]; m = +iso[2]; d = +iso[3];
    if (iso[4]) { hh = +iso[4]; mm = +iso[5]; }
  } else {
    const md = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
    if (!md) return null;
    m = +md[1]; d = +md[2];
    const yr = md[3] ? +md[3] : new Date().getFullYear();
    y = yr < 100 ? 2000 + yr : yr;
  }
  if (time) {
    const t = time.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
    if (t) {
      hh = parseInt(t[1], 10);
      mm = t[2] ? parseInt(t[2], 10) : 0;
      const ap = (t[3] || '').toUpperCase();
      if (ap === 'PM' && hh !== 12) hh += 12;
      if (ap === 'AM' && hh === 12) hh = 0;
    }
  }
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, hh, mm);
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const weekday = (d: Date) => DAYS[d.getDay()];
export const monthDay = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()}`;

/** "01/10" */
export const numericMonthDay = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;

export function clock(d: Date): string {
  const h = d.getHours() % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** "Today", "Tomorrow", "Sat Dec 6" */
export function friendlyDay(d: Date, now = new Date()): string {
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
    new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return `${weekday(d)} ${monthDay(d)}`;
}

/** "in 2 days", "in 5 hr", "in 40 min" */
export function countdown(d: Date, now = new Date()): string {
  const mins = Math.round((d.getTime() - now.getTime()) / 60000);
  if (mins <= 0) return 'now';
  if (mins < 60) return `in ${mins} min`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `in ${hrs} hr`;
  const days = Math.round(hrs / 24);
  return `in ${days} day${days === 1 ? '' : 's'}`;
}

export function updatedAgo(d: Date | null, now = new Date()): string {
  if (!d) return '';
  const s = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (s < 60) return 'Updated just now';
  if (s < 3600) return `Updated ${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `Updated ${Math.floor(s / 3600)} hr ago`;
  return `Updated ${monthDay(d)}`;
}
