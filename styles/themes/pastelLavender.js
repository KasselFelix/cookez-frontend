// ─────────────────────────────────────────────
// PASTEL LAVENDER — Spring, subtle, artistic
//
// Mood: refined, painted, spring afternoon — incredibly beautiful and subtle.
// Use case: delicate dishes, desserts, plated cuisine, mindful eating
// content. The most editorial of the themes.
//
// Strategy:
//   - Dusty lavender dominates — slightly desaturated so it reads as
//     painted, not synthetic.
//   - Text: deep aubergine (#2c1e3e) instead of pure black — keeps the
//     paint-like quality.
//   - Primary: deep amethyst (#6b5a9c) — confident enough for CTAs without
//     breaking the refined mood.
//   - Accent: soft warm cream (#f5dfb8) — complementary warmth gives the
//     lavender something to breathe against. Editorial, never garish.
//   - Shadows: tinted with deep aubergine for that "watercolor depth."
// ─────────────────────────────────────────────

import css from '../Global';

const palette = {
  ...css.palette,

  // Surfaces — dusty lavender dominates
  background: '#c7b8e8', // dominant dusty lavender
  surface: '#dccff0', // medium lavender — section backgrounds
  surfaceCard: '#f0eaf7', // soft lavender-white — cards
  overlay: 'rgba(44,30,62,0.55)',
  overlayLight: 'rgba(255,255,255,0.5)',
  overlayDark: 'rgba(44,30,62,0.65)',

  // Deep amethyst primaries — refined authority for CTAs
  primary800: '#6b5a9c',
  primary700: '#7a6cae',
  primary600: '#8a7cbb',
  primary500: '#6b5a9c',

  // Soft cream accent — complementary warmth
  accent500: '#f5dfb8',
  accent400: '#f9e8cc',
  accent300: '#fcefdb',
  accent200: '#fef6eb',

  // Deeper than the default warningInk, which falls to 2.7:1 on the lavender background.
  warningInk: '#92400e',

  // Aubergine-tinted neutrals — paint feel
  neutral900: '#2c1e3e', // deep aubergine — primary text
  neutral700: '#4d3d65',
  neutral500: '#7a6e8c',
  neutral300: '#b8aec8',
  neutral200: '#d3cbe0',
  neutral100: '#ebe5f0',
};

const card = {
  ...css.card,
  bg: palette.surfaceCard,
  tagBg: '#dccff0',
  tagText: palette.primary800,
  // A greyed lilac, not tagBg: tagBg is also the Dashboard's background (`surface`), where the
  // recently viewed cards are all image. ΔE 10 to 22 from the card, `surface` and `background`.
  placeholderGradient: ['#c6bfd2', '#b6aec4'],
};

const input = {
  ...css.input,
  bg: palette.surfaceCard,
  borderColor: palette.neutral300,
  borderColorFocus: palette.primary500,
  textColor: palette.neutral900,
  placeholderColor: palette.neutral700, // neutral500 falls to 4:1 on the field
  labelColor: palette.neutral700,
};

const tabBar = {
  ...css.tabBar,
  backgroundColor: 'rgba(199,184,232,0.92)',
  activeTintColor: palette.primary800,
  inactiveTintColor: palette.neutral500,
  indicatorBg: '#dccff0',
  glass: {
    ...css.tabBar.glass,
    tint: 'rgba(220,207,240,0.3)',
    tintNoBlur: 'rgba(220,207,240,0.97)',
  },
};

const button = {
  ...css.button,
  primaryBg: palette.primary800,
  primaryBorderColor: palette.primary800,
  primaryText: css.palette.white,
  // Soft cream accent — complementary warm tone
  accentBg: palette.accent500,
  accentText: palette.neutral900,
  ghostText: palette.primary800,
  ghostBorderColor: palette.primary800,
  disabledBg: palette.neutral200,
  disabledText: palette.neutral500,
  disabledBorderColor: palette.neutral200,
};

const pill = {
  ...css.pill,
  bgNeutral: palette.neutral100, // #ebe5f0 — pale aubergine-tinted, on-mood
  bgSelected: palette.primary800,
  textNeutral: palette.primary800,
  nutritionInk: palette.neutral900,
};

// Shadows tinted with deep aubergine — watercolor depth
const shadow = {
  ...css.shadow,
  sm: { ...css.shadow.sm, shadowColor: '#2c1e3e' },
  md: { ...css.shadow.md, shadowColor: '#2c1e3e' },
  lg: { ...css.shadow.lg, shadowColor: '#2c1e3e' },
  card: { ...css.shadow.card, shadowColor: '#2c1e3e' },
};

const gradient = {
  ...css.gradient,
  hero: {
    colors: [palette.primary800, palette.primary600],
    locations: [0, 1],
  },
  accent: {
    colors: [`rgba(245,223,184,0)`, `rgba(245,223,184,0.9)`],
    locations: [0.3, 1],
  },
};

const glassmorphism = {
  ...css.glassmorphism,
  backgroundColor: 'rgba(220,207,240,0.88)',
  borderColor: 'rgba(255,255,255,0.4)',
};

// ─── Semantic layer remap ───
const text = {
  primary: palette.neutral900, // deep aubergine
  secondary: palette.neutral700,
  muted: palette.neutral500,
  inverse: css.palette.white,
  accent: palette.primary800,
  success: palette.success,
  error: palette.error,
  warning: palette.warning,
};

const border = {
  subtle: palette.neutral200,
  default: palette.neutral300,
  focus: palette.primary500,
  error: palette.error,
};

const surface = {
  base: palette.background,
  raised: palette.surface,
  card: palette.surfaceCard,
  // Recipe comments: between the cards and the screen, apart from the steps.
  comment: palette.surface,
  commentInk: palette.primary900, // names, messages and title in the comments
  commentLink: palette.primary900, // primary600 is as pale as the comments
  avatar: palette.neutral900,
  avatarInk: palette.accent500,
  photoBadge: palette.neutral900,
  photoBadgeInk: palette.surfaceCard,
  overlay: palette.overlay,
  glass: 'rgba(220,207,240,0.88)',
};

const elevation = {
  flat: shadow.none,
  raised: shadow.sm,
  card: shadow.card,
  floating: shadow.md,
  modal: shadow.lg,
};

// Result screen: the Home tab color, meter in the theme's darkest ink.
const result = {
  ...css.result,
  background: palette.surface,
  card: palette.surfaceCard,
  ink: palette.neutral900,
  muted: palette.neutral700,
  meterFill: palette.neutral900,
  meterTrack: palette.surface,
};

// Ingredient flow: background of the Home tab, theme inks, buttons in the
// theme's darkest ink with its accent (7.5:1 or more).
const flow = {
  ...css.flow,
  background: palette.surface,
  label: palette.neutral700,
  chipText: palette.neutral900,
  chipBorder: palette.primary800,
  placeholder: 'rgba(44,30,62,0.3)', // neutral900 at 30%
  cardIcon: palette.primary900,
  actionBg: palette.neutral900,
  actionIcon: palette.accent500,
  actionText: palette.accent500,
  sheetActionBg: palette.neutral900,
  sheetActionText: palette.accent500,
  clearIcon: palette.error, // 3.8:1 or more on actionBg
  shutterBg: palette.neutral900, // same ink as + and »
  shutterRing: palette.accent500,
  confirmBg: palette.surfaceCard, // soft theme white, theme ink
  confirmBorder: palette.primary800,
  confirmText: palette.neutral900,
  // Search modal: the page background, theme cards, picked rows like the buttons.
  modalBg: palette.surface,
  modalField: palette.surfaceCard,
  modalInk: palette.neutral900,
  modalMuted: palette.neutral700,
  modalClear: palette.neutral700,
  modalSelectedBg: palette.neutral900,
  modalSelectedInk: palette.accent500,
  modalSelectedText: palette.accent500,
  // Recap filters like the action buttons; idle tags on the page color.
  stepperBg: palette.neutral900,
  stepperInk: palette.accent500,
  tagBg: palette.neutral900,
  tagInk: palette.accent500,
  tagIdleBg: palette.surface,
  tagIdleInk: palette.neutral900,
  selectedBg: palette.neutral900,
  selectedText: palette.accent500,
};

const pastelLavender = {
  ...css,
  key: 'pastelLavender',
  mood: 'refined, painted, spring-afternoon — for delicate dishes, desserts, editorial content',

  palette,
  card,
  input,
  tabBar,
  button,
  pill,
  flow,
  result,
  shadow,
  gradient,
  glassmorphism,

  // Semantic layer
  text,
  border,
  surface,
  elevation,
};

export default pastelLavender;
