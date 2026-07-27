"""
Generate src/lib/blocks-data.js for the claim-record system from the final
Blender OBJ exports of the Maré block: the FULL block plus four quadrant
crops, so the observer can pick a block sized to the group.

Sources (in ~/Documents/TESI BLENDER/):
  Mare_Block.obj                 the full block: terrain + 16 buildings / 50 tiles
  Mare_Block_A_Upper_Right.obj   quadrant crops of the same block, each
  Mare_Block_B_Upper_Left.obj    recentred on its own origin with its own
  Mare_Block_C_Lower_Right.obj   terrain slab
  Mare_Block_D_Lower_Left.obj

Facts of the exports (verified):
  - Y-up already (exported for Three.js), 1 unit = 1 metre.
  - Ground (terrain top) at y = -0.018373 in every file.
  - Tiles named building_XX_floor_XX_unit_XX; the quadrant exports use
    OBJ groups ('g') with a Blender suffix after the tile name.

Transform per block: recentre x/z on the block's own terrain centre,
shift y so the terrain top sits at 0, then scale by 0.3 units/metre
(the system's historical scale, so cameras and the report renderer stay
in tune). Buildings are lettered A.. per block in numeric order; tiles
numbered floor-major.

Adjacency per block, mirroring the established semantics:
  - within a building: tiles that geometrically TOUCH (AABB face contact,
    tolerance 0.08 m, minimum overlap 0.2 m);
  - across buildings: buildings whose footprint CONVEX HULLS are within
    ALLEY_M metres connect, and then every tile of one is adjacent to
    every tile of the other (building-level standing);
  - a building with no neighbour is force-linked to its nearest.
"""
import re, json, os, sys
from collections import defaultdict

SRC = "/Users/matteopostinghel/Documents/TESI BLENDER"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "lib", "blocks-data.js")

SCALE = 0.3
Y_SHIFT = 0.018373        # lift so the terrain top is exactly y = 0
TOUCH_TOL = 0.08          # metres: faces this close count as touching
OVERLAP_MIN = 0.20        # metres: minimum shared span for a real face contact
ALLEY_M = 4.0             # metres: buildings this close are neighbours

BLOCK_FILES = [
    ('mare',   'Maré — full block',    'Mare_Block.obj'),
    ('mare-a', 'Maré A — upper right', 'Mare_Block_A_Upper_Right.obj'),
    ('mare-b', 'Maré B — upper left',  'Mare_Block_B_Upper_Left.obj'),
    ('mare-c', 'Maré C — lower right', 'Mare_Block_C_Lower_Right.obj'),
    ('mare-d', 'Maré D — lower left',  'Mare_Block_D_Lower_Left.obj'),
]


def parse_obj(path):
    """Objects ('o') or groups ('g') -> {name: {'vidx': [...], 'faces': [...]}}, global verts."""
    objects, current, verts = {}, None, []
    for line in open(path):
        if line.startswith('o ') or line.startswith('g '):
            current = line[2:].strip()
            objects[current] = {'vidx': [], 'faces': []}
        elif line.startswith('v '):
            x, y, z = (float(t) for t in line.split()[1:4])
            verts.append((x, y, z))
            if current: objects[current]['vidx'].append(len(verts) - 1)
        elif line.startswith('f ') and current:
            objects[current]['faces'].append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])
    return objects, verts


def bbox_of(vidx, verts):
    pts = [verts[i] for i in vidx]
    return (min(p[0] for p in pts), max(p[0] for p in pts),
            min(p[1] for p in pts), max(p[1] for p in pts),
            min(p[2] for p in pts), max(p[2] for p in pts))


def convex_hull(points):
    pts = sorted(set(points))
    if len(pts) <= 2: return pts
    def cross(o, a, b): return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0: lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0: upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def seg_dist(p1, p2, p3, p4):
    def pt_seg(p, a, b):
        vx, vz = b[0]-a[0], b[1]-a[1]
        L2 = vx*vx + vz*vz
        if L2 == 0: return ((p[0]-a[0])**2 + (p[1]-a[1])**2) ** 0.5
        t = max(0, min(1, ((p[0]-a[0])*vx + (p[1]-a[1])*vz) / L2))
        return ((p[0]-a[0]-t*vx)**2 + (p[1]-a[1]-t*vz)**2) ** 0.5
    def inter(a, b, c, d):
        def ccw(p, q, r): return (r[1]-p[1])*(q[0]-p[0]) > (q[1]-p[1])*(r[0]-p[0])
        return ccw(a,c,d) != ccw(b,c,d) and ccw(a,b,c) != ccw(a,b,d)
    if inter(p1,p2,p3,p4): return 0.0
    return min(pt_seg(p1,p3,p4), pt_seg(p2,p3,p4), pt_seg(p3,p1,p2), pt_seg(p4,p1,p2))


def build_block(block_id, block_name, path):
    objects, verts = parse_obj(path)

    terrain_obj = None
    tiles_raw = {}
    for name, o in objects.items():
        if 'terrain' in name.lower():
            terrain_obj = o
            continue
        m = re.match(r'(building_(\d+)_floor_(\d+)_unit_(\d+))', name)
        if not m: sys.exit(block_id + ': unexpected object name: ' + name)
        tiles_raw[m.group(1)] = {'b': m.group(2), 'floor': int(m.group(3)), 'unit': int(m.group(4)), **o}
    if terrain_obj is None: sys.exit(block_id + ': no terrain object')

    # Recentre on the terrain, ground to y = 0, then scale.
    tb = bbox_of(terrain_obj['vidx'], verts)
    cx, cz = (tb[0] + tb[1]) / 2, (tb[4] + tb[5]) / 2
    def transform(p):
        return (round((p[0] - cx) * SCALE, 4), round((p[1] + Y_SHIFT) * SCALE, 4), round((p[2] - cz) * SCALE, 4))

    buildings = sorted({t['b'] for t in tiles_raw.values()}, key=int)
    letter = {b: chr(ord('A') + i) for i, b in enumerate(buildings)}
    by_building = defaultdict(list)
    for name in sorted(tiles_raw, key=lambda n: (int(tiles_raw[n]['b']), tiles_raw[n]['floor'], tiles_raw[n]['unit'])):
        by_building[tiles_raw[name]['b']].append(name)

    tiles = []
    for b in buildings:
        for seq, name in enumerate(by_building[b], start=1):
            t = tiles_raw[name]
            local, positions = {}, []
            for gi in t['vidx']:
                local[gi] = len(positions)
                positions.append(transform(verts[gi]))
            indices = []
            for f in t['faces']:
                for k in range(1, len(f) - 1):
                    indices += [local[f[0]], local[f[k]], local[f[k + 1]]]
            bb = t['bbox'] = bbox_of(t['vidx'], verts)
            bcx, bcy, bcz = (bb[0]+bb[1])/2 - cx, (bb[2]+bb[3])/2 + Y_SHIFT, (bb[4]+bb[5])/2 - cz
            tiles.append({
                'id': letter[b] + str(seq), 'name': name, 'buildingId': letter[b],
                'floor': t['floor'], 'unit': t['unit'],
                'box': {'x': round(bcx*SCALE,4), 'y': round(bcy*SCALE,4), 'z': round(bcz*SCALE,4),
                        'width': round((bb[1]-bb[0])*SCALE,4), 'height': round((bb[3]-bb[2])*SCALE,4),
                        'depth': round((bb[5]-bb[4])*SCALE,4)},
                'positions': [c for p in positions for c in p],
                'indices': indices
            })
            t['tid'] = letter[b] + str(seq)

    # ---- Physical touch graph: which tiles actually touch ----
    # Two tiles of the SAME solid touch when they share the vertices of a
    # cut plane (Blender split floors and units from one parent solid, so
    # the shared plane's vertices are bit-identical). Tiles of DIFFERENT
    # solids touch when their footprint hulls are within a few centimetres
    # (a party wall) and their heights overlap — in an informal settlement
    # the model cannot know whether two touching structures are one home,
    # so touching is what "connected" honestly means.
    vset = {}
    tile_hull = {}
    tile_yr = {}
    for name, t in tiles_raw.items():
        vset[name] = {tuple(round(c, 3) for c in verts[i]) for i in t['vidx']}
        pts = [(round(verts[i][0], 4), round(verts[i][2], 4)) for i in t['vidx']]
        tile_hull[name] = convex_hull(pts)
        ys = [verts[i][1] for i in t['vidx']]
        tile_yr[name] = (min(ys), max(ys))

    def hull_gap(n1, n2):
        h1, h2 = tile_hull[n1], tile_hull[n2]
        best = float('inf')
        for i in range(len(h1)):
            for j in range(len(h2)):
                best = min(best, seg_dist(h1[i], h1[(i+1) % len(h1)], h2[j], h2[(j+1) % len(h2)]))
        return best

    def tiles_touch(n1, n2):
        if len(vset[n1] & vset[n2]) >= 3:
            return True                       # same solid, shared cut plane
        y1, y2 = tile_yr[n1], tile_yr[n2]
        if min(y1[1], y2[1]) - max(y1[0], y2[0]) < 0.3:
            return False                      # no real height overlap
        return hull_gap(n1, n2) <= 0.10       # party-wall contact

    names_all = sorted(tiles_raw)
    touch = defaultdict(set)
    for i in range(len(names_all)):
        for j in range(i + 1, len(names_all)):
            if tiles_touch(names_all[i], names_all[j]):
                touch[names_all[i]].add(names_all[j])
                touch[names_all[j]].add(names_all[i])

    # ---- Adjacency: within buildings (geometric touch, raw metres) ----
    def overlap(a0, a1, b0, b1): return min(a1, b1) - max(a0, b0)
    def touching(bb1, bb2):
        ox = overlap(bb1[0], bb1[1], bb2[0], bb2[1])
        oy = overlap(bb1[2], bb1[3], bb2[2], bb2[3])
        oz = overlap(bb1[4], bb1[5], bb2[4], bb2[5])
        if -TOUCH_TOL <= ox <= TOUCH_TOL and oy > OVERLAP_MIN and oz > OVERLAP_MIN: return True
        if -TOUCH_TOL <= oy <= TOUCH_TOL and ox > OVERLAP_MIN and oz > OVERLAP_MIN: return True
        if -TOUCH_TOL <= oz <= TOUCH_TOL and ox > OVERLAP_MIN and oy > OVERLAP_MIN: return True
        return False

    adj = defaultdict(set)
    for b in buildings:
        names = by_building[b]
        for i in range(len(names)):
            for j in range(i + 1, len(names)):
                if names[j] in touch[names[i]]:
                    adj[tiles_raw[names[i]]['tid']].add(tiles_raw[names[j]]['tid'])
                    adj[tiles_raw[names[j]]['tid']].add(tiles_raw[names[i]]['tid'])

    # ---- Adjacency: across buildings (footprint hull distance) ----
    hulls = {}
    for b in buildings:
        pts = []
        for n in by_building[b]:
            for gi in tiles_raw[n]['vidx']:
                v = verts[gi]
                pts.append((round(v[0], 4), round(v[2], 4)))
        hulls[b] = convex_hull(pts)

    def horiz_gap(b1, b2):
        h1, h2 = hulls[b1], hulls[b2]
        best = float('inf')
        for i in range(len(h1)):
            for j in range(len(h2)):
                best = min(best, seg_dist(h1[i], h1[(i+1) % len(h1)], h2[j], h2[(j+1) % len(h2)]))
        return best

    pairs, neigh = [], defaultdict(set)
    for i in range(len(buildings)):
        for j in range(i + 1, len(buildings)):
            g = horiz_gap(buildings[i], buildings[j])
            pairs.append((g, buildings[i], buildings[j]))
            if g <= ALLEY_M:
                neigh[buildings[i]].add(buildings[j]); neigh[buildings[j]].add(buildings[i])
    for b in buildings:
        if not neigh[b] and pairs:
            g, other = min((p[0], p[1] if p[2] == b else p[2]) for p in pairs if b in (p[1], p[2]))
            neigh[b].add(other); neigh[other].add(b)
            print(f'  {block_id}: force-linked {letter[b]} -> {letter[other]} at {g:.2f} m')
    for b in buildings:
        for other in neigh[b]:
            for n1 in by_building[b]:
                for n2 in by_building[other]:
                    adj[tiles_raw[n1]['tid']].add(tiles_raw[n2]['tid'])
                    adj[tiles_raw[n2]['tid']].add(tiles_raw[n1]['tid'])

    adjacency = {t['id']: sorted(adj[t['id']]) for t in tiles}
    touch_out = {t['id']: sorted(tiles_raw[n2]['tid'] for n2 in touch[t['name']]) for t in tiles}
    cross_touch = sum(1 for n1 in names_all for n2 in touch[n1]
                      if n1 < n2 and tiles_raw[n1]['b'] != tiles_raw[n2]['b'])

    # ---- Building summaries (scaled, recentred) ----
    bsum = []
    for b in buildings:
        bbs = [tiles_raw[n]['bbox'] for n in by_building[b]]
        bb = (min(x[0] for x in bbs), max(x[1] for x in bbs), min(x[4] for x in bbs), max(x[5] for x in bbs))
        ymax = max(tiles_raw[n]['bbox'][3] for n in by_building[b])
        bsum.append({
            'id': letter[b], 'source': 'building_' + b,
            'tileCount': len(by_building[b]),
            'floors': max(tiles_raw[n]['floor'] for n in by_building[b]),
            'x': round(((bb[0]+bb[1])/2 - cx)*SCALE,4), 'z': round(((bb[2]+bb[3])/2 - cz)*SCALE,4),
            'width': round((bb[1]-bb[0])*SCALE,4), 'depth': round((bb[3]-bb[2])*SCALE,4),
            'top': round((ymax + Y_SHIFT)*SCALE,4)
        })

    terrain_out = {'x': 0.0, 'z': 0.0,
                   'width': round((tb[1]-tb[0])*SCALE,4), 'depth': round((tb[5]-tb[4])*SCALE,4)}

    # ---- Validate ----
    ids = [t['id'] for t in tiles]
    assert len(set(ids)) == len(ids)
    for tid, ns in adjacency.items():
        assert tid not in ns
        assert len(ns) > 0, block_id + ': ' + tid + ' has no neighbours'
        for n in ns: assert tid in adjacency[n]
    for t in tiles:
        assert len(t['indices']) % 3 == 0
        assert max(t['indices']) < len(t['positions']) // 3

    tri = sum(len(t['indices'])//3 for t in tiles)
    print(f'  {block_id}: party-wall tile contacts across buildings: {cross_touch}')
    print(f'{block_id}: {len(tiles)} tiles / {len(buildings)} buildings / {tri} tris'
          f' | terrain {terrain_out["width"]}x{terrain_out["depth"]} units'
          f' | neighbours/building: { {letter[b]: len(neigh[b]) for b in buildings} }')

    return {'id': block_id, 'name': block_name, 'sourceFile': os.path.basename(path),
            'terrain': terrain_out, 'buildings': bsum, 'tiles': tiles,
            'adjacency': adjacency, 'touch': touch_out}


blocks = [build_block(bid, bname, os.path.join(SRC, fname)) for bid, bname, fname in BLOCK_FILES]

header = (
"// GENERATED — do not edit by hand. Sources: the Blender OBJ exports in\n"
"// 'TESI BLENDER/' (Mare_Block.obj + the four quadrant crops). Regenerate\n"
"// with scripts/gen_mare_block.py: it recentres each block on its own\n"
"// terrain, shifts the ground to y=0, scales by 0.3 units/metre, letters\n"
"// buildings A.. per block, numbers tiles floor-major, embeds each tile's\n"
"// real mesh (positions + triangle indices, Y-up), and precomputes\n"
"// adjacency (touching tiles within a building; all tiles of buildings\n"
"// whose footprint hulls are within 4 m; isolated buildings force-linked).\n\n"
)
with open(OUT, 'w') as f:
    f.write(header)
    f.write('export const BLOCKS_DATA = ' + json.dumps(blocks, separators=(',', ':')) + ';\n')
print('wrote', os.path.normpath(OUT), f'({os.path.getsize(OUT)//1024} KB, {len(blocks)} blocks)')
