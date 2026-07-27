<script>
  // The 3D block, shared by all three surfaces.
  //
  // This draws the REAL geometry of the Maré block, modelled in Blender
  // from the LiDAR scan: every claimable tile is a watertight solid (one
  // housing unit — a floor of a building, or a unit of a wide floor), and
  // its actual mesh is embedded in the block data. The block stands on
  // flat ground, because Maré is flat.
  //
  // Each tile is coloured by its state or by the person who holds it.
  // A tap is turned into a tile by raycasting the meshes. The block's
  // name floats in the middle of the block.

  import { onMount, onDestroy, createEventDispatcher } from 'svelte';
  import { buildTileGeometry } from '$lib/client/tile-geometry.js';
  import { saturateHex } from '$lib/colors.js';

  // The tiles of the block (each with its embedded mesh and bounding
  // box), the terrain footprint, and the live tile states.
  export let tiles = [];
  export let terrain = { x: 0, z: 0, width: 12, depth: 12 };
  export let tileStates = {};

  // Colour by state (phones, institution) or by claimant (observer).
  export let colorMode = 'state';
  export let tileOwner = {};
  export let participantColors = {};

  // Tiles being composed, and tiles to draw attention to.
  export let selectedTiles = [];
  export let highlightTiles = [];

  // Focus mode: when a name or a tile id is hovered elsewhere on the page,
  // these tiles keep their colour and every other tile fades to grey.
  // Null or empty means no focus — everything renders normally.
  export let focusTiles = null;

  // Tiles this person is being asked to VOTE on (confirmation votes).
  // They render blue, so an open ballot reads differently from a claimed
  // space (black), a dispute (orange), or an assigned one (green).
  export let voteTiles = [];

  // Whether taps fire 'tiletap': for composing, or for inspecting.
  export let selectable = false;
  export let inspectable = false;

  // Which tiles get a floating id label. Null means all of them (the
  // observer's large screen); a phone passes only the tiles that matter
  // right now, because fifty labels drown a small screen.
  export let labelTiles = null;

  const dispatch = createEventDispatcher();

  // The tiles come in with their real meshes; freeze the list at mount
  // (the parent remounts the scene with {#key} when the block changes).
  const TILES = tiles;

  const STATE_COLOURS = {
    'unclaimed': 0xE6E6E1,
    'pending': 0x1C1C1C,
    'recognised': 0xDDF4B5,
    'in-conflict': 0xF97316,
    'reclaimable': 0xE6E6E1,
    'flagged': 0xF97316
  };
  const ACCENT = 0xF97316;
  const DISPUTE = 0xF97316;
  const VOTING = 0x5388D2;      // a space awaiting this person's ballot
  const VOTING_LIFT = 0x2E66B8; // its lift when highlighted
  const NEUTRAL = 0xE6E6E1;
  const EDGE_SOFT = 0x8f8f8a;
  const FOCUS_DIM = 0xDFDFDA; // everything outside the focus fades to this

  let container;
  let sceneReady = false;
  let cleanupFunction = null;
  let tileMeshes = {};
  let tileEdges = {};
  let projectPoint = null;
  let positionedBuildingLabels = [];

  function hexToNumber(hex) { return parseInt(String(hex).replace('#', ''), 16); }

  // The fill colour of a tile, honouring the colour mode and lift.
  function colourForTile(tileId, isLifted) {
    const state = tileStates[tileId] || 'unclaimed';

    // A space awaiting this person's vote is blue — unless it is in
    // dispute, which always stays orange.
    if (colorMode === 'state' && voteTiles.includes(tileId)
        && state !== 'in-conflict' && state !== 'flagged') {
      return isLifted ? VOTING_LIFT : VOTING;
    }

    if (colorMode === 'claimant') {
      if (state === 'in-conflict' || state === 'flagged') return DISPUTE;
      const ownerId = tileOwner[tileId];
      if (ownerId && participantColors[ownerId]) {
        return hexToNumber(isLifted ? saturateHex(participantColors[ownerId]) : participantColors[ownerId]);
      }
      return NEUTRAL;
    }
    return STATE_COLOURS[state] || STATE_COLOURS['unclaimed'];
  }


  onMount(async () => {

    const THREE = await import('three');
    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // The camera framing was tuned for a block about nine units across;
    // scale it with the actual terrain so any block size fills the view.
    const fit = Math.max(terrain.width, terrain.depth) / 9.5;

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200 * fit);
    camera.position.set(9 * fit, 10 * fit, -10 * fit);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(terrain.x, 1 * fit, terrain.z);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5 * fit;
    controls.maxDistance = 30 * fit;
    controls.maxPolarAngle = Math.PI * 0.49;

    scene.add(new THREE.HemisphereLight(0xffffff, 0xdadad4, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 0.75);
    sun.position.set(7, 13, -6);
    scene.add(sun);

    // ---- Flat ground (Maré is flat): the terrain slab under the block ----

    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(terrain.width, 0.3, terrain.depth),
      new THREE.MeshLambertMaterial({ color: 0xECECE7 })
    );
    ground.position.set(terrain.x, -0.15, terrain.z);
    scene.add(ground);

    // ---- The tiles, each with its real mesh from the Blender export ----

    for (const tile of TILES) {
      const geometry = buildTileGeometry(THREE, tile);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: STATE_COLOURS['unclaimed'] }));
      mesh.userData.tileId = tile.id;
      scene.add(mesh);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry, 8),
        new THREE.LineBasicMaterial({ color: EDGE_SOFT, transparent: true, opacity: 0.6 })
      );
      scene.add(edges);

      tileMeshes[tile.id] = mesh;
      tileEdges[tile.id] = edges;
    }

    // ---- Tap to pick a tile, via raycasting ----

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pressX = 0, pressY = 0;

    function onPointerDown(e) { pressX = e.clientX; pressY = e.clientY; }

    function onPointerUp(e) {
      if (!selectable && !inspectable) return;
      if (Math.abs(e.clientX - pressX) + Math.abs(e.clientY - pressY) > 10) return;
      const b = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - b.left) / b.width) * 2 - 1;
      pointer.y = -((e.clientY - b.top) / b.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(Object.values(tileMeshes));
      if (hits.length > 0) dispatch('tiletap', { tileId: hits[0].object.userData.tileId });
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    function resize() {
      const w = container.clientWidth, h = container.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    projectPoint = (x, y, z) => {
      const p = new THREE.Vector3(x, y, z).project(camera);
      if (p.z > 1) return null;
      return {
        x: (p.x * 0.5 + 0.5) * renderer.domElement.clientWidth,
        y: (-p.y * 0.5 + 0.5) * renderer.domElement.clientHeight
      };
    };

    // A label point per tile, at the CENTROID of its real mesh, so the id
    // always sits inside the tile's own shape — the footprints are rotated
    // polygons, and a bounding-box corner would often fall outside them.
    const tileLabelPoints = TILES.map((tile) => {
      const p = tile.positions;
      const count = p.length / 3;
      let sx = 0, sy = 0, sz = 0;
      for (let i = 0; i < p.length; i += 3) { sx += p[i]; sy += p[i + 1]; sz += p[i + 2]; }
      return { id: tile.id, x: sx / count, y: sy / count, z: sz / count };
    });

    let animationFrame;
    function renderLoop() {
      controls.update();
      renderer.render(scene, camera);
      positionLabels(tileLabelPoints);
      animationFrame = requestAnimationFrame(renderLoop);
    }
    renderLoop();

    sceneReady = true;
    repaintTiles();

    cleanupFunction = () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  });

  onDestroy(() => { if (cleanupFunction) cleanupFunction(); });


  // Repaint every tile from the current state, selection, highlight,
  // and focus. Focus wins: the focused tiles keep their colour, slightly
  // saturated, and every other tile fades to a quiet grey.
  function repaintTiles() {
    if (!sceneReady) return;

    const selected = new Set(selectedTiles);
    const highlighted = new Set(highlightTiles);
    const focused = focusTiles && focusTiles.length > 0 ? new Set(focusTiles) : null;

    for (const tile of TILES) {
      const mesh = tileMeshes[tile.id];
      const edges = tileEdges[tile.id];
      const lifted = selected.has(tile.id) || highlighted.has(tile.id);

      if (focused && !focused.has(tile.id)) {
        // Everything outside the focus becomes GLASS: nearly transparent,
        // not writing depth, drawn after the solid tiles — so the focused
        // tiles show through it like a window, whatever the angle.
        mesh.material.color.setHex(colourForTile(tile.id, false));
        if (!mesh.material.transparent) {
          mesh.material.transparent = true;
          mesh.material.needsUpdate = true;
        }
        mesh.material.opacity = 0.15;
        mesh.material.depthWrite = false;
        mesh.renderOrder = 2;
        edges.material.color.setHex(EDGE_SOFT);
        edges.material.opacity = 0.05;
        edges.renderOrder = 2;
        mesh.material.emissive.setHex(0x000000);
        mesh.material.emissiveIntensity = 0;
        continue;
      }

      // Solid: the tile's own colour — for a focused person, their
      // assigned colour — rendered opaque in the normal pass.
      if (mesh.material.transparent) {
        mesh.material.transparent = false;
        mesh.material.needsUpdate = true;
      }
      mesh.material.opacity = 1;
      mesh.material.depthWrite = true;
      mesh.renderOrder = 0;
      edges.renderOrder = 0;
      mesh.material.color.setHex(colourForTile(tile.id, lifted || Boolean(focused)));

      if (lifted) {
        const liftHex = voteTiles.includes(tile.id)
          && (tileStates[tile.id] !== 'in-conflict' && tileStates[tile.id] !== 'flagged')
          ? VOTING : ACCENT;
        edges.material.color.setHex(liftHex);
        edges.material.opacity = 1;
        mesh.material.emissive.setHex(liftHex);
        mesh.material.emissiveIntensity = selected.has(tile.id) ? 0.42 : 0.3;
      } else {
        edges.material.color.setHex(EDGE_SOFT);
        edges.material.opacity = 0.6;
        mesh.material.emissive.setHex(0x000000);
        mesh.material.emissiveIntensity = 0;
      }
    }
  }

  function positionLabels(labelPoints) {
    if (!sceneReady || !projectPoint) return;

    const wanted = labelTiles === null ? null : new Set(labelTiles);

    positionedBuildingLabels = labelPoints
      .filter((b) => wanted === null || wanted.has(b.id))
      .map((b) => {
        const s = projectPoint(b.x, b.y, b.z);
        return s ? { text: b.id, x: s.x, y: s.y } : null;
      })
      .filter(Boolean);
  }

  $: tileStates, colorMode, tileOwner, participantColors, selectedTiles, highlightTiles, focusTiles, voteTiles, repaintTiles();
</script>


<div bind:this={container} class="relative h-full w-full overflow-hidden" style="touch-action: none;">
  <div class="pointer-events-none absolute inset-0">

    {#each positionedBuildingLabels as label (label.text)}
      <span class="absolute -translate-x-1/2 -translate-y-1/2 rounded-none bg-white/70 px-1 text-[9px] leading-tight font-medium text-ink/80 opacity-50"
        style="left: {label.x}px; top: {label.y}px;">
        {label.text}
      </span>
    {/each}
  </div>
</div>
