// Off screen 3D renderer for the session report.
//
// The report shows the settlement in three states (start, claimed with
// disputes, and results) and each state from five angles (top, front,
// back, left, right, never from below). This module renders one state
// from all five angles and returns the pictures as data URLs, so they
// can be embedded directly in a self contained HTML report.
//
// It runs in the browser, because 3D rendering needs WebGL. It builds a
// small scene, paints each tile the colour it is told, and takes one
// picture per camera angle.

import * as THREE from 'three';
import { buildTileGeometry } from '$lib/client/tile-geometry.js';


// The size of each rendered picture.
const IMAGE_WIDTH = 1000;
const IMAGE_HEIGHT = 680;

// A quiet neutral for tiles with no colour given.
const NEUTRAL = 0xE6E6E1;


function hexToNumber(hexString) {
  return parseInt(String(hexString).replace('#', ''), 16);
}


// The nine camera positions, all looking at the centre of the block, none
// from below: straight down, the four sides, and the four corners. They
// were tuned for a block about nine units across and are scaled to the
// actual terrain at render time.
const CENTRE = new THREE.Vector3(0, 1.2, 0);

const CAMERA_ANGLES = {
  top:          new THREE.Vector3(0.1, 15, 0.1),
  front:        new THREE.Vector3(0, 8, -11),
  back:         new THREE.Vector3(0, 8, 11),
  left:         new THREE.Vector3(-11, 8, 0),
  right:        new THREE.Vector3(11, 8, 0),
  'front-left':  new THREE.Vector3(-8, 9, -8),
  'front-right': new THREE.Vector3(8, 9, -8),
  'back-left':   new THREE.Vector3(-8, 9, 8),
  'back-right':  new THREE.Vector3(8, 9, 8)
};


// Render one state of the block from every angle: the tiles' real meshes
// on the flat terrain slab. block carries tiles and terrain; tileColors is
// a map tileId -> hex string. A tile not in the map is drawn neutral.
export async function renderFavelaAngles(block, tileColors) {

  const TILES = block.tiles;
  const terrain = block.terrain;
  const fit = Math.max(terrain.width, terrain.depth) / 9.5;

  // preserveDrawingBuffer lets us read the picture back with toDataURL.
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(IMAGE_WIDTH, IMAGE_HEIGHT);
  renderer.setClearColor(0xF7F7F4, 1); // the DESIGN.md off white background

  const scene = new THREE.Scene();

  scene.add(new THREE.HemisphereLight(0xffffff, 0xdadad4, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(7, 13, -6);
  scene.add(sun);

  // The flat terrain slab under the block.
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(terrain.width, 0.3, terrain.depth),
    new THREE.MeshLambertMaterial({ color: 0xECECE7 })
  );
  ground.position.set(terrain.x, -0.15, terrain.z);
  scene.add(ground);

  // One real mesh per tile, painted the colour it was given.
  for (const tile of TILES) {
    const geometry = buildTileGeometry(THREE, tile);
    const colour = tileColors[tile.id] ? hexToNumber(tileColors[tile.id]) : NEUTRAL;
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: colour }));
    scene.add(mesh);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry, 8),
      new THREE.LineBasicMaterial({ color: 0x8f8f8a, transparent: true, opacity: 0.55 })
    );
    scene.add(edges);
  }

  const camera = new THREE.PerspectiveCamera(40, IMAGE_WIDTH / IMAGE_HEIGHT, 0.1, 200);

  const pictures = {};

  for (const [angleName, position] of Object.entries(CAMERA_ANGLES)) {
    camera.position.copy(position).multiplyScalar(fit);
    camera.lookAt(CENTRE);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    pictures[angleName] = renderer.domElement.toDataURL('image/png');
  }

  // Free the GPU resources; the report keeps only the flat pictures.
  renderer.dispose();

  return pictures;
}


// ---- Build the three states' colour maps from the live snapshot ----

// State one: the empty settlement. Every tile neutral.
export function startColours() {
  return {};
}


// State two: everything people claimed, with disputes shown. A tile
// claimed by one person takes that person's colour; a tile claimed by
// more than one is orange. This is built from every claim ever made,
// so it shows the busiest moment of claiming.
export function claimedColours(snapshot, participantColors) {

  const DISPUTE = '#F97316';

  const claimants = {};   // tileId -> Set of claimant ids
  for (const claim of snapshot.claims) {
    for (const tileId of claim.tiles) {
      if (!claimants[tileId]) claimants[tileId] = new Set();
      claimants[tileId].add(claim.claimantId);
    }
  }

  const colours = {};
  for (const [tileId, owners] of Object.entries(claimants)) {
    if (owners.size > 1) {
      colours[tileId] = DISPUTE;
    } else {
      const ownerId = [...owners][0];
      colours[tileId] = participantColors[ownerId] || '#E6E6E1';
    }
  }

  return colours;
}


// State three: the final record. Recognised and pending tiles take their
// owner's colour; contested or flagged tiles are orange; released tiles
// go back to neutral.
export function resultsColours(snapshot, tileOwner, participantColors) {

  const DISPUTE = '#F97316';
  const colours = {};

  for (const [tileId, state] of Object.entries(snapshot.tileStates)) {

    if (state === 'in-conflict' || state === 'flagged') {
      colours[tileId] = DISPUTE;
    } else if ((state === 'recognised' || state === 'pending') && tileOwner[tileId]) {
      colours[tileId] = participantColors[tileOwner[tileId]] || '#E6E6E1';
    }
  }

  return colours;
}
