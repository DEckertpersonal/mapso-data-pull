// Map-SO colors, taken from the website (brand navy #0F172A, brand red #BA0B28).

export const Colors = {
  light: {
    text: '#0F172A',
    textSecondary: '#64748B',
    background: '#F2F2F7',
    card: '#FFFFFF',
    border: '#E2E8F0',
    accent: '#BA0B28',
    accentSoft: '#FDECEF',
    onAccent: '#FFFFFF',
    win: '#15803D',
    winSoft: '#DCFCE7',
    pending: '#B45309',
    pendingSoft: '#FEF3C7',
    highlight: '#FDECEF',
  },
  dark: {
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    background: '#000000',
    card: '#1C1C1E',
    border: '#2C2C2E',
    accent: '#E0314B',
    accentSoft: '#3A1018',
    onAccent: '#FFFFFF',
    win: '#4ADE80',
    winSoft: '#0F2E1A',
    pending: '#F59E0B',
    pendingSoft: '#3B2A0A',
    highlight: '#3A1018',
  },
} as const;

export type Theme = { [K in keyof typeof Colors.light]: string };

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const Radius = 14;
/** Content column: full width on iPhone, centered and capped on iPad so cards and lists stay readable. */
export const READABLE_WIDTH = 720;
export const Readable = { width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' } as const;

/** Team badge colors (no town logos until rights are confirmed). */
export const BadgePalette = ['#1D4ED8', '#047857', '#7C3AED', '#B45309', '#0E7490', '#BE185D', '#4D7C0F', '#475569'];
