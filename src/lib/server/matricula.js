// The property registration number — the "matrícula".
//
// When a claim is RECOGNISED, its title is settled, and a real land
// registry (in Brazil, a Cartório de Registro de Imóveis, unified
// nationally by the ONR) would open a MATRÍCULA for it: a permanent,
// unique registration number that the property carries forever, stamped
// with the date it was registered and the location it describes.
//
// This module mints a matrícula MODELLED on the Brazilian Código Nacional
// de Matrícula (CNM, CNJ Provimento 89/2019): a per-registry sequential
// number, a mod-11 check digit, and the CNS — the national code of the
// registry office. It is a SIMULATION: the CNS below is fictional and no
// number here has legal force. The format, though, is the real one, so a
// thesis reader sees a credible registry record.

// Fictional national registry code (CNS) for the pilot registry that would
// serve Complexo da Maré. Six digits, like a real CNS. Not a real office.
export const PILOT_CNS = '634110';

export const PILOT_REGISTRY = 'Registro de Imóveis — Complexo da Maré (piloto)';

// Scene units are 0.3 per metre (the block is rebuilt from the LiDAR scan
// at that scale), so dividing by it gives back metres from the block origin.
const UNITS_PER_METRE = 0.3;


// Mod-11 check digit over a numeric string, weights 2..9 cycling from the
// right. A remainder giving 10 or 11 is written as 0, the usual convention.
function checkDigit(numericString) {
  let sum = 0;
  let weight = 2;
  for (let i = numericString.length - 1; i >= 0; i--) {
    sum += parseInt(numericString[i], 10) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const dv = 11 - (sum % 11);
  return dv >= 10 ? 0 : dv;
}


// Build the matrícula record for a newly recognised property.
//   seq        the next registration number in this registry (1, 2, 3, …)
//   registeredAt   ISO timestamp of recognition
//   block      { id, name } of the block the property sits on
//   tiles      the tile ids of the property (its units)
//   tileById   activeFavela.tileById, to read each tile's real footprint
//   holder     the recognised claimant's display name
export function buildMatricula({ seq, registeredAt, block, tiles, tileById, holder }) {

  const seq6 = String(seq).padStart(6, '0');
  const dv = checkDigit(PILOT_CNS + seq6);

  // CNM presentation: matrícula-DV.CNS, e.g. 000001-4.634110
  const number = seq6 + '-' + dv + '.' + PILOT_CNS;

  // A location reference point: the centroid of the property's footprint,
  // in metres from the block origin. The block is real LiDAR geometry, so
  // this is a genuine position within the model (not GPS).
  const boxes = tiles.map((t) => tileById[t] && tileById[t].box).filter(Boolean);
  const point = boxes.length
    ? {
        x: round1(avg(boxes.map((b) => b.x)) / UNITS_PER_METRE),
        z: round1(avg(boxes.map((b) => b.z)) / UNITS_PER_METRE)
      }
    : null;

  // Provenance back to the LiDAR model: the source building of the first
  // tile (building_XX in the Blender export), if present.
  const first = tileById[tiles[0]];
  const source = first && first.name ? first.name.split('_floor_')[0] : null;

  return {
    number: number,
    cnm: number,
    seq: seq,
    cns: PILOT_CNS,
    registry: PILOT_REGISTRY,
    registeredAt: registeredAt,
    date: registeredAt.slice(0, 10),
    holder: holder,
    location: {
      neighbourhood: 'Complexo da Maré, Rio de Janeiro',
      block: block.name,
      blockId: block.id,
      units: [...tiles],
      pointMetres: point,
      source: source
    }
  };
}


function avg(values) { return values.reduce((a, b) => a + b, 0) / values.length; }
function round1(v) { return Math.round(v * 10) / 10; }
