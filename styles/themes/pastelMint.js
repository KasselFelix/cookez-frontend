// ─────────────────────────────────────────────
// PASTEL MINT — Cool, fresh, winter
//
// Mood: refreshing, frosty, calm winter morning.
// Use case: cold dishes, summer drinks, breakfast bowls, salads.
//
// Strategy:
//   - Mint dominates: three tiers of mint (deep → medium → soft) so the
//     theme actually feels mint, not "white with a mint accent."
//   - Text: deep teal-charcoal (#1a2e2a) instead of pure black for that
//     "frosted glass" feel — colors read as painted, not ink.
//   - Primary: deeper sage (#5fa394) so CTAs have authority on light bg.
//   - Accent: amber kept (warm CTA on cool background creates intentional
//     contrast — like a fireplace in a snowy room).
//   - Shadows: tinted with deep teal (#0a2e2a) so they integrate with the
//     mint surfaces instead of producing a generic grey.
// ─────────────────────────────────────────────

import css from '../Global';

const palette = {
  ...css.palette,

  // Surfaces — mint dominates (no pure white)
  background: '#b8dcd0', // deep cool mint — the dominant tone
  surface: '#d9ece8', // medium mint — section backgrounds
  surfaceCard: '#f0f7f4', // soft mint-white — cards (still readable for photos)
  overlay: 'rgba(26,46,42,0.55)',
  overlayLight: 'rgba(255,255,255,0.5)',
  overlayDark: 'rgba(26,46,42,0.65)',

  // Deeper sage primaries — CTAs read with authority
  primary800: '#5fa394',
  primary700: '#7fb8a9',
  primary600: '#abd1c6',
  primary500: '#5fa394',

  // Slightly cooler neutrals for the frosted feel
  neutral900: '#1a2e2a', // deep teal-charcoal — primary text
  neutral700: '#3a5752',
  neutral500: '#6b8782',
  neutral300: '#a8c0bb',
  neutral200: '#c5d8d3',
  neutral100: '#e0ebe7',
};

const card = {
  ...css.card,
  bg: palette.surfaceCard,
  tagBg: '#d9ece8',
  tagText: palette.primary800,
  // A greyed mint, not tagBg: tagBg is also the Dashboard's background (`surface`), where the
  // recently viewed cards are all image. ΔE 9 to 21 from the card, `surface` and `background`.
  placeholderGradient: ['#bfcfcb', '#adc0bb'],
};

const input = {
  ...css.input,
  bg: palette.surfaceCard,
  borderColor: palette.neutral300,
  borderColorFocus: palette.neutral700, // primary500 falls to 2.7:1 on the field
  textColor: palette.neutral900,
  placeholderColor: palette.neutral700, // neutral500 falls to 3.6:1 on the field
  labelColor: palette.neutral700,
};

const tabBar = {
  ...css.tabBar,
  backgroundColor: 'rgba(217,236,232,0.92)',
  activeTintColor: palette.primary800,
  inactiveTintColor: palette.neutral500,
  indicatorBg: '#c5d8d3',
  glass: {
    ...css.tabBar.glass,
    tint: 'rgba(217,236,232,0.3)',
    tintNoBlur: 'rgba(217,236,232,0.97)',
  },
};

const button = {
  ...css.button,
  primaryBg: palette.primary800,
  primaryBorderColor: palette.primary800,
  primaryText: css.palette.white,
  // Warm accent stays — intentional contrast
  accentBg: css.palette.accent500,
  accentText: palette.neutral900,
  ghostText: palette.primary800,
  ghostBorderColor: palette.primary800,
  disabledBg: palette.neutral200,
  disabledText: palette.neutral500,
  disabledBorderColor: palette.neutral200,
};

const pill = {
  ...css.pill,
  bgSelected: palette.primary800,
  textNeutral: palette.primary800,
  nutritionInk: palette.neutral900,
};

// Shadows tinted with deep teal — integrate with mint surfaces
const shadow = {
  ...css.shadow,
  sm: { ...css.shadow.sm, shadowColor: '#0a2e2a' },
  md: { ...css.shadow.md, shadowColor: '#0a2e2a' },
  lg: { ...css.shadow.lg, shadowColor: '#0a2e2a' },
  card: { ...css.shadow.card, shadowColor: '#0a2e2a' },
};

const gradient = {
  ...css.gradient,
  hero: {
    colors: [palette.primary800, palette.primary600],
    locations: [0, 1],
  },
};

const glassmorphism = {
  ...css.glassmorphism,
  backgroundColor: 'rgba(217,236,232,0.88)',
  borderColor: 'rgba(255,255,255,0.4)',
};

// ─── Semantic layer remap ───
const text = {
  primary: palette.neutral900, // deep teal-charcoal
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
  glass: 'rgba(217,236,232,0.88)',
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
  placeholder: 'rgba(26,46,42,0.3)', // neutral900 at 30%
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

const pastelMint = {
  ...css,
  key: 'pastelMint',
  mood: 'cool, fresh, winter-morning — for cold dishes, summer drinks, breakfast bowls',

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

  // The mint hero is too pale for white status bar icons.
  heroStatusBarStyle: 'dark',
};

export default pastelMint;
