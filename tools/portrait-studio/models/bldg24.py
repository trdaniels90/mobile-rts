"""Portrait studio, Phase 2.4: the Priority 1 structures (Ore Refineries, Tesla Coil, Flame Tower, AA Gun, Rocket Emplacement).

Offline only, for HUD portraits: nothing here changes a battlefield asset. Each structure starts from the game's own Blender
model, read-only:
  - the saved .blend (tools/blender/saved/refinery/*.blend, tools/blender/rebels/rocketemp_*.blend), appended by studio.py or
    here;
  - or, where the repository keeps only the generator script (tools/blender/tesla.py, ftur.py, aagun.py), the script run as it
    is into a scratch folder (it writes its .blend and .js there, never into the repository), and that .blend appended.
Then the weathered finish of buildings.make_mat, and detail placed on the model's own coordinates (the voxel grid: one unit a
voxel, 24 to a cell), as the corrected Soviet Power Plant and Rebel Vehicle Works got theirs.

The view: these portraits show the side the battlefield shows. The game draws the +x (east) face on the right and the +y (south)
face on the left; the studio's building camera (az -45) sees +x and -y, a mirror image. So each structure here is mirrored in y
(the root's y scale -1) and the game's layout comes out as the game draws it: the Refineries' docks, the Tesla Coil's vent and
lamps face the viewer. All coordinates below are the model's own, before the mirror.
"""
import math, os, sys, subprocess, tempfile, random
import bpy, bmesh
from mathutils import Vector, Matrix
import buildings as B
from buildings import Kit, make_mat, kind_of, lin, hazard_rgba, star_rgba, plate_rgba

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
PAL = {'allies': {'main': '#5b7fb0', 'light': '#97b4da', 'dark': '#36547c', 'deep': '#1d2f48'},
       'soviets': {'main': '#ad3128', 'light': '#dd6c5c', 'dark': '#781d18', 'deep': '#45100c'},
       'rebels': {'main': '#4e8580', 'light': '#7fb2ab', 'dark': '#2f5a56', 'deep': '#183230'}}


def mirror(root):
    root.scale = (1.0, -1.0, 1.0)


def generate(script):
    """Run a game model generator (tools/blender/<script>.py) as it is, into a scratch folder; return that folder."""
    out = tempfile.mkdtemp(prefix='rh_gen_')
    subprocess.run([sys.executable, '-I', os.path.join(REPO, 'tools', 'blender', script + '.py'), out], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return out


def load(K, path, at=(0, 0, 0), turn=0.0, tilt=None, hide=(), kinds=None, faction=None, bevel=0.12, keep=None):
    """Append a .blend's meshes under K.parent at `at`, turned `turn` about z; the studio's structure finish (team colours
    from the Allied placeholders to the faction's). kinds: name -> material kind, over buildings.kind_of. Returns the objects."""
    faction = faction or K.faction; kinds = kinds or {}
    team = {PAL['allies'][k]: PAL[faction][k] for k in PAL['allies']}
    with bpy.data.libraries.load(path, link=False) as (src, dst): dst.objects = src.objects
    piv = bpy.data.objects.new('piv', None); bpy.context.scene.collection.objects.link(piv); piv.parent = K.parent
    piv.location = at; piv.rotation_euler = (0, 0, turn)
    out = []
    for o in dst.objects:
        if o is None or o.type != 'MESH': continue
        n = o.name.split('.')[0]
        if n in hide or (keep and n not in keep): continue
        bpy.context.scene.collection.objects.link(o); o.parent = piv
        if o.data.materials:
            src_m = o.data.materials[0]; c = tuple(src_m.diffuse_color[:3]); h = '#%02x%02x%02x' % tuple(round(v * 255) for v in c)
            is_team = h in team; col = lin(team[h]) if is_team else tuple(v ** 2.2 for v in c)
            kind = kinds.get(n) or kind_of(n)
            if is_team and kind in ('wall', 'metal'): kind = 'paint'
            key = (h, kind, n if kind == 'lamp' else '')
            if key not in K.mats: K.mats[key] = make_mat(col, n, kind, is_team=is_team)
            o.data.materials[0] = K.mats[key]
        if bevel:
            b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.use_clamp_overlap = True
        out.append(o)
    K.objs += out
    return out


# ---- small parts ------------------------------------------------------------------------------------------------------
def ring_pts(c, r, n, a0=0.0):
    return [(c[0] + r * math.cos(a0 + 2 * math.pi * k / n), c[1] + r * math.sin(a0 + 2 * math.pi * k / n)) for k in range(n)]


def railing(K, pts, z, m, h=1.6, post=0.12, step=2.2, closed=False):
    """A guard rail along a polyline at deck height z: posts, a top rail and a knee rail."""
    seq = list(pts) + ([pts[0]] if closed else [])
    for a, b in zip(seq, seq[1:]):
        a3, b3 = Vector((a[0], a[1], z)), Vector((b[0], b[1], z))
        for hh in (h, h * 0.5): K.rod(a3 + Vector((0, 0, hh)), b3 + Vector((0, 0, hh)), post * 0.8, m)
        n = max(1, round((b3 - a3).length / step))
        for k in range(n + (0 if closed else 1)):
            p = a3 + (b3 - a3) * (k / n); K.rod(p, p + Vector((0, 0, h)), post, m)


def ladder(K, p0, p1, m, w=1.0, rung=0.7, normal=(1, 0, 0), cage=False):
    """A steel ladder from p0 to p1 (bottom, top), its rails w apart across `normal`."""
    p0, p1 = Vector(p0), Vector(p1); nrm = Vector(normal).normalized(); side = Vector((0, 0, 1)).cross(nrm).normalized()
    for s in (-1, 1): K.rod(p0 + side * w / 2 * s, p1 + side * w / 2 * s, 0.09, m)
    L = (p1 - p0).length; n = max(1, int(L / rung))
    for k in range(1, n):
        p = p0 + (p1 - p0) * (k / n); K.rod(p - side * w / 2, p + side * w / 2, 0.06, m)
    if cage:
        for k in range(int(L / 2.4)):
            z = p0 + (p1 - p0) * ((k + 1.5) * 2.4 / L)
            if (z - p0).length > L - 0.5 or (z - p0).length < 2.5: continue
            pts = [z + side * w / 2 + nrm * 0.0, z + side * 0.75 + nrm * 0.8, z + nrm * 1.1, z - side * 0.75 + nrm * 0.8, z - side * w / 2]
            for a, b in zip(pts, pts[1:]): K.rod(a, b, 0.05, m)
        for s in (-0.7, 0.0, 0.7):
            off = side * s + nrm * (1.1 if s == 0 else 0.8)
            K.rod(p0 + (p1 - p0) * (2.5 / L) + off, p1 + off, 0.045, m)


def lampbox(K, c, normal, dark, lamp, s=1.0):
    """A wall flood lamp: bracket, hooded housing, lit lens, facing `normal` (x or y)."""
    n = Vector(normal); c = Vector(c)
    K.box(tuple(c + n * 0.3 * s), (0.4 * s + abs(n.x) * 0.4 * s, 0.4 * s + abs(n.y) * 0.4 * s, 0.35 * s), dark, bevel=0.03)
    K.box(tuple(c + n * 0.9 * s + Vector((0, 0, -0.1 * s))), (0.9 * s if n.x == 0 else 0.5 * s, 0.9 * s if n.y == 0 else 0.5 * s, 0.55 * s), dark, bevel=0.05)
    K.box(tuple(c + n * 0.9 * s + Vector((0, 0, -0.42 * s))), (0.75 * s if n.x == 0 else 0.4 * s, 0.75 * s if n.y == 0 else 0.4 * s, 0.1 * s), lamp, bevel=0.0)


def drum(K, c, m, band, r=0.9, h=2.6, lid=None):
    x, y, z = c
    K.cyl((x, y, z + h / 2), r, h, m, 'Z', seg=20)
    for dz in (h * 0.3, h * 0.7): K.cyl((x, y, z + dz), r + 0.06, 0.12, band, 'Z', seg=20, bevel=0)
    K.cyl((x, y, z + h + 0.02), r * 0.92, 0.06, lid or band, 'Z', seg=20, bevel=0)
    K.cyl((x + r * 0.45, y, z + h + 0.08), 0.16, 0.12, band, 'Z', seg=8, bevel=0)


def sandbag(K, c, rz, m, l=2.0, w=1.15, h=0.75):
    """One sandbag: a soft, slightly bellied block (a bevelled box, rounded hard)."""
    o = K.box(c, (l, w, h), m, rz=rz, bevel=0.0)
    bv = o.modifiers.new('round', 'BEVEL'); bv.width = min(w, h) * 0.42; bv.segments = 3; bv.limit_method = 'NONE'; bv.use_clamp_overlap = True
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o


def sandbag_ring(K, pts, z0, layers, m, m2, l=2.0, w=1.15, h=0.75, gap=0.08, seed=1, skip=None):
    """Courses of sandbags along a polyline (staggered by half a bag each course)."""
    rnd = random.Random(seed)
    for layer in range(layers):
        for a, b in zip(pts, pts[1:]):
            a, b = Vector((*a, 0)), Vector((*b, 0)); d = b - a; L = d.length; u = d / L; rz = math.atan2(u.y, u.x)
            n = max(1, int(L / (l + gap))); off = (layer % 2) * 0.5
            for k in range(n):
                t = (k + 0.5 + off) / n
                if t > 1.0: continue
                p = a + d * t
                if skip and skip(p.x, p.y, layer): continue
                sandbag(K, (p.x + rnd.uniform(-0.08, 0.08), p.y + rnd.uniform(-0.08, 0.08), z0 + h * 0.5 + layer * (h * 0.92)),
                        rz + rnd.uniform(-0.08, 0.08), m if rnd.random() > 0.3 else m2, l * rnd.uniform(0.92, 1.04), w, h)


def bolt_row(K, p0, p1, n, m, r=0.14, axis='Y', l=0.18):
    p0, p1 = Vector(p0), Vector(p1)
    for k in range(n):
        p = p0 + (p1 - p0) * (k / max(1, n - 1)); K.cyl(tuple(p), r, l, m, axis, seg=6, bevel=0)


def cable(K, pts, r, m, sag=0.6, n=10):
    """A hanging cable through pts (each span sags)."""
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b); prev = a
        for k in range(1, n + 1):
            t = k / n; p = a.lerp(b, t) - Vector((0, 0, sag * 4 * t * (1 - t)))
            K.rod(prev, p, r, m, seg=6); prev = p


def pipe_run(K, pts, r, m, flange=None, elbow=True):
    for a, b in zip(pts, pts[1:]): K.rod(a, b, r, m, seg=14)
    if elbow:
        for p in pts[1:-1]:
            bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=r * 1.02, matrix=Matrix.Translation(Vector(p)))
            for f in bm.faces: f.smooth = True
            K._obj(bm, 'elbow', m, bevel=0)
    if flange:
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b); d = (b - a); L = d.length
            for t in (0.12, 0.88):
                if L < 3: continue
                p = a + d * t; F = Matrix.Translation(p) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
                K.cyl((0, 0, 0), r * 1.35, 0.25, flange, 'Z', seg=14, F=F, bevel=0)


def stripes(K, c, size, rz, yel, blk, n=6, axis='X'):
    """Painted hazard stripes (yellow and black bands, diagonal) on a flat strip lying on the ground or a face."""
    x, y, z = c; L = size[0]
    for k in range(n):
        t = -L / 2 + (k + 0.5) * L / n
        K.box((x + t * math.cos(rz), y + t * math.sin(rz), z), (L / n * 1.001, size[1], size[2]), yel if k % 2 == 0 else blk, rz=rz, bevel=0)


def net_rgba(n=256, seed=5):
    """Camouflage netting: a coarse mesh of knotted cord with tufts of scrim in drab greens and browns (alpha: the gaps)."""
    from PIL import Image, ImageDraw, ImageFilter
    rnd = random.Random(seed); im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cols = ['#4c5434', '#5c5c3c', '#6a5c44', '#40472c', '#736a4c', '#353c26']
    step = n / 16
    for k in range(17):
        d.line([(0, k * step), (n, k * step + rnd.uniform(-3, 3))], fill='#3a3a2a', width=2)
        d.line([(k * step, 0), (k * step + rnd.uniform(-3, 3), n)], fill='#3a3a2a', width=2)
    for _ in range(260):
        x, y = rnd.uniform(0, n), rnd.uniform(0, n); r = rnd.uniform(4, 13); c = rnd.choice(cols)
        d.polygon([(x + r * math.cos(a) * rnd.uniform(0.5, 1.2), y + r * math.sin(a) * rnd.uniform(0.5, 1.2)) for a in [i * math.pi / 3.5 for i in range(7)]], fill=c)
    return im


def net_mat(name, img_rgba):
    w, h = img_rgba.size; img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels = [v / 255 for p in img_rgba.transpose(1).getdata() for v in p]
    m = bpy.data.materials.new(name); m.use_nodes = True; m.blend_method = 'HASHED'
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = img
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (3.0, 3.0, 1.0)
    L.new(tc.outputs['UV'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], t.inputs['Vector'])
    L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Alpha'], b.inputs['Alpha']); b.inputs['Roughness'].default_value = 0.95
    return m


def sheet(K, pts_grid, m, name='sheet'):
    """A surface through a grid of points (rows of columns), with UVs, smooth."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new(); R, C = len(pts_grid), len(pts_grid[0])
    vs = [[bm.verts.new(p) for p in row] for row in pts_grid]
    for i in range(R - 1):
        for j in range(C - 1):
            f = bm.faces.new((vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j])); f.smooth = True
            for lp, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): lp[uv].uv = (b / (C - 1), a / (R - 1))
    return K._obj(bm, name, m, bevel=0)




def named(objs, *names):
    return [o for o in objs if o.name.split('.')[0] in names]


def hide(objs, *names):
    for o in named(objs, *names): o.hide_render = True


def restyle(objs, m, *names):
    for o in named(objs, *names): o.data.materials[0] = m


def brick(m, scale=1.0, mortar='#6d655a'):
    """Brick courses over a make_mat material: a Brick texture on the position seen across the view (u = (x - y) / sqrt 2,
    v = z), multiplied into the base colour and pressed into the bump."""
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    src = b.inputs['Base Color'].links[0].from_socket
    geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
    u = N.new('ShaderNodeMath'); u.operation = 'SUBTRACT'; L.new(sep.outputs['X'], u.inputs[0]); L.new(sep.outputs['Y'], u.inputs[1])
    u2 = N.new('ShaderNodeMath'); u2.operation = 'MULTIPLY'; L.new(u.outputs[0], u2.inputs[0]); u2.inputs[1].default_value = 0.7071
    cmb = N.new('ShaderNodeCombineXYZ'); L.new(u2.outputs[0], cmb.inputs['X']); L.new(sep.outputs['Z'], cmb.inputs['Y'])
    bt = N.new('ShaderNodeTexBrick'); bt.inputs['Scale'].default_value = 0.42 * scale; bt.inputs['Mortar Size'].default_value = 0.035
    bt.inputs['Brick Width'].default_value = 1.0; bt.inputs['Row Height'].default_value = 0.42; bt.offset = 0.5
    bt.inputs['Color1'].default_value = (1, 1, 1, 1); bt.inputs['Color2'].default_value = (0.78, 0.74, 0.72, 1)
    bt.inputs['Mortar'].default_value = (*lin(mortar), 1); L.new(cmb.outputs[0], bt.inputs['Vector'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    L.new(src, mx.inputs['A']); L.new(bt.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], b.inputs['Base Color'])
    bump = b.inputs['Normal'].links[0].from_node
    hb = N.new('ShaderNodeMath'); hb.operation = 'MULTIPLY'; L.new(bt.outputs['Fac'], hb.inputs[0]); hb.inputs[1].default_value = -0.6
    L.new(hb.outputs[0], bump.inputs['Height']); bump.inputs['Strength'].default_value = 0.3; bump.inputs['Distance'].default_value = 0.08
    return m


def glow(m, col, strength):
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*lin(col), 1); b.inputs['Emission Strength'].default_value = strength
    return m


def sphere(K, c, r, m, seg=48, rings=24, scale=(1, 1, 1), name='sph', bevel=0):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r,
                                                matrix=Matrix.Translation(Vector(c)) @ Matrix.Diagonal((*scale, 1)))
    for f in bm.faces: f.smooth = True
    return K._obj(bm, name, m, bevel=bevel)


def torus(K, c, R, r, m, seg=64, rseg=14, name='torus', F=None):
    bm = bmesh.new(); loops = []
    for i in range(seg):
        a = 2 * math.pi * i / seg; ca, sa = math.cos(a), math.sin(a)
        loops.append([bm.verts.new((c[0] + (R + r * math.cos(b)) * ca, c[1] + (R + r * math.cos(b)) * sa, c[2] + r * math.sin(b)))
                      for b in [2 * math.pi * j / rseg for j in range(rseg)]])
    for i in range(seg):
        A, Bq = loops[i], loops[(i + 1) % seg]
        for j in range(rseg): f = bm.faces.new((A[j], Bq[j], Bq[(j + 1) % rseg], A[(j + 1) % rseg])); f.smooth = True
    if F is not None: bmesh.ops.transform(bm, matrix=F, verts=bm.verts)
    return K._obj(bm, name, m, bevel=0)


def heap(K, c, rx, ry, h, m, seed=1, chunks=None, nchunk=40, rough=0.07):
    """An ore heap: a lumpy mound (a displaced half sphere) with loose chunks of ore over it and round its foot."""
    rnd = random.Random(seed); bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co; z = max(z, -0.02)
        n = 1 + rough * (math.sin(x * 5.1 + seed) * math.sin(y * 4.3 + seed) + 0.5 * math.sin(x * 9.7 - y * 8.1 + z * 6.0) + 0.3 * math.sin(x * 17.0 + y * 15.0))
        zz = max(0.0, z) ** 0.85
        v.co = Vector((c[0] + x * rx * n, c[1] + y * ry * n, c[2] + zz * h * n - 0.3))
    for f in bm.faces: f.smooth = True
    K._obj(bm, 'heap', m, bevel=0)
    for k in range(nchunk):
        a = rnd.uniform(0, 2 * math.pi); t = math.sqrt(rnd.uniform(0.05, 1.05))
        x, y = c[0] + math.cos(a) * rx * t, c[1] + math.sin(a) * ry * t
        z = c[2] + h * max(0.0, 1 - t * t) ** 0.5 - 0.15
        rock(K, (x, y, z), rnd.uniform(0.3, 0.8), chunks or m, rnd)


def rock(K, c, r, m, rnd):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * rnd.uniform(0.7, 1.3), v.co.y * rnd.uniform(0.7, 1.3), v.co.z * rnd.uniform(0.5, 0.9)))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(rnd.uniform(0, 6.3), 3, 'Z'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(c))
    return K._obj(bm, 'rock', m, bevel=0)


def ore_mat(K, key='ore', col='#b08424'):
    """Ore: gold-ochre rock with glints (metallic flecks)."""
    m = K.mat(key, col, 'ground')
    b = m.node_tree.nodes['Principled BSDF']; N = m.node_tree.nodes; L = m.node_tree.links
    vo = N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 2.2
    geo = N.new('ShaderNodeNewGeometry'); L.new(geo.outputs['Position'], vo.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.08; mr.inputs['From Max'].default_value = 0.0
    mr.inputs['To Min'].default_value = 0.0; mr.inputs['To Max'].default_value = 0.85; L.new(vo.outputs['Distance'], mr.inputs['Value'])
    L.new(mr.outputs['Result'], b.inputs['Metallic'])
    b.inputs['Roughness'].links and L.remove(b.inputs['Roughness'].links[0]); b.inputs['Roughness'].default_value = 0.55
    return m


def common_mats(K):
    M = type('M', (), {})()
    M.steel = K.mat('c_steel', '#5d625c', 'metal'); M.dark = K.mat('c_dark', '#2e302c', 'metal'); M.galv = K.mat('c_galv', '#8a8f8c', 'metal')
    M.conc = K.mat('c_conc', '#8a857a', 'ground'); M.lamp = K.mat('c_lamp', '#ffd590', 'lamp'); M.yel = K.mat('c_yel', '#c9a232', 'paint')
    M.blk = K.mat('c_blk', '#1c1c1a', 'paint'); M.rub = K.mat('c_rub', '#1d1d1c', 'rubber'); M.wood = K.mat('c_wood', '#6a4a2c', 'wood')
    M.olive = K.mat('c_olive', '#56603b', 'paint'); M.red = K.mat('c_red', '#8f2a20', 'paint'); M.copper = K.mat('c_copper', '#b4692a', 'metal')
    M.ins = K.mat('c_ins', '#d8d2c2', 'paint'); M.avn = K.mat('c_avn', '#ff3020', 'lamp'); M.glass = K.mat('c_glass', '#35505f', 'glass')
    M.rust = K.mat('c_rust', '#6b3a1c', 'metal'); M.sand = K.mat('c_sand', '#a08a5e', 'cloth'); M.sand2 = K.mat('c_sand2', '#8a744c', 'cloth')
    M.green = K.mat('c_green', '#4a5544', 'paint'); M.brass = K.mat('c_brass', '#9a7a3a', 'metal')
    return M


# ---- Allied Ore Refinery (refinery_allies.blend): the pad 72 x 48. The sandstone hall x 2.5..45.5, y 20..44, 13 high, a brick
# plinth, the blue gabled roof to 21.5 with a glazed lantern; the front (+y) has four windows, the truck bay x 29.5..42.5 under a
# canopy and the striped dock apron; the riveted water tower at (13, 10) on four legs to 22, its tank to 28.5; four concrete
# silos at x 54 / 63, y 31 / 40 (r 4.5, 24 high) under a headhouse, a conveyor gallery from the hall (x 44..51, z 19..27.6);
# drums at x 66..71, y 20..26; the flagpole at (4, 46.5); rails at y 47 / 49.
def detail_refinery_allies(root, objs):
    mirror(root); K = Kit(root, 'allies'); M = common_mats(K)
    blue = K.mat('ra_blue', '#5b7fb0', 'paint', is_team=True); bdark = K.mat('ra_bdark', '#36547c', 'paint', is_team=True)
    sandw = K.mat('ra_sandw', '#cbbf9c', 'wall'); white = K.mat('ra_white', '#d9d6cc', 'paint')
    roof = make_mat(lin('#5b7fb0'), 'ra_roof', 'paint', is_team=True, corrugate='X'); restyle(objs, roof, 'gable')
    restyle(objs, brick(K.mat('ra_brick', '#8a5a40', 'wall'), 1.4), 'brick_plinth')
    hide(objs, 'wt_ladder', 'silo_dome')
    for (x, y) in ((54, 40), (63, 40)): sphere(K, (x, y, 24.0), 4.5, K.mat('ra_dome', '#cfc9b8', 'wall'), seg=48, rings=24, scale=(1, 1, 2.6 / 4.5), name='silo_dome')   # (smooth)
    # roof: a gutter along the front eave with downpipes at the pilasters, ridge vents
    K.cyl((24.0, 45.4, 12.9), 0.35, 46.0, M.galv, 'X', seg=12)
    for x in (2.2, 16.2, 45.6):
        K.rod((x, 45.4, 12.9), (x, 45.4, 1.2), 0.28, M.galv); K.box((x, 45.4, 1.3), (0.8, 0.8, 0.4), M.galv, bevel=0.05)
    for x in range(4, 46, 6): K.box((x, 45.0, 13.0), (0.25, 0.9, 0.25), M.dark, bevel=0)   # rafter ends under the eave
    # front: lamps over the bay and the windows, a man door with a step and a canopy, a hazard sign by the bay, a fire point
    for x in (30.0, 42.0): lampbox(K, (x, 44.4, 10.6), (0, 1, 0), M.dark, M.lamp)
    for x in (9.6, 20.0): lampbox(K, (x, 44.4, 11.4), (0, 1, 0), M.dark, M.lamp, 0.8)
    K.box((26.2, 44.45, 4.1), (2.4, 0.3, 6.2), bdark); K.box((26.2, 44.6, 7.4), (3.2, 0.5, 0.35), M.dark)
    K.cyl((27.1, 44.75, 4.0), 0.12, 0.3, M.brass, 'Y', seg=8, bevel=0)
    K.box((26.2, 45.6, 1.35), (3.4, 2.2, 0.7), M.conc); K.box((26.2, 45.6, 7.9), (3.4, 2.4, 0.18), M.dark, ry=0.0)
    K.decal(hazard_rgba(), 'ra_hazard', (28.3, 44.62, 6.6), (0, 1, 0), 1.4)
    K.box((44.0, 45.3, 2.6), (1.2, 0.5, 2.6), M.red); K.cyl((44.0, 45.7, 2.4), 0.35, 1.8, M.red, 'Z', seg=12)
    # the bay: guide posts with yellow-black bands, wheel stops on the apron, tyre-worn concrete
    for x in (28.4, 43.6):
        K.cyl((x, 45.6, 2.6), 0.45, 3.2, M.yel, 'Z', seg=14)
        for z in (1.8, 3.1): K.cyl((x, 45.6, z), 0.47, 0.45, M.blk, 'Z', seg=14, bevel=0)
    for x in (32.5, 39.5): K.box((x, 46.8, 1.25), (1.6, 0.5, 0.5), M.yel)
    # the rails: sleepers and a buffer stop
    for x in range(10, 31, 2): K.box((x, 48.1, 1.05), (0.7, 4.2, 0.3), M.wood, bevel=0.03)
    K.box((9.3, 48.1, 2.2), (1.0, 3.8, 1.6), M.dark); K.box((9.9, 48.1, 2.4), (0.4, 3.4, 0.6), M.yel)
    # the water tower: a walkway railing, a proper ladder up a leg, an overflow pipe, the Allied star on the band
    railing(K, ring_pts((13, 10), 6.75, 24), 22.2, M.dark, h=1.5, step=10, closed=True)
    ladder(K, (13.0, 16.6, 1.0), (13.0, 16.6, 22.2), M.dark, w=1.0, normal=(0, 1, 0), cage=True)
    K.rod((18.0, 13.5, 22.0), (18.0, 13.5, 1.2), 0.3, M.galv)
    from markings24 import star_white
    K.decal(star_white(), 'ra_star', (13 + 6.85 * math.cos(0.9), 10 + 6.85 * math.sin(0.9), 26.0), (math.cos(0.9), math.sin(0.9), 0), 3.0)
    # the silos: a caged ladder up the corner silo, a railed catwalk round the headhouse, spouts and a loading chute,
    # bolted inspection hatches
    a = 0.55; u = Vector((math.cos(a), math.sin(a), 0))
    ladder(K, tuple(Vector((63, 40, 1.0)) + u * 4.75), tuple(Vector((63, 40, 24.6)) + u * 4.75), M.dark, w=1.0, normal=tuple(u), cage=True)
    railing(K, [(49.0, 26.9), (68.6, 26.9), (68.6, 44.8), (49.0, 44.8)], 24.2, M.yel, h=1.4, step=3.2)
    for (x, y) in ((54, 31), (63, 31), (54, 40), (63, 40)): K.cyl((x, y, 24.15), 4.6, 0.3, M.steel, 'Z', seg=32, bevel=0)
    K.box((58.5, 35.6, 24.15), (19.6, 18.4, 0.25), M.steel, bevel=0)   # the deck over the silos
    for (x, y, aa) in ((54, 40, 1.9), (63, 31, 0.1), (63, 40, 0.8)):
        p = Vector((x + 4.55 * math.cos(aa), y + 4.55 * math.sin(aa), 4.0))
        K.box(tuple(p), (1.6, 1.6, 2.2), M.galv, rz=aa, bevel=0.05)
        for dz in (-0.8, 0.8): K.cyl(tuple(p + Vector((0, 0, dz))), 0.1, 0.25, M.dark, 'Z', seg=6, bevel=0)
    pipe_run(K, [(58.5, 44.0, 6.0), (58.5, 46.4, 6.0), (58.5, 46.4, 3.4)], 0.55, M.galv, flange=M.dark)
    K.cyl((58.5, 46.4, 3.0), 0.9, 0.9, M.dark, 'Z', seg=14, r2=0.55)
    # the gallery: a truss down its seen side, a pipe bridge under it from the hall to the silos with flanges
    g = [o for o in objs if o.name.startswith('gallery') and not o.name.startswith('gallery_leg')]
    for k in range(4):
        x0 = 45.0 + k * 1.5; K.rod((x0, 35.2, 19.3), (x0 + 1.5, 35.2, 21.4), 0.12, M.dark)
    pipe_run(K, [(45.6, 36.5, 9.0), (49.5, 36.5, 9.0), (49.5, 37.3, 9.0)], 0.6, M.galv, flange=M.dark)
    pipe_run(K, [(45.6, 38.2, 7.2), (49.6, 38.2, 7.2)], 0.45, bdark, flange=M.dark)
    for x in (47.5,): K.box((x, 37.3, 4.0), (0.5, 3.4, 6.4), M.dark)
    # electrical: a cabinet bank by the silos, a cable tray up the hall's end wall, a transformer box
    for k in range(3): K.box((47.2 + k * 1.5, 46.0, 2.4), (1.3, 1.4, 2.8), M.green if k != 1 else K.mat('ra_grey', '#6d726c', 'paint'))
    K.decal(hazard_rgba(), 'ra_haz2', (48.7, 46.72, 3.0), (0, 1, 0), 0.9)
    K.box((45.75, 40.0, 7.0), (0.25, 0.8, 11.0), M.dark, bevel=0)
    # stores by the drums: a pallet of sacks, a gas-cylinder cage, more drums, a fork pallet
    for (x, y) in ((69.0, 30.0), (70.4, 32.0), (68.6, 32.4)): drum(K, (x, y, 1.0), K.mat('ra_drum', '#3d5a74', 'paint'), M.dark, r=0.85, h=2.5)
    K.box((69.8, 37.5, 1.2), (3.2, 3.2, 0.35), M.wood)
    for i in range(3):
        for j in range(2): K.box((68.9 + i * 0.95, 36.8 + j * 1.4, 1.75), (0.85, 1.3, 0.7), M.sand, bevel=0.25)
    for k in range(4): K.cyl((66.2 + k * 0.75, 46.0, 2.8), 0.32, 3.4, M.green if k % 2 else M.galv, 'Z', seg=10)
    for x in (65.6, 69.0):
        for z in (1.5, 4.0): K.rod((x, 45.4, z), (x, 46.6, z), 0.06, M.dark)
    K.box((67.3, 45.4, 2.8), (3.6, 0.08, 3.4), M.dark, bevel=0)
    # the ore bunker behind the silos: three concrete walls round a heap of ore, a hopper grate in front of it
    for (c, sz) in (((61.0, 3.2, 2.6), (18.0, 1.4, 3.2)), ((52.6, 11.0, 2.6), (1.4, 14.4, 3.2)), ((69.4, 11.0, 2.6), (1.4, 14.4, 3.2))):
        K.box(c, sz, M.conc, bevel=0.15)
    ore = ore_mat(K, 'ra_ore'); dirt = K.mat('ra_oredirt', '#6e5428', 'ground')
    heap(K, (61.0, 10.0, 1.0), 6.8, 5.6, 3.8, dirt, seed=11, chunks=ore, nchunk=70)
    for k in range(7): K.box((56.5 + k * 1.5, 20.6, 1.08), (0.3, 3.2, 0.16), M.dark, bevel=0)
    K.box((61.0, 20.6, 1.02), (10.8, 3.6, 0.06), M.blk, bevel=0)
    # the pad: expansion joints in the concrete, a painted walkway line along the front
    for x in range(12, 72, 12): K.box((x, 24.0, 1.01), (0.18, 48.0, 0.04), M.dark, bevel=0)
    K.box((15.0, 46.5, 1.02), (22.0, 0.35, 0.04), M.yel, bevel=0)
    # the flagpole: halyard and a cleat, a foot block
    K.rod((4.3, 46.5, 2.5), (4.3, 46.5, 25.6), 0.03, M.ins); K.box((4.0, 46.5, 1.5), (1.6, 1.6, 1.0), M.conc)
    return K.objs


def banner_rgba(n=256, red='#9e2a20', edge='#d9b25a'):
    """A hanging red banner: a gold edge and the gold star high on it (no text), the foot cut in a swallowtail."""
    from PIL import Image, ImageDraw
    w = n // 2; im = Image.new('RGBA', (w, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.polygon([(0, 0), (w, 0), (w, n), (w / 2, n * 0.9), (0, n)], fill=edge)
    d.polygon([(w * 0.07, 0), (w * 0.93, 0), (w * 0.93, n * 0.97), (w / 2, n * 0.87), (w * 0.07, n * 0.97)], fill=red)
    st = star_rgba(w // 2, red=edge, edge=edge); im.paste(st, (w // 4, round(n * 0.12)), st); return im


# ---- Soviet Ore Refinery (refinery_soviets.blend): the pad 72 x 48. The concrete smelter hall x 2..46, y 12..44, 15 high, with
# buttresses, four sawtooth roof bays (steel slopes facing +y, glass facing -y); the front (+y) has three lit furnace slits
# (x 16.5..28.5), the bay x 29.5..42.5 under a canopy, the striped apron; the brick chimneys at (54, 12) r 5 to 50 and (66, 14)
# r 4 to 42; the flare stack at (5, 6) to 52; the ore heap at (64, 36); the crusher (62, 28) and the conveyor up to the roof.
def detail_refinery_soviets(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = common_mats(K)
    red = K.mat('rs_red', '#ad3128', 'paint', is_team=True); rdark = K.mat('rs_rdark', '#781d18', 'paint', is_team=True)
    hide(objs, 'heap', 'heap2', 'flare_flame', 'flare_core')
    sphere(K, (5, 6, 53.6), 1.0, glow(K.mat('rs_flame', '#ff8a2a', 'lamp'), '#ff8a2a', 3.0), seg=32, rings=16, scale=(2.2, 2.2, 3.4), name='flare_flame')
    sphere(K, (5, 6, 55.4), 1.0, glow(K.mat('rs_flamec', '#ffe08a', 'lamp'), '#ffe08a', 4.0), seg=24, rings=12, scale=(1.1, 1.1, 1.8), name='flare_core')
    restyle(objs, make_mat(lin('#67645b'), 'rs_tooth', 'metal', corrugate='X'), 'tooth')
    restyle(objs, make_mat(lin('#7d786d'), 'rs_hall', 'wall', k_age=1.6), 'hall')
    for n, h in (('chim1', 50), ('chim2', 42)):
        restyle(objs, brick(make_mat(lin('#8b4535'), 'rs_' + n, 'wall', k_age=1.5, soot=(h - 14, h + 0.5)), 1.0), n)
    # the ore: a heap of ochre rock with loose chunks, a few spilled at the conveyor's foot
    ore = ore_mat(K); dirt = K.mat('rs_oredirt', '#6e5428', 'ground')
    heap(K, (64.5, 37.5, 1.0), 8.4, 6.6, 6.2, dirt, seed=3, chunks=ore, nchunk=110)
    heap(K, (58.0, 41.5, 1.0), 4.2, 3.4, 3.0, dirt, seed=7, chunks=ore, nchunk=30)
    rnd = random.Random(5)
    for k in range(14): rock(K, (rnd.uniform(52, 70), rnd.uniform(28, 47), 1.1), rnd.uniform(0.3, 0.6), ore, rnd)
    # the crusher: a feed hopper on top, a motor with a belt guard, a jaw housing bolted up
    K.box((62.0, 28.0, 9.5), (7.0, 7.0, 3.0), M.steel, bevel=0.08)
    K.cyl((0, 0, 0), 3.0, 2.6, M.dark, 'Z', seg=4, r2=4.6, F=Matrix.Translation((62.0, 28.0, 12.3)) @ Matrix.Rotation(math.pi / 4, 4, 'Z'))   # the feed hopper
    K.box((66.6, 30.6, 3.0), (2.4, 3.2, 2.4), M.green); K.cyl((66.6, 32.4, 3.0), 0.7, 0.8, M.dark, 'Y', seg=14)
    K.box((65.9, 31.4, 5.6), (1.0, 3.4, 2.4), M.yel)
    bolt_row(K, (58.4, 32.06, 6.4), (65.6, 32.06, 6.4), 8, M.dark)
    # the conveyor: a railed walkway along it, return rollers, a drive drum at the head
    a, b = Vector((60, 26, 8)), Vector((47, 24, 19)); d = (b - a).normalized(); side = Vector((0, 0, 1)).cross(d).normalized()
    for t in range(1, 8):
        p = a.lerp(b, t / 8) + side * 2.6 + Vector((0, 0, 1.2)); K.rod(p, p + Vector((0, 0, 1.4)), 0.09, M.yel)
    K.rod(a + side * 2.6 + Vector((0, 0, 2.6)), b + side * 2.6 + Vector((0, 0, 2.6)), 0.08, M.yel)
    for t in range(1, 7):
        p = a.lerp(b, t / 7) - Vector((0, 0, 2.3)); K.rod(p - side * 1.8, p + side * 1.8, 0.35, M.dark)
    K.cyl((46.0, 24.0, 22.2), 1.1, 5.2, M.dark, 'Y', seg=16)
    # the chimneys: steel hoops, a caged ladder, a railed platform near the top, red aviation lamps
    hide(objs, 'chim1_lip', 'chim2_lip')
    sootk = K.mat('rs_sootin', '#0e0c0b', 'ground')
    for (x, y, r, h) in ((54, 12, 5.0, 50), (66, 14, 4.0, 42)):
        torus(K, (x, y, h - 0.1), r + 0.05, 0.75, M.dark, seg=48, rseg=12)       # an open mouth: an iron lip round a sooty throat
        K.cyl((x, y, h + 0.02), r - 0.55, 0.05, sootk, 'Z', seg=40, bevel=0)
        for z in range(8, h - 12, 7): K.cyl((x, y, z), r + 0.18, 0.4, M.dark, 'Z', seg=40, bevel=0)
        a = 0.62; u = Vector((math.cos(a), math.sin(a), 0)); base = Vector((x, y, 0))
        ladder(K, tuple(base + u * (r + 0.3) + Vector((0, 0, 4.0))), tuple(base + u * (r + 0.3) + Vector((0, 0, h - 9.5))), M.dark, w=0.9, normal=tuple(u), cage=True)
        zp = h - 9.5
        K.cyl((x, y, zp), r + 1.6, 0.3, M.dark, 'Z', seg=40, bevel=0)
        railing(K, ring_pts((x, y), r + 1.5, 20), zp + 0.15, M.dark, h=1.3, step=5, closed=True)
        for k in range(6):
            aa = 2 * math.pi * k / 6; K.rod((x + (r + 0.1) * math.cos(aa), y + (r + 0.1) * math.sin(aa), zp - 2.2), (x + (r + 1.5) * math.cos(aa), y + (r + 1.5) * math.sin(aa), zp - 0.1), 0.1, M.dark)
        for aa in (0.6, 2.6, 4.6): K.box((x + (r + 0.9) * math.cos(aa), y + (r + 0.9) * math.sin(aa), h + 0.6), (0.5, 0.5, 0.5), M.avn, bevel=0)
    # the flare stack: a lattice of guys and a ladder, a pilot line, a knockout drum at its foot
    for aa in (0.9, 2.9, 4.9):
        e = Vector((5, 6, 0)) + Vector((math.cos(aa), math.sin(aa), 0)) * 4.4; e.x = max(e.x, 1.2); e.y = max(e.y, 1.2)
        K.rod((5 + 1.4 * math.cos(aa), 6 + 1.4 * math.sin(aa), 40.0), (e.x, e.y, 1.3), 0.06, M.dark)
        K.box((e.x, e.y, 1.3), (0.8, 0.8, 0.6), M.conc)
    K.rod((6.6, 6.0, 1.2), (6.6, 6.0, 47.0), 0.14, M.dark)
    for z in range(3, 47, 2): K.rod((6.5, 5.5, z), (6.5, 6.5, z), 0.05, M.dark)
    K.cyl((9.0, 3.5, 2.8), 1.6, 3.6, M.steel, 'X', seg=20); K.rod((7.2, 3.5, 2.8), (5.6, 4.8, 2.8), 0.4, M.steel)
    # the hall: the red star and a banner on the front, a red band under the cornice, lamps, pipes along the front,
    # gutters and downpipes at the buttresses, roof cowls on the sawtooth bays
    K.decal(star_rgba(), 'rs_star', (13.5, 44.85, 11.0), (0, 1, 0), 4.6)
    K.decal(banner_rgba(), 'rs_banner', (6.0, 44.95, 8.6), (0, 1, 0), 8.6, aspect=0.5)
    K.box((6.0, 44.85, 13.0), (4.8, 0.3, 0.3), M.dark, bevel=0)
    K.box((46.95, 28.0, 13.2), (0.25, 32.0, 0.9), red, bevel=0.03)
    for x in (16.0, 29.0, 43.0): lampbox(K, (x, 44.6, 12.4), (0, 1, 0), M.dark, M.lamp)
    for (x, y) in ((46.8, 20.0), (46.8, 36.0)): lampbox(K, (x, y, 12.4), (1, 0, 0), M.dark, M.lamp)
    pipe_run(K, [(3.0, 45.6, 3.4), (26.0, 45.6, 3.4), (28.3, 45.6, 3.4), (28.3, 45.6, 1.2)], 0.5, M.steel, flange=M.dark)
    for x in (8.0, 14.0, 20.0): K.box((x, 45.3, 2.6), (0.4, 0.8, 1.8), M.dark)
    for x in (2.0, 14.0, 26.0): K.rod((x, 45.0, 15.0), (x, 45.0, 1.2), 0.28, M.steel)
    for k in range(4):
        y0 = 12 + 8 * k + 4.0
        for x in (12.0, 32.0): K.cyl((x, y0, 19.2), 0.8, 2.4, M.steel, 'Z', seg=14); K.cyl((x, y0, 20.6), 1.3, 0.6, M.dark, 'Z', seg=14, r2=0.6)
    # the furnace: slag pots on a little rail siding by the slits, a slag spill, gas bottles
    for x in range(14, 30, 2): K.box((x, 47.5, 1.05), (0.6, 3.4, 0.25), M.wood, bevel=0.02)
    for y in (46.6, 48.4): K.box((22.0, y, 1.3), (16.0, 0.3, 0.3), M.dark, bevel=0)
    for x in (18.0, 24.0):
        K.box((x, 47.5, 2.0), (3.0, 2.6, 0.9), M.dark)
        K.cyl((x, 47.5, 3.6), 1.4, 2.4, M.dark, 'Z', seg=20, r2=1.0); K.cyl((x, 47.5, 4.82), 1.3, 0.06, glow(K.mat('rs_slag', '#6a2a10', 'ground'), '#ff6a1a', 1.2), 'Z', seg=20, bevel=0)
    for (x, m) in ((3.5, M.red), (4.4, M.green), (5.3, M.red)): K.cyl((x, 46.6, 2.9), 0.38, 3.6, m, 'Z', seg=12)
    K.rod((3.0, 46.2, 4.0), (5.8, 46.2, 4.0), 0.06, M.dark)
    # cable trench covers to the crusher, drums by the crusher, a hazard sign
    for k in range(9): K.box((50.0 + k * 0.92, 21.0, 1.06), (0.85, 1.6, 0.12), M.steel, bevel=0.02)
    for (x, y) in ((68.8, 22.0), (70.4, 23.2), (69.4, 24.6)): drum(K, (x, y, 1.0), M.dark if x > 69 else red, M.dark, r=0.8, h=2.4)
    K.decal(hazard_rgba(), 'rs_haz', (62.0, 32.1, 4.6), (0, 1, 0), 1.5)
    for x in range(12, 72, 12): K.box((x, 24.0, 1.01), (0.18, 48.0, 0.04), M.dark, bevel=0)
    return K.objs


# ---- Soviet Tesla Coil (tools/blender/tesla.py, generated): the coil at (12, 35). An octagonal concrete foundation r 11.4 to
# 2.2, a raised tier r 8.4 to 4.4, hazard blocks round the edge; four red capacitor drums at (12 +- 5.3, 35 +- 5.3) to 10.7 with
# cables to the hub; the steel hub r 3.4 to 8 with a copper collar; the stem to 18 and the core to 49; five white rings from z 19
# (r 7.2) to z 43.8 (r 2.6); the blue-silver ball, its top at 50 (r 3.1). The vent panel and two warning lamps face +y.
def detail_tesla(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = common_mats(K); g = generate('tesla')
    CX, CY = 12.0, 35.0
    parts = load(K, os.path.join(g, 'tesla.blend'), kinds={'foundation': 'ground', 'tier': 'ground', 'hazard': 'paint', 'lamp_post': 'metal',
                                                           'ring': 'paint', 'ball': 'metal', 'core': 'metal', 'stem': 'metal'})
    hide(parts, 'ball', 'ring', 'core', 'hazard', 'drum', 'drum_cap', 'drum_band')
    red = K.mat('tc_red', '#ad3128', 'paint', is_team=True); ceramic = K.mat('tc_cer', '#e6e3da', 'paint'); ceramic2 = K.mat('tc_cer2', '#b9b4a6', 'paint')
    chrome = make_mat(lin('#a9b6d0'), 'tc_chrome', 'metal', is_team=True); b = chrome.node_tree.nodes['Principled BSDF']; b.inputs['Metallic'].default_value = 0.95
    for l in list(b.inputs['Roughness'].links): chrome.node_tree.links.remove(l)
    b.inputs['Roughness'].default_value = 0.2
    glow(chrome, '#8fb4ff', 0.18)   # the ball: polished, a faint charge
    cop = make_mat(lin('#9a5426'), 'tc_cop', 'metal', is_team=True); cb = cop.node_tree.nodes['Principled BSDF']; cb.inputs['Metallic'].default_value = 0.9
    dark = M.dark
    # the core: a dark insulated mast wound with copper from the stem to the crown (the coil itself)
    K.cyl((CX, CY, 33.5), 1.35, 30.0, K.mat('tc_core', '#2c2e30', 'metal'), 'Z', seg=24)
    pts, turns, z0, z1 = [], 64, 18.6, 46.0
    for i in range(turns * 16 + 1):
        t = i / (turns * 16); a = t * turns * 2 * math.pi; z = z0 + (z1 - z0) * t
        pts.append(Vector((CX + 1.47 * math.cos(a), CY + 1.47 * math.sin(a), z)))
    bm = bmesh.new(); prev = None
    for k in range(0, len(pts) - 1):
        F = Matrix.Translation((pts[k] + pts[k + 1]) / 2) @ (pts[k + 1] - pts[k]).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=False, segments=6, radius1=0.12, radius2=0.12, depth=(pts[k + 1] - pts[k]).length * 1.05, matrix=F)
    for f in bm.faces: f.smooth = True
    K._obj(bm, 'winding', cop, bevel=0)
    # the rings: ceramic insulator rings (tori, finer than the game's), each held by four struts from the core
    for i in range(5):
        z = 19.0 + i * 6.2; r = 7.2 - (7.2 - 2.6) * i / 4
        torus(K, (CX, CY, z), r, 0.62, ceramic, seg=72, rseg=16)
        torus(K, (CX, CY, z - 0.55), r, 0.25, cop, seg=72, rseg=8)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2; K.rod((CX + 1.5 * math.cos(a), CY + 1.5 * math.sin(a), z - 1.6), (CX + (r - 0.5) * math.cos(a), CY + (r - 0.5) * math.sin(a), z - 0.2), 0.13, dark)
        for k in range(8):
            a = k * math.pi / 4; K.cyl((CX + r * math.cos(a), CY + r * math.sin(a), z + 0.55), 0.22, 0.4, dark, 'Z', seg=8, bevel=0)
    # the crown: a copper collar, a ring of short prongs, and the polished ball
    K.cyl((CX, CY, 46.4), 1.9, 1.2, cop, 'Z', seg=24); torus(K, (CX, CY, 47.2), 2.6, 0.45, cop, seg=48, rseg=12)
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8; p = Vector((CX + 2.6 * math.cos(a), CY + 2.6 * math.sin(a), 47.4))
        K.rod(p, p + Vector((math.cos(a) * 1.0, math.sin(a) * 1.0, 0.9)), 0.12, dark); sphere(K, tuple(p + Vector((math.cos(a) * 1.05, math.sin(a) * 1.05, 0.95))), 0.22, chrome, seg=12, rings=8)
    sphere(K, (CX, CY, 50.0 - 3.1), 3.1, chrome, seg=64, rings=32, name='ball')
    lt = bpy.data.lights.new('tc_glow', 'POINT'); lt.energy = 400.0; lt.color = (0.55, 0.7, 1.0); lt.shadow_soft_size = 2.0
    lo = bpy.data.objects.new('tc_glow', lt); bpy.context.scene.collection.objects.link(lo); lo.parent = root; lo.location = (CX, CY, 47.0)
    # the capacitor drums: ceramic insulator stacks on their caps, terminal clamps, rivet rows on the bands
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = CX + sx * 5.3, CY + sy * 5.3
            K.cyl((x, y, 7.1), 2.2, 5.8, K.mat('tc_light', '#dd6c5c', 'paint', is_team=True), 'Z', seg=48); K.cyl((x, y, 10.25), 2.4, 0.9, K.mat('tc_cap', '#9ba1a3', 'metal'), 'Z', seg=48)   # (smooth)
            K.cyl((x, y, 7.0), 2.4, 0.8, K.mat('tc_band', '#ad3128', 'paint', is_team=True), 'Z', seg=48)
            for k in range(4): K.cyl((x, y, 11.0 + k * 0.62), 1.0 - 0.08 * k, 0.32, ceramic if k % 2 == 0 else ceramic2, 'Z', seg=20, bevel=0.03)
            K.cyl((x, y, 13.6), 0.35, 0.9, cop, 'Z', seg=10)
            for k in range(10):
                a = k * 2 * math.pi / 10; K.cyl((x + 2.42 * math.cos(a), y + 2.42 * math.sin(a), 7.0), 0.1, 0.15, dark, 'Z', seg=6, bevel=0)
            K.cyl((x, y, 4.6), 2.6, 0.5, dark, 'Z', seg=20)
            cable(K, [(x, y, 14.0), (CX + sx * 1.4, CY + sy * 1.4, 17.4)], 0.16, dark, sag=1.2, n=8)
    # the foundation: hazard chevrons painted on the tier's edge, a railing round the tier, anchor bolts, a control cabinet with
    # a conduit, earthing rods, the vent grille
    for k in range(16):
        a = (k + 0.5) / 16 * 2 * math.pi; p = (CX + 10.0 * math.cos(a), CY + 10.0 * math.sin(a), 2.22)
        K.box(p, (3.6, 1.6, 0.05), M.yel if k % 2 else M.blk, rz=a + math.pi / 2, bevel=0)
    oct_ = [(CX + 7.9 * math.cos(math.pi / 8 + k * math.pi / 4), CY + 7.9 * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)]
    railing(K, oct_[2:] + oct_[:2], 4.4, M.yel, h=1.4, step=3.5)   # (open over the vent at the front)
    for k in range(8):
        a = math.pi / 8 + k * math.pi / 4
        for s in (-0.6, 0.6): K.cyl((CX + 10.6 * math.cos(a + s * 0.12), CY + 10.6 * math.sin(a + s * 0.12), 2.3), 0.22, 0.3, dark, 'Z', seg=6, bevel=0)
    K.box((CX + 8.6, CY + 6.2, 5.0), (2.2, 3.0, 5.6), M.green, rz=0.6); K.box((CX + 9.5, CY + 6.9, 5.2), (0.1, 2.4, 4.6), dark, rz=0.6, bevel=0)
    for k in range(3): K.cyl((CX + 9.55 + 0.1 * k, CY + 6.1 + 0.62 * k, 6.6), 0.28, 0.12, K.mat('tc_dial', '#d9d4c2', 'paint'), 'Z', seg=10, bevel=0, F=Matrix.Translation((0, 0, 0)))
    K.decal(hazard_rgba(), 'tc_haz', (CX + 9.62, CY + 7.0, 3.6), (math.cos(0.6), math.sin(0.6), 0), 1.2)
    pipe_run(K, [(CX + 8.0, CY + 5.0, 2.6), (CX + 6.4, CY + 3.0, 4.6), (CX + 3.0, CY + 1.2, 6.0)], 0.3, dark)
    for (a, r) in ((0.25, 10.9), (2.0, 10.9), (-1.2, 10.9)):
        K.rod((CX + r * math.cos(a), CY + r * math.sin(a), 0.4), (CX + r * math.cos(a), CY + r * math.sin(a), 3.6), 0.12, cop)
    for k in range(5): K.box((CX - 1.8 + k * 0.9, CY + 8.5, 3.2), (0.3, 0.12, 1.4), dark, bevel=0)
    return K.objs


def sub(K, at, turn=0.0):
    """A turning head's frame: a pivot under K's parent at `at`, turned `turn` about z; a Kit on it sharing K's materials."""
    piv = bpy.data.objects.new('head', None); bpy.context.scene.collection.objects.link(piv); piv.parent = K.parent
    piv.location = at; piv.rotation_euler = (0, 0, turn)
    H = Kit(piv, K.faction); H.mats = K.mats; H.objs = K.objs; return H


def handwheel(K, c, r, m, axis='X'):
    F = Matrix.Translation(Vector(c)) @ {'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X'), 'Z': Matrix.Identity(4)}[axis]
    torus(K, (0, 0, 0), r, r * 0.14, m, seg=24, rseg=8, F=F)
    for k in range(3):
        a = k * 2 * math.pi / 3; K.rod(F @ Vector((0, 0, 0)), F @ Vector((r * math.cos(a), r * math.sin(a), 0)), r * 0.09, m)


def tank(K, c, r, L, m, axis='X', band=None):
    """A pressure tank: a cylinder with domed ends (along x or y)."""
    x, y, z = c; K.cyl(c, r, L, m, axis, seg=32)
    for s in (-1, 1):
        p = (x + s * L / 2, y, z) if axis == 'X' else (x, y + s * L / 2, z)
        sphere(K, p, r, m, seg=32, rings=16, scale=(0.45, 1, 1) if axis == 'X' else (1, 0.45, 1))
    if band:
        for t in (-0.3, 0.3):
            p = (x + t * L, y, z) if axis == 'X' else (x, y + t * L, z); K.cyl(p, r + 0.06, 0.3, band, axis, seg=32, bevel=0)


# ---- Soviet Flame Tower (tools/blender/ftur.py, generated): the tower at (12, 13) on a 24 x 24 pad. A six-sided stone foot r 9.4
# to 7 with glowing arches, a braced timber frame with brick infill to 13, the brick room in the team colour 14..20, an open
# lattice round the fuel pipe, the railed platform at 24..25 and the turntable; drums at (2.8, 20.6), (5.4, 22), a crate at
# (20.6, 21). The flame projector (HEADS.ftur in src/models.js, read-only) is rebuilt here: turntable, pump, two fuel bottles
# in the team colour, a splash shield and the long nozzle with its flared, scorched mouth and pilot light.
def detail_ftur(root, objs):
    mirror(root); K = Kit(root, 'soviets'); M = common_mats(K); g = generate('ftur')
    CX, CY = 12.0, 13.0
    parts = load(K, os.path.join(g, 'ftur.blend'), kinds={'room': 'wall', 'room_band': 'paint', 'pad': 'ground', 'foot': 'wall', 'foot_cap': 'wall',
                                                          'frame_infill': 'wall', 'crate': 'metal', 'crate_lid': 'metal', 'turntable': 'metal'})
    restyle(parts, brick(make_mat(lin('#96503a'), 'ft_brick', 'wall', k_age=1.4), 1.6), 'frame_infill')
    restyle(parts, brick(make_mat(lin('#ad3128'), 'ft_room', 'paint', is_team=True), 1.6, mortar='#5a2a22'), 'room')
    red = K.mat('ft_red', '#ad3128', 'paint', is_team=True); rdeep = K.mat('ft_rdeep', '#45100c', 'paint', is_team=True)
    soot = K.mat('ft_soot', '#1c1612', 'metal', k_age=2.0); gun = K.mat('ft_gun', '#34362f', 'metal'); iron = K.mat('ft_iron', '#2a2b2d', 'metal')
    fire = glow(K.mat('ft_fire', '#ff7a1a', 'lamp'), '#ff7a1a', 6.0)
    def hex_(r, k, turn=0.0): a = math.radians(turn + 60 * k); return (CX + r * math.cos(a), CY + r * math.sin(a))
    # iron straps and bolts on the timber posts, a steel railing inside the timber one, a hatch in the platform
    for k in range(6):
        for z in (9.0, 12.0):
            t = (z - 7.6) / 5.6; x0, y0 = hex_(6.7 + (5.7 - 6.7) * t + 0.2, k); K.box((x0, y0, z), (1.4, 1.4, 0.3), iron, rz=math.radians(60 * k), bevel=0.02)
    railing(K, [hex_(6.2, k) for k in range(6)], 25.0, iron, h=1.0, step=3.0, closed=True)
    # the fuel store: a horizontal tank on saddles by the tower's east face, its feed pipe up the tower to the platform with
    # clamps and a valve, a filling point, drip trays
    tank(K, (21.6, 5.4, 3.4), 1.9, 6.2, red, 'Y', band=iron)
    for y in (3.2, 7.6): K.box((21.6, y, 1.7), (3.4, 0.7, 1.4), M.conc)
    K.cyl((21.6, 5.4, 5.45), 0.45, 0.6, iron, 'Z', seg=12); handwheel(K, (21.6, 5.4, 5.9), 0.55, M.yel, 'Z')
    K.decal(hazard_rgba(), 'ft_haz', (23.55, 5.4, 3.6), (1, 0, 0), 1.3)
    pp = [(21.6, 8.9, 2.4), (21.6, 11.4, 2.4), (21.6, 11.4, 9.2), (19.4, 12.6, 9.2), (19.4, 12.6, 23.4), (16.4, 12.8, 23.4)]
    pipe_run(K, pp, 0.38, gun, flange=iron)
    for z in (11.0, 14.0, 17.0, 20.0, 22.4): K.box((19.0, 12.6, z), (1.2, 0.9, 0.35), iron, bevel=0.02)
    K.cyl((21.6, 11.4, 6.2), 0.6, 1.0, iron, 'Z', seg=12); handwheel(K, (22.3, 11.4, 6.2), 0.6, M.red, 'X')
    K.box((22.4, 1.8, 1.3), (2.4, 2.0, 0.5), K.mat('ft_tray', '#3a3d42', 'metal'))
    # the ladder up the front face, beside the arch, to the platform
    ladder(K, (9.6, 22.4, 1.0), (9.6, 19.2, 26.2), iron, w=1.1, normal=(0, 1, 0))
    # the drums: bands and bungs; a second stack and a hand pump
    hide(parts, 'drum', 'drum_band')
    for (x, y) in ((2.8, 20.6), (5.4, 22.0)):   # (the game's drums, smooth)
        K.cyl((x, y, 2.7), 1.5, 3.4, K.mat('ft_light', '#dd6c5c', 'paint', is_team=True), 'Z', seg=40)
        K.cyl((x, y, 2.7), 1.65, 0.6, K.mat('ft_dark', '#781d18', 'paint', is_team=True), 'Z', seg=40)
        for dz in (1.6, 3.8): K.cyl((x, y, dz), 1.56, 0.2, iron, 'Z', seg=40, bevel=0)
        K.cyl((x + 0.7, y, 4.45), 0.22, 0.12, iron, 'Z', seg=8, bevel=0)
    drum(K, (3.2, 23.3 - 0.2, 1.0), rdeep, iron, r=0.75, h=2.4)
    K.rod((5.4, 22.0, 4.4), (5.4, 22.0, 6.2), 0.12, iron); K.rod((5.4, 22.0, 6.2), (6.4, 22.0, 6.6), 0.08, iron)
    # the flame projector (HEADS.ftur, rebuilt): its nozzle turned toward the viewer's left
    H = sub(K, (CX, CY, 25.0), turn=2.05)
    H.cyl((0, 0, 0.5), 3.0, 1.0, iron, 'Z', seg=32)
    for k in range(12): a = k * math.pi / 6; H.cyl((2.6 * math.cos(a), 2.6 * math.sin(a), 1.05), 0.16, 0.15, gun, 'Z', seg=6, bevel=0)
    H.box((0.0, 0.0, 2.0), (4.0, 4.0, 2.0), K.mat('ft_pump', '#3a3d42', 'metal')); H.cyl((0.0, 0.0, 3.4), 1.1, 0.8, gun, 'Z', seg=16)
    for y in (-2.0, 2.0):
        tank(H, (-3.6, y, 2.6), 1.4, 3.6, red, 'X', band=iron)
        H.cyl((-6.0, y, 2.6), 0.4, 0.9, M.galv, 'X', seg=12); handwheel(H, (-6.55, y, 2.6), 0.5, iron, 'X')
        H.cyl((-1.8, y + (0.9 if y > 0 else -0.9), 3.9), 0.3, 0.12, K.mat('ft_dial', '#d9d4c2', 'paint'), 'Z', seg=10, bevel=0)
        cable(H, [(-1.6, y * 0.8, 3.4), (0.6, y * 0.3, 3.4)], 0.22, M.rub, sag=0.3, n=6)
    H.box((2.0, 0.0, 3.0), (1.6, 8.0, 4.0), K.mat('ft_shield', '#781d18', 'paint', is_team=True))
    H.box((2.85, 0.0, 4.3), (0.1, 3.0, 0.5), M.blk, bevel=0)
    for y in (-3.4, -1.2, 1.2, 3.4):
        for z in (1.5, 4.6): H.cyl((2.85, y, z), 0.14, 0.15, iron, 'X', seg=6, bevel=0)
    H.cyl((5.2, 0.0, 3.0), 1.0, 6.0, gun, 'X', seg=24)
    for x in (4.0, 6.4): H.cyl((x, 0.0, 3.0), 1.18, 0.4, iron, 'X', seg=24, bevel=0)
    H.cyl((8.9, 0.0, 3.0), 1.05, 2.0, soot, 'X', seg=24, r2=1.65)   # the flared mouth
    H.cyl((9.92, 0.0, 3.0), 1.2, 0.08, K.mat('ft_bore', '#0a0806', 'metal'), 'X', seg=24, bevel=0)
    H.rod((3.0, 0.0, 1.8), (9.2, 0.0, 1.8), 0.26, K.mat('ft_line', '#6e5539', 'metal'))
    H.box((9.6, 0.0, 1.75), (0.6, 0.5, 0.5), iron); H.cyl((10.0, 0.0, 1.75), 0.18, 0.3, fire, 'X', seg=10, bevel=0)   # the pilot light
    return K.objs


def ring_sight(K, c, r, m, normal):
    """An anti-aircraft ring sight: concentric rings with spokes, square to `normal`."""
    F = Matrix.Translation(Vector(c)) @ Vector(normal).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for rr in (r, r * 0.55): torus(K, (0, 0, 0), rr, 0.05, m, seg=32, rseg=6, F=F)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4; K.rod(F @ Vector((0, 0, 0)), F @ Vector((r * math.cos(a), r * math.sin(a), 0)), 0.04, m)


# ---- Allied AA Gun (tools/blender/aagun.py, generated): the cell 24 x 24, the gun at (12, 12). Base: a round concrete pad r 8.4, a
# sandbag ring r 10.2 two courses high (one at the front, so the gun shows), olive ammunition crates in three corners. Head (pivot
# z 1): pedestal, turntable, the team-colour cradle and nose, twin barrels raised 30 degrees with recoil sleeves and muzzle
# brakes, the counterweight, ammunition boxes on both sides and the sight. Rebuilt here: proper sandbags; the barrels finer, with
# perforated cooling jackets and flash hiders; seats, hand wheels, an elevation arc, the ring sight, ammunition feeds.
def detail_aagun(root, objs):
    mirror(root); K = Kit(root, 'allies'); M = common_mats(K); g = generate('aagun')
    base = load(K, os.path.join(g, 'aagun_base.blend'), kinds={'crate': 'paint', 'crate_lid': 'paint', 'bib': 'ground'})
    hide(base, 'sandbag')
    gun = make_mat(lin('#34362f'), 'aa_gun', 'metal', is_team=True); blue = K.mat('aa_blue', '#5b7fb0', 'paint', is_team=True); bdark = K.mat('aa_bdark', '#36547c', 'paint', is_team=True)
    olive = K.mat('aa_olive', '#5a6238', 'paint'); brass = K.mat('aa_brass', '#b08d3a', 'metal'); bb = brass.node_tree.nodes['Principled BSDF']; bb.inputs['Metallic'].default_value = 0.9
    # the sandbag ring: three courses, one at the front (+y) so the gun shows, two rows thick
    def skip(x, y, layer):
        s = (y - 12) / 10.2
        return (layer >= 1 and s > 0.55) or (layer >= 2 and s > 0.1)
    for (r, sd) in ((10.6, 3), (9.3, 4)):
        sandbag_ring(K, ring_pts((12, 12), r, 28) + [ring_pts((12, 12), r, 28)[0]], 1.0, 3 if r > 10 else 2, M.sand, M.sand2, l=2.3, w=1.25, h=0.85, seed=sd, skip=skip)
    # shell cases by the pad, a ready rack of clips, a crate opened
    rnd = random.Random(9)
    for k in range(9): K.cyl((rnd.uniform(15.5, 19.5), rnd.uniform(16.0, 19.5), 1.42), 0.22, 1.5, brass, 'XY'[k % 2], seg=10)
    K.box((6.2, 17.6, 1.9), (3.4, 1.4, 1.8), olive)
    for k in range(5): K.cyl((5.0 + k * 0.6, 17.6, 3.2), 0.22, 1.2, brass, 'Z', seg=10); K.cyl((5.0 + k * 0.6, 17.6, 3.95), 0.2, 0.4, M.dark, 'Z', seg=10, r2=0.05)
    for (cx, cy) in ((3.6, 3.6), (20.4, 3.6), (3.6, 20.4)):
        for s in (-1, 1): K.box((cx + s * 1.9, cy, 2.6), (0.2, 0.6, 0.25), M.dark, rz=math.radians(45 if cx > 12 else -20), bevel=0)
    # the gun: the loaded head with its barrels replaced
    H = sub(K, (12, 12, 1), turn=2.05)
    head = load(H, os.path.join(g, 'aagun_head.blend'), kinds={'cradle': 'paint', 'cradle_nose': 'paint', 'ammo_box': 'paint', 'ammo_lid': 'paint', 'sight': 'glass'})
    hide(head, 'barrel', 'recoil_sleeve', 'muzzle_brake', 'sight')
    E = math.radians(30); d = Vector((math.cos(E), 0, math.sin(E))); piv = Vector((0, 0, 4.8))
    def along(t, y=0.0): return piv + d * t + Vector((0, y, 0))
    for s in (-1, 1):
        y = 2.2 * s
        H.rod(along(-3.0, y), along(11.2, y), 0.42, gun, seg=16)
        H.rod(along(0.3, y), along(4.8, y), 1.1, make_mat(lin('#5f6466'), 'aa_steel', 'metal', is_team=True), seg=24)       # recoil sleeve
        for t in (0.6, 4.4): H.rod(along(t - 0.2, y), along(t + 0.2, y), 1.22, gun, seg=24)
        H.rod(along(4.8, y), along(9.4, y), 0.72, gun, seg=20)                                    # cooling jacket
        for k in range(6):
            t = 5.4 + k * 0.62
            for a in (0.0, math.pi / 2, math.pi, -math.pi / 2):
                q = along(t, y) + Vector((-math.sin(E) * math.cos(a), math.sin(a), math.cos(E) * math.cos(a))) * 0.66
                H.cyl(tuple(q), 0.13, 0.12, M.blk, 'Z', seg=8, bevel=0)
        H.rod(along(10.6, y), along(12.2, y), 0.42, gun, seg=16)
        o = H.cyl((0, 0, 0), 0.5, 1.4, K.mat('aa_hider', '#25261f', 'metal'), 'Z', seg=16, r2=0.62,
                  F=Matrix.Translation(along(12.0, y)) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())    # conical flash hider
        H.box(tuple(along(1.0, y) + Vector((0, 0, 1.25))), (2.6, 0.9, 1.0), bdark, ry=-E)               # feed tray
    # trunnions, an elevation arc with a pinion and hand wheels, two layer's seats, the ring sight on its post
    for s in (-1, 1): H.cyl((0.0, 3.6 * s, 4.8), 0.75, 0.6, gun, 'Y', seg=16)
    for k in range(7):   # the elevating arc: a toothed sector on the left trunnion
        a = math.radians(-20 + k * 10); H.box((2.4 * math.cos(a) - 0.6, -3.95, 4.8 + 2.4 * math.sin(a) - 0.6), (0.5, 0.3, 0.5), gun, ry=-a, bevel=0.02)
    # the cradle: panel seams, rivet rows, an access plate, lifting eyes
    for s in (-1, 1):
        H.box((0.0, 3.42 * s, 4.4), (7.0, 0.06, 0.12), K.mat('aa_seam', '#1d2f48', 'paint'), bevel=0)
        bolt_row(H, (-3.4, 3.45 * s, 5.7), (3.4, 3.45 * s, 5.7), 9, gun, r=0.12, axis='Y')
        bolt_row(H, (-3.4, 3.45 * s, 3.0), (3.4, 3.45 * s, 3.0), 9, gun, r=0.12, axis='Y')
    H.box((-2.0, 0.0, 6.13), (2.4, 2.6, 0.1), bdark, bevel=0.03)
    for (x, y) in ((-3.0, 1.1), (-1.0, 1.1), (-3.0, -1.1), (-1.0, -1.1)): H.cyl((x, y, 6.2), 0.12, 0.1, gun, 'Z', seg=6, bevel=0)
    for x in (-3.2, 3.0): torus(H, (0, 0, 0), 0.35, 0.09, gun, seg=12, rseg=6, F=Matrix.Translation((x, 0.0, 6.4)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    handwheel(H, (-1.2, -4.6, 3.8), 0.8, K.mat('aa_hw', '#2a2b2d', 'metal'), 'Y'); handwheel(H, (-1.2, 4.6, 3.8), 0.8, K.mat('aa_hw', '#2a2b2d', 'metal'), 'Y')
    for s in (-1, 1):
        H.rod((-2.6, 4.2 * s, 1.6), (-3.2, 5.4 * s, 3.2), 0.18, gun)
        H.box((-3.4, 5.6 * s, 3.4), (1.4, 1.3, 0.3), olive); H.box((-4.0, 5.6 * s, 4.1), (0.25, 1.2, 1.2), olive)
    H.rod((-0.6, -0.9, 6.2), (-0.6, -0.9, 8.4), 0.08, gun)
    ring_sight(H, (-0.6, -0.9, 8.4), 1.1, gun, (math.cos(E), 0, math.sin(E)))
    H.cyl((2.0, -0.9, 7.0), 0.2, 0.6, gun, 'X', seg=10)
    # the pad: bolts round the pedestal, drain grooves, the team stripe on the crate lids already in the model
    for k in range(12): a = k * math.pi / 6; H.cyl((3.9 * math.cos(a), 3.9 * math.sin(a), 0.25), 0.18, 0.2, gun, 'Z', seg=6, bevel=0)
    return K.objs


# ---- Rebel Rocket Emplacement (remp; tools/blender/rebels/rocketemp_base.blend and _head.blend): the cell 24 x 24. A dug-in
# concrete pit (floor x 5..19), a plinth at the middle, sandbag walls round it (x 2..22, y 2..22, 4 high), open at the front (+y,
# x 9..15), ammunition crates in the pit with the team colour on their lids. Head (HEADS.remp, pivot 12, 12, 2): a pedestal and
# cradle carrying a rack of four rocket tubes pitched 35 degrees, team-colour plates on the rack's sides. The camouflage net (drawn
# over it in the game) is shown rolled back along the north edge on its four poles, as the game shows it while it fires.
# Improvised: welded angle iron, scrap plates, rope, mismatched bags. No insignia (none is part of the model).
def detail_remp(root, objs):
    mirror(root); K = Kit(root, 'rebels'); M = common_mats(K); d = os.path.join(REPO, 'tools', 'blender', 'rebels')
    base = load(K, os.path.join(d, 'rocketemp_base.blend'), kinds={'crate': 'wood', 'crate_lid': 'paint', 'plinth': 'ground', 'pit_floor': 'ground'})
    hide(base, 'sandbags', 'sandbag_top')
    teal = K.mat('re_teal', '#4e8580', 'paint', is_team=True); tdark = K.mat('re_tdark', '#2f5a56', 'paint', is_team=True)
    tube = K.mat('re_tube', '#4d5140', 'metal'); char = K.mat('re_char', '#2a2a27', 'metal'); rust = M.rust; olive = K.mat('re_olive', '#5b5a3a', 'paint')
    rocket = K.mat('re_rocket', '#7d8650', 'paint'); war = K.mat('re_war', '#8a2c22', 'paint'); rope = K.mat('re_rope', '#8a7a55', 'cloth')
    bagA, bagB, bagC = M.sand, M.sand2, K.mat('re_bag3', '#6f6a4a', 'cloth')
    # the sandbag walls (as the game's: x 2..22, y 2..22, 4 high, open at the front between x 9 and 15): two rows of bags,
    # five courses, a sixth along the back; mismatched sacking
    for off, sd in ((0.75, 11), (2.2, 12)):
        c, f = 2.0 + off, 22.0 - off
        pts = [(9.0, f), (c, f), (c, c), (f, c), (f, f), (15.0, f)]
        sandbag_ring(K, pts, 0.0, 5, bagA, bagB if sd % 2 else bagC, l=2.2, w=1.3, h=0.86, seed=sd)
        sandbag_ring(K, [(c + 1.0, c), (f - 1.0, c)], 5 * 0.86 * 0.92, 1, bagC, bagA, l=2.2, w=1.3, h=0.86, seed=sd + 5)
    # the pit: a duckboard on the floor, the plinth's bolted base plate, a firing box and its cable, a jerry can, spare rockets
    for k in range(6): K.box((12.0, 16.2 + k * 0.55, 1.08), (5.0, 0.42, 0.14), M.wood, bevel=0.02)
    K.box((12.0, 12.0, 2.12), (4.4, 4.4, 0.25), char, bevel=0.04)
    for (x, y) in ((10.3, 10.3), (13.7, 10.3), (10.3, 13.7), (13.7, 13.7)): K.cyl((x, y, 2.3), 0.2, 0.2, M.dark, 'Z', seg=6, bevel=0)
    K.box((17.2, 15.8, 1.7), (1.6, 1.1, 1.2), olive); K.cyl((17.2, 15.25, 2.0), 0.14, 0.2, M.red, 'Y', seg=8, bevel=0)
    cable(K, [(17.2, 15.6, 2.2), (14.0, 13.4, 3.2)], 0.08, M.rub, sag=0.8)
    K.box((16.6, 18.0, 1.85), (1.4, 0.7, 1.7), K.mat('re_jerry', '#4a5232', 'paint'), rz=0.3)
    for k in range(2):
        y = 15.9 + k * 1.1; K.rod((6.4, y, 5.5), (10.6, y, 5.5), 0.42, rocket, seg=14)
        K.cyl((11.0, y, 5.5), 0.42, 0.9, war, 'X', seg=14, r2=0.05)
        for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2): K.box((6.6, y + 0.45 * math.cos(a), 5.5 + 0.45 * math.sin(a)), (0.7, 0.05 + 0.4 * abs(math.cos(a)), 0.05 + 0.4 * abs(math.sin(a))), M.dark, bevel=0)
    for (x0, y0) in ((6, 15), (15, 6)):
        for s in (-1, 1): K.box((x0 + 2 + s * 2.05, y0 + 1.5, 3.0), (0.12, 0.8, 0.25), rope, bevel=0)
    # the rack (HEADS.remp, rebuilt): turned toward the viewer's left, as the game's build icon shows it
    H = sub(K, (12, 12, 2), turn=1.35)
    H.cyl((0, 0, 1.5), 1.2, 3.0, M.dark, 'Z', seg=20)
    for k in range(4):
        a = k * math.pi / 2; H.box((1.1 * math.cos(a), 1.1 * math.sin(a), 0.9), (1.6 if k % 2 == 0 else 0.2, 0.2 if k % 2 == 0 else 1.6, 1.6), char, rz=0, bevel=0.02)
    H.cyl((0, 0, 3.1), 2.0, 0.4, char, 'Z', seg=24)
    for s in (-1, 1):
        H.box((0.0, 3.3 * s, 4.4), (1.6, 0.4, 2.8), char); H.cyl((0.0, 3.7 * s, 5.4), 0.55, 0.5, M.steel, 'Y', seg=12)
    pitch = math.radians(35); dvec = Vector((math.cos(pitch), 0, math.sin(pitch)))
    def at(t, y, zz): return Vector((0, y, 5.5 + zz)) + dvec * t
    for yy in (-1.95, 1.95):
        for zz in (0.0, 1.85):
            H.rod(at(-3.0, yy, zz), at(8.0, yy, zz), 0.88, tube, seg=24)
            mouth = at(8.0, yy, zz); tail = at(-3.0, yy, zz); Q = dvec.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            H.cyl((0, 0, 0), 0.72, 0.05, M.blk, 'Z', seg=20, bevel=0, F=Matrix.Translation(mouth + dvec * 0.01) @ Q)
            H.cyl((0, 0, 0), 0.5, 1.0, war, 'Z', seg=16, r2=0.08, F=Matrix.Translation(mouth - dvec * 0.35) @ Q)   # the warhead in the mouth
            H.cyl((0, 0, 0), 0.72, 0.05, M.blk, 'Z', seg=20, bevel=0, F=Matrix.Translation(tail - dvec * 0.01) @ Q)
            for t in (0.0, 5.0): H.rod(at(t - 0.18, yy, zz), at(t + 0.18, yy, zz), 0.96, rust if (yy > 0) == (zz > 0) else char, seg=24)
    # the angle-iron frame round the bundle, welded on; the side plates (team colour, one patched with scrap), the sight
    for t in (-2.4, 0.0, 5.0, 7.4):
        for (y0, z0, y1, z1) in ((-3.0, -1.0, 3.0, -1.0), (-3.0, 2.85, 3.0, 2.85), (-3.0, -1.0, -3.0, 2.85), (3.0, -1.0, 3.0, 2.85)):
            if t in (0.0, 5.0) and y0 == y1: continue
            H.rod(at(t, y0, z0), at(t, y1, z1), 0.13, char, seg=6)
    for s in (-1, 1):
        o = H.box(tuple(at(2.0, 3.15 * s, -0.05)), (6.4, 0.22, 1.9), teal, ry=-pitch, bevel=0.04)
        for t in (-0.8, 2.0, 4.8):
            for zz in (-0.75, 0.65): H.cyl(tuple(at(t, 3.3 * s, zz)), 0.14, 0.12, M.dark, 'Y', seg=6, bevel=0)
    H.box(tuple(at(0.6, 3.32, -0.1)), (2.2, 0.12, 1.4), rust, ry=-pitch + 0.08, bevel=0.03)
    for (t, zz) in ((-0.3, -0.6), (1.5, -0.6), (-0.3, 0.4), (1.5, 0.4)): H.cyl(tuple(at(t, 3.42, zz)), 0.12, 0.1, M.dark, 'Y', seg=6, bevel=0)
    H.rod(at(1.0, -3.4, 2.9), at(1.0, -3.4, 4.4), 0.07, char); H.box(tuple(at(1.0, -3.4, 4.6)), (0.2, 0.9, 0.9), char, bevel=0)
    H.rod((-2.4, 0, 3.2), (-3.6, 0, 4.6), 0.14, M.dark); H.cyl((-3.9, 0, 4.7), 0.55, 0.22, olive, 'Z', seg=16, r2=0.68)   # a tractor seat
    cable(H, [tuple(at(-2.6, -2.2, -0.7)), (-1.4, -1.8, 3.4)], 0.07, M.rub, sag=0.4, n=6)
    # the camouflage net rolled back along the north edge, on four poles, tied; a hem of it hanging down behind the wall
    net = net_mat('re_net', net_rgba())
    for (x, y) in ((-1.0, -1.0), (25.0, -1.0)):   # (the front pair stands only while the net is spread)
        K.rod((x, y, 0.0), (x, y, 7.6), 0.2, M.wood, seg=8); K.cyl((x, y, 0.4), 0.5, 0.8, M.sand, 'Z', seg=10)
    rnd = random.Random(21)
    for layer, (r, m) in enumerate(((0.85, K.mat('re_netcore', '#3f4230', 'cloth')), (1.05, net), (1.2, net))):
        rows = []
        for i in range(13):
            x = -1.6 + 27.2 * i / 12; row = []
            for j in range(17):
                a = 2 * math.pi * j / 16; rr = r * (1 + 0.12 * math.sin(x * 0.9 + layer * 2.0 + j) + 0.05 * rnd.uniform(-1, 1))
                row.append((x, -0.6 + rr * math.cos(a), 7.0 + rr * math.sin(a) + 0.2 * math.sin(x * 0.45)))
            rows.append(row)
        sheet(K, rows, m, name='net_roll')
    rows = []
    for i in range(13):
        x = -1.2 + 26.4 * i / 12; row = []
        for j in range(7):
            t = j / 6; row.append((x, -0.9 - 1.2 * t + 0.3 * math.sin(x * 0.7 + t * 3), 6.2 - 5.0 * t - 0.4 * math.sin(x * 0.5) * t))
        rows.append(row)
    sheet(K, rows, net, name='net_hem')
    for x in (-1.55, 25.55):   # the roll's ends: the netting wound in on itself
        K.cyl((x, -0.6, 7.0), 1.15, 0.12, K.mat('re_netcore', '#3f4230', 'cloth'), 'X', seg=24, bevel=0)
        for k in range(3): torus(K, (0, 0, 0), 0.3 + k * 0.28, 0.07, K.mat('re_netroll', '#56603a', 'cloth'), seg=20, rseg=5, F=Matrix.Translation((x + (0.07 if x > 0 else -0.07), -0.6, 7.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    for x in (6.0, 18.0):
        torus(K, (0, 0, 0), 1.3, 0.08, rope, seg=24, rseg=6, F=Matrix.Translation((x, -0.6, 7.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    return K.objs


DETAIL = {'refinery_allies': detail_refinery_allies, 'refinery_soviets': detail_refinery_soviets, 'tesla': detail_tesla,
          'ftur': detail_ftur, 'aagun': detail_aagun, 'remp': detail_remp}
