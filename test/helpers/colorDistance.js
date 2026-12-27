// CIE76 colour difference (ΔE*ab) of two #rrggbb colours: how far apart they
// look, hue included. A luminance contrast misses a teal frame on a grey card
// of the same lightness; ΔE does not. Around 10, two colours read as clearly
// distinct at a glance.

function toLab(hex) {
  // Anything else (#fff, #rrggbbaa, rgba()) would give NaN and a confusing failure.
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`deltaE expects #rrggbb, got ${hex}`);
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  // sRGB → XYZ under the D65 illuminant, normalised to its reference white.
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

export function deltaE(a, b) {
  const [l1, a1, b1] = toLab(a);
  const [l2, a2, b2] = toLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

// WCAG contrast ratio of two #rrggbb colours, from 1 to 21: 4.5 is the floor
// for body text.
export function contrastRatio(a, b) {
  const luminance = (hex) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`contrastRatio expects #rrggbb, got ${hex}`);
    const [r, g, bl] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
