// The block that is currently loaded on the server.
//
// The observer chooses which block to run. Rather than thread the choice
// through every function, the server keeps ONE shared object here whose
// contents are swapped when the block changes. Every server module reads
// the current tiles and adjacency from `activeFavela`, so they all agree.
//
// The tiles and adjacency are taken straight from the block data (they were
// precomputed from the real mesh), so there is nothing to build here.

import { getBlock, DEFAULT_BLOCK_ID } from '$lib/blocks.js';


export const activeFavela = {
  blockId: null,
  blockName: null,
  buildings: [],
  tiles: [],
  adjacency: {},
  // Which tiles PHYSICALLY touch (shared cut plane, or a party wall).
  // Used for claim contiguity; the social adjacency above is for standing.
  touch: {},
  tileById: {}
};


// Load a block into the shared object. Called on startup and whenever the
// observer selects a different block.
export function setActiveBlock(blockId) {

  const block = getBlock(blockId);

  activeFavela.blockId = block.id;
  activeFavela.blockName = block.name;
  activeFavela.buildings = block.buildings;
  activeFavela.tiles = block.tiles;
  activeFavela.adjacency = block.adjacency;
  activeFavela.touch = block.touch || {};
  activeFavela.tileById = Object.fromEntries(block.tiles.map((tile) => [tile.id, tile]));

  return block;
}


// Load the default block immediately, so the server always has one ready.
setActiveBlock(DEFAULT_BLOCK_ID);
