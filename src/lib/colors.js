// Participant identity colours.
//
// On the observer map each person who joins is given one colour from this
// palette, in join order, so the facilitator can see at a glance who
// claimed what. This is a deliberate, controlled exception to the mostly
// black and white palette in DESIGN.md (see the "Participant identity
// colours" section there).
//
// The palette walks once around the colour wheel so that even a large
// group, up to fourteen people, gets clearly distinct hues. The colours
// are pastel and quiet at rest, so the observer map stays calm. A tile
// becomes MORE SATURATED when it is selected or being acted on, and the
// dispute orange is the most saturated colour on the map, so conflict
// always stands out. No person colour is the vivid dispute orange.
//
// The participant phones do NOT use these colours. Their map stays on the
// DESIGN.md state colours, so a voter reads a tile by its state.

// Base colours, one full turn of the hue wheel. Kept clearly saturated so
// each person's claim reads strongly on the map, while still calmer than
// the vivid dispute orange, which must always be the loudest thing.
export const PARTICIPANT_COLORS = [
  '#D9695E', // red
  '#D98E4A', // orange
  '#C7A22F', // amber
  '#A6BB3E', // yellow-green
  '#7FB53F', // lime
  '#4FAD6E', // green
  '#3DAE97', // mint
  '#3FA3BE', // cyan
  '#5388D2', // blue
  '#6A6FCE', // indigo
  '#8C5FC8', // violet
  '#A94FBE', // purple
  '#C74C9C', // magenta
  '#D2557E', // rose
  '#AC9C55', // sand
  '#5E8E88'  // slate
];


// The pastel colour for the person who joined at a given position.
// If more people join than there are colours, the palette repeats.
export function participantColorForIndex(index) {
  return PARTICIPANT_COLORS[index % PARTICIPANT_COLORS.length];
}

// The saturated colour for the person who joined at a given position,
// used when a tile is selected or highlighted.
export function participantStrongColorForIndex(index) {
  return saturateHex(participantColorForIndex(index));
}


// Make any hex colour more saturated and a little deeper, used to lift a
// tile when it is selected or highlighted. Works on any colour, so the
// same rule applies to the person colours and to one off colours.
export function saturateHex(hexString) {

  const { h, s, l } = hexToHsl(hexString);

  const strongerS = Math.min(1, s * 1.6 + 0.15);
  const deeperL = Math.max(0, l - 0.12);

  return hslToHex(h, strongerS, deeperL);
}


// ---- Small colour space helpers ----

function hexToHsl(hexString) {

  const hex = hexString.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;

  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);

    if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0);
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;

    hue = hue / 6;
  }

  return { h: hue, s: saturation, l: lightness };
}

function hslToHex(h, s, l) {

  function channel(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  let r, g, b;

  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = channel(p, q, h + 1 / 3);
    g = channel(p, q, h);
    b = channel(p, q, h - 1 / 3);
  }

  const toHex = (value) => Math.round(value * 255).toString(16).padStart(2, '0');

  return '#' + toHex(r) + toHex(g) + toHex(b);
}
