// An organiser can choose any brand colour. These shades keep text, buttons and
// edges readable around it, without changing the colour that they chose.
const channels = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((c) =>
    c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
const mix = (hex, other, part) => {
  const to = channels(other);
  return (
    "#" +
    channels(hex)
      .map((c, i) =>
        Math.round(c + (to[i] - c) * part)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
};
// Move a colour towards black or white only as far as the contrast needs.
const readable = (hex, towards, against, least) => {
  let shade = hex;
  for (let part = 0.05; contrast(shade, against) < least && part <= 1;)
    shade = mix(hex, towards, (part += 0.05));
  return shade;
};
const LIGHT = "#f0edff", // the darkest light surface that accent text sits on
  DARK = "#363446"; // the lightest dark surface
export function accentShades(accent = "#6b4be5") {
  const white = contrast(accent, "#ffffff") >= 4.5;
  return {
    "--purple": accent,
    "--on-accent": white ? "#ffffff" : "#000000",
    // Hovering moves away from the label's colour, so contrast only grows.
    "--accent-hover": mix(accent, white ? "#000000" : "#ffffff", 0.15),
    "--accent-text-light": readable(accent, "#000000", LIGHT, 4.5),
    "--accent-text-dark": readable(accent, "#ffffff", DARK, 4.5),
    "--accent-edge-light": readable(accent, "#000000", "#ffffff", 3),
    "--accent-edge-dark": readable(accent, "#ffffff", "#22222f", 3),
  };
}
