import { Platform, type TextStyle } from 'react-native';

/* Kash Wallet on the WorldStreet design system (worldstreet-design-system.vercel.app).
   Stone black, white and one gold family. Manrope for everything: headings get weight from size, never bold.
   Money moves in emerald and red, always with a sign. Figures are tabular so columns line up; addresses use the
   system monospace. The keys below are the app's own names, so every screen follows these values. */
export const ws = {
  gold: '#EAB308',
  goldHi: '#FACC15',
  goldLo: '#CA8A04',
  goldDeep: '#A16207',
  goldPale: '#FDE68A',
  stone: '#0C0A09',
  stoneCard: '#1C1917',
  ink: '#1C1917',
} as const;

export const colors = {
  bg: ws.stone,
  /** cards: the system's surface tint with its soft gold wash, flattened to an opaque colour */
  surface: '#1A1713',
  surface2: '#221F1B',
  surface3: '#2D2A26',
  /** floating things: sheets, menus, the tab bar */
  elevated: ws.stoneCard,
  /** hairline */
  line: '#272421',
  lineSoft: 'rgba(255,255,255,0.08)',
  fieldBorder: 'rgba(255,255,255,0.12)',
  ink: '#FFFFFF',
  ink2: '#F0F0F0',
  mute: '#A8A29E',
  faint: '#78716C',
  gold: ws.gold,
  goldHi: ws.goldHi,
  goldDeep: ws.goldLo,
  goldPale: ws.goldPale,
  goldSoft: 'rgba(234,179,8,0.16)',
  goldLine: 'rgba(234,179,8,0.35)',
  onGold: ws.ink,
  up: '#10B981',
  upSoft: 'rgba(16,185,129,0.14)',
  down: '#EF4444',
  downSoft: 'rgba(239,68,68,0.12)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245,158,11,0.12)',
  overlay: 'rgba(0,0,0,0.72)',
} as const;

export const font = {
  light: 'Manrope_300Light',
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  /** the system never goes bold: emphasis comes from size, so these resolve to Medium */
  semibold: 'Manrope_500Medium',
  bold: 'Manrope_500Medium',
  /** figures: Manrope with tabular numbers (pair with `tabular`) */
  mono: 'Manrope_500Medium',
  monoBold: 'Manrope_400Regular',
  /** addresses and other strings read character by character */
  code: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' }) as string,
} as const;
export const mono = font.mono;
export const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

const t = (fontSize: number, fontFamily: string, extra: TextStyle = {}): TextStyle => ({ fontSize, fontFamily, color: colors.ink, ...extra });
export const type = {
  hero: t(40, font.regular, { letterSpacing: -1.6, lineHeight: 46 }),
  title: t(30, font.medium, { letterSpacing: -0.5, lineHeight: 38 }),
  title2: t(22, font.medium, { letterSpacing: -0.4, lineHeight: 29 }),
  headline: t(17, font.medium, { letterSpacing: -0.2 }),
  body: t(16, font.regular, { lineHeight: 25, letterSpacing: -0.2 }),
  callout: t(16, font.regular, { lineHeight: 24, letterSpacing: -0.2 }),
  sub: t(15, font.regular, { lineHeight: 22, color: colors.mute }),
  footnote: t(13, font.regular, { lineHeight: 19, color: colors.mute }),
  caption: t(12, font.medium, { color: colors.mute }),
  /** caption: 12px uppercase, muted */
  eyebrow: t(12, font.regular, { color: colors.mute, letterSpacing: 0.3, textTransform: 'uppercase' }),
  num: t(17, font.mono, { letterSpacing: -0.3, fontVariant: tabular }),
  /** the hero balance: big, light and tabular */
  balance: t(48, font.light, { letterSpacing: -2, fontVariant: tabular }),
} as const;

/** 20px cards, 16px fields, pill controls */
export const radius = { sm: 12, md: 16, lg: 20, xl: 20, pill: 999 } as const;
