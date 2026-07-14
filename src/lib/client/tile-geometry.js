// Build the Three.js geometry of one tile from its embedded mesh data.
//
// Each tile in blocks-data.js carries its REAL shape from the Blender
// export: a flat positions array (x, y, z per vertex, Y-up, already in
// scene units) and a triangle index list. The data is kept indexed on
// disk because that is compact; here it is exploded to non-indexed
// triangles so computed normals stay flat per face — these are buildings
// with hard edges, and shared-vertex smooth normals would make the walls
// look melted.
//
// THREE is passed in rather than imported, because FavelaScene loads
// Three.js dynamically inside onMount while the report renderer imports
// it statically; this helper works for both.

export function buildTileGeometry(THREE, tile) {

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(tile.positions, 3));
  geometry.setIndex(tile.indices);

  const exploded = geometry.toNonIndexed();
  exploded.computeVertexNormals();
  geometry.dispose();

  return exploded;
}
