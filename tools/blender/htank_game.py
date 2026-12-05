"""The realistic Heavy Tank (saved/heavy-tank-realistic/htank_real.blend, built by htank_real.py) cut down for the 3D prototype's
real-time view: tiny parts (bolts, pins, vision blocks) dropped, every other part decimated, joined into three parts (hull, turret,
guns), with ambient occlusion baked per vertex (the ground included, so the tank is darker where it meets it) and each vertex's
paint kind kept so the game can colour the panels in each side's team colour.
python3 -I tools/blender/htank_game.py <htank_real.blend> <out.js>   (needs `pip install bpy`)
Writes R3D_MODELS.htank for r3d/r3d.js: three.js axes (x forward, y up, z right), Blender units (the game scales it to the
voxel hull's length). The turret and guns are relative to the turret's pivot."""
import base64, json, math, random, sys
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=src)
TZ, PIVOT = 6.15, Vector((-2.0, 0.0, 6.15))
KINDS = ['paint', 'paint_light', 'paint_dark', 'track', 'steel', 'gun', 'canvas', 'white', 'redtip']
dg = bpy.context.evaluated_depsgraph_get()
parts = {'hull': [], 'turret': [], 'guns': []}
random.seed(7)

def keep(o, mat, dims):
    if mat not in KINDS: return False   # (ground, glass)
    if mat in ('white', 'redtip'): return True   # the antenna: thin but long
    return max(dims) >= (1.2 if mat in ('steel', 'gun') else 0.9) and sorted(dims)[1] >= 0.35

for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    mat = o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else None
    me = o.evaluated_get(dg).to_mesh()
    vs = [o.matrix_world @ v.co for v in me.vertices]
    if not vs: continue
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    dims = hi - lo
    if not keep(o, mat, dims): continue
    bm = bmesh.new(); bm.from_mesh(me); bm.transform(o.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    n = len(bm.faces)
    # decimate: a bevelled box to about a box, a cylinder to a few sides more than its size needs
    target = 12 if n <= 200 and o.name.startswith(('Cube', 'prism')) else int(16 + 6 * max(dims))
    if n > target:
        tmp = bpy.data.meshes.new('t'); bm.to_mesh(tmp); bm.free()
        ob = bpy.data.objects.new('t', tmp); bpy.context.collection.objects.link(ob)
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = max(0.02, target / n)
        bm = bmesh.new(); bm.from_mesh(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
    c = (lo + hi) / 2
    turret = lo.z >= TZ - 0.35 and math.hypot(c.x - PIVOT.x, c.y) < 10.5
    gun = turret and mat in ('gun', 'steel') and lo.x > 4.4
    tris = [[v.co.copy() for v in f.verts] for f in bm.faces]
    bm.free()
    parts['guns' if gun else 'turret' if turret else 'hull'].append((KINDS.index(mat), tris))

# ambient occlusion from everything kept and the ground (z = 0)
allt = [t for p in parts.values() for _, ts in p for t in ts]
verts, faces = [], []
for t in allt:
    b = len(verts); verts += [tuple(v) for v in t]; faces.append((b, b + 1, b + 2))
verts += [(-200, -200, -0.02), (200, -200, -0.02), (200, 200, -0.02), (-200, 200, -0.02)]
b = len(verts) - 4; faces += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
bvh = BVHTree.FromPolygons(verts, faces)
DIRS = []
for i in range(24):   # a fixed set of directions over the sphere (Fibonacci)
    z = 1 - 2 * (i + 0.5) / 24; r = math.sqrt(1 - z * z); a = i * 2.39996
    DIRS.append(Vector((r * math.cos(a), r * math.sin(a), z)))

def ao(p, nrm):
    hits = n = 0
    for d in DIRS:
        k = d.dot(nrm)
        if k <= 0.05: continue
        n += k
        if bvh.ray_cast(p + nrm * 0.06, d, 5.0)[0] is not None: hits += k
    return 1 - hits / max(n, 1e-6)

res = {'pivot': [PIVOT.x, PIVOT.z, -PIVOT.y], 'kinds': KINDS, 'parts': {}}
tot = 0
for name, lst in parts.items():
    org = PIVOT if name != 'hull' else Vector((0, 0, 0))
    P, M, A = [], [], []
    for kind, ts in lst:
        for t in ts:
            nrm = (t[1] - t[0]).cross(t[2] - t[0])
            if nrm.length < 1e-9: continue
            nrm.normalize()
            for v in t:
                q = v - org
                P += [round(q.x * 100), round(q.z * 100), round(-q.y * 100)]   # three.js: x forward, y up, z = -Blender y
                M.append(kind); A.append(max(0, min(255, round(ao(v, nrm) * 255))))
    tot += len(M) // 3
    b64 = lambda a, t: base64.b64encode(bytes(memoryview(__import__('array').array(t, a)))).decode()
    res['parts'][name] = {'p': b64(P, 'h'), 'm': b64(M, 'B'), 'ao': b64(A, 'B'), 'tris': len(M) // 3}
with open(out, 'w') as f:
    f.write('// The Heavy Tank from Blender for the 3D prototype (tools/blender/htank_game.py; original Red Horizon art). Generated: do not edit.\n')
    f.write('window.R3D_MODELS = window.R3D_MODELS || {};\nR3D_MODELS.htank = ' + json.dumps(res, separators=(',', ':')) + ';\n')
print('triangles', tot, {k: v['tris'] for k, v in res['parts'].items()})
