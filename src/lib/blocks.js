// The block the session runs on.
//
// The geometry is one real cropped urban block of Complexo da Maré, Rio,
// modelled in Blender from the lab's LiDAR scan and exported as watertight
// solids: 16 buildings divided into 50 individually claimable tiles on one
// flat terrain slab. Floors are ~3 m horizontal divisions and wide
// buildings are split along their dominant footprint axis into ~6 m units,
// so a tile is one housing unit. Only the shape is real; the block carries
// no ownership data.
//
// The generated blocks-data.js embeds, per tile: its REAL mesh (positions
// and triangle indices, Y-up, scaled 0.3 units per metre with the terrain
// top at y = 0), its bounding box for labels and picking, and a precomputed
// adjacency (touching tiles within a building; every tile of two buildings
// within alley distance of each other; isolated buildings force-linked).
// This file adds the small helpers around it.

import { BLOCKS_DATA } from './blocks-data.js';

export const BLOCKS = BLOCKS_DATA;


// The block a fresh session starts on. There is only one.
export const DEFAULT_BLOCK_ID = 'mare';


// Look up a block by id, falling back to the default if it is unknown —
// a session saved under an older block id simply loads the current block.
export function getBlock(blockId) {
  return BLOCKS.find((block) => block.id === blockId) || BLOCKS[0];
}
