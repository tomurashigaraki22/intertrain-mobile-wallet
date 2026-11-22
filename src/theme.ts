import type { TextStyle } from 'react-native';

/* Intertrain Wallet tokens.
   Direction: "night timetable". A warm near-black like a station at night, paper-white ink, one gold signal colour.
   Space Grotesk carries the voice (headings, labels); JetBrains Mono carries anything you read digit by digit
   (balances, addresses, block numbers) so columns line up the way a departure board does. */
export const colors = {
  bg: '#0B0A08',
  surface: '#15130F',
  surface2: '#1F1C17',
  surface3: '#2A261F',
  line: '#2E2A22',
  lineSoft: 'rgba(245,241,232,0.06)',
  ink: '#F5F1E8',
  mute: '#9A9384',
  faint: '#5E584C',
  gold: '#F2B51D',
  goldDeep: '#B9860B',
  goldSoft: 'rgba(242,181,29,0.13)',
  goldLine: 'rgba(242,181,29,0.35)',
  onGold: '#16120A',
  up: '#4CD07D',
  upSoft: 'rgba(76,208,125,0.13)',
  down: '#FF5A4E',
  downSoft: 'rgba(255,90,78,0.11)',
} as const;

export const font = {
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  semibold: 'SpaceGrotesk_600SemiBold',
  bold: 'SpaceGrotesk_700Bold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;
export const mono = font.mono;

const t = (fontSize: number, fontFamily: string, extra: TextStyle = {}): TextStyle => ({ fontSize, fontFamily, color: colors.ink, ...extra });
export const type = {
  hero: t(38, font.bold, { letterSpacing: -1.2, lineHeight: 42 }),
  title: t(28, font.bold, { letterSpacing: -0.7, lineHeight: 33 }),
  title2: t(22, font.semibold, { letterSpacing: -0.4, lineHeight: 27 }),
  headline: t(17, font.semibold, { letterSpacing: -0.2 }),
  body: t(17, font.regular, { lineHeight: 23 }),
  callout: t(16, font.regular, { lineHeight: 22 }),
  sub: t(15, font.regular, { lineHeight: 20, color: colors.mute }),
  footnote: t(13, font.regular, { lineHeight: 18, color: colors.mute }),
  caption: t(12, font.medium, { color: colors.mute }),
  /** small all-caps label, like the column headers on a timetable */
  eyebrow: t(11, font.mono, { color: colors.mute, letterSpacing: 1.6, textTransform: 'uppercase' }),
  num: t(17, font.mono, { letterSpacing: -0.3 }),
  balance: t(44, font.monoBold, { letterSpacing: -2 }),
} as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 } as const;
