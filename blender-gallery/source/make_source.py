"""Builds the stand-in 'before' model: a small gallery that looks like a SketchUp .obj export.

Run:  Blender -b --factory-startup --python source/make_source.py
Writes source/gallery_sketchup.obj + .mtl and source/_truth.json (what was broken on purpose,
so the pipeline's report can be checked against it).

SketchUp-export traits reproduced on purpose:
  * flat Kd colours only, generic material names (Material1, Color_A03, _Default ...)
  * ungrouped loose geometry: walls split into many objects, generic object names
  * every face triangulated with its own vertices (no shared verts, like SketchUp's exporter)
  * some faces with flipped normals (one whole wall, the ceiling, random faces elsewhere)
  * a few duplicated coplanar faces (z-fighting)
"""
import bpy, bmesh, random, json, os
from mathutils import Vector

random.seed(7)
HERE = os.path.dirname(os.path.abspath(__file__))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

MATS = {  # generic SketchUp-style names -> flat colour
    "Material1":  (0.86, 0.85, 0.82),  # walls
    "_Default":   (0.80, 0.80, 0.80),  # ceiling
    "Material3":  (0.55, 0.40, 0.26),  # floor
    "Material7":  (0.62, 0.62, 0.60),  # plinths
    "Color_M07":  (0.30, 0.30, 0.32),  # sculpture
    "Material12": (0.45, 0.31, 0.19),  # bench
    "Color_B02":  (0.08, 0.08, 0.08),  # frames
    "Color_A01":  (0.78, 0.55, 0.18),  # canvas ochre
    "Color_A02":  (0.12, 0.20, 0.38),  # canvas deep blue
    "Color_A03":  (0.65, 0.30, 0.20),  # canvas terracotta
    "Color_A04":  (0.45, 0.52, 0.42),  # canvas sage
    "Color_A05":  (0.20, 0.20, 0.22),  # canvas charcoal
    "Material22": (0.15, 0.15, 0.15),  # track rails + light cans
}
mat = {}
for n, c in MATS.items():
    m = bpy.data.materials.new(n); m.diffuse_color = (*c, 1)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*c, 1)
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    mat[n] = m

objs = []
counter = [100]
def gname(kind):
    counter[0] += random.randint(1, 9)
    return random.choice(["Group#", "Component#", "mesh", "Face"]) + str(counter[0]) if kind is None else kind + str(counter[0])

def box(center, size, matname, name=None):
    me = bpy.data.meshes.new("m"); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(center)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name or gname(None), me); bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat[matname]); objs.append(ob); return ob

W, D, H, T = 14.0, 9.0, 3.6, 0.2       # interior width (x), depth (y), height, wall thickness
hx, hy = W / 2, D / 2
# floor + ceiling slabs
box((0, 0, -0.1), (W + 2 * T, D + 2 * T, 0.2), "Material3")
ceiling = box((0, 0, H + 0.1), (W + 2 * T, D + 2 * T, 0.2), "_Default")
# outer walls (north, east, west full; south wall split around a 2 m doorway + lintel)
north = box((0, hy + T / 2, H / 2), (W + 2 * T, T, H), "Material1")
box((hx + T / 2, 0, H / 2), (T, D, H), "Material1")
west = box((-hx - T / 2, 0, H / 2), (T, D, H), "Material1")
sw = (W + 2 * T - 2.0) / 2
box((-1.0 - sw / 2, -hy - T / 2, H / 2), (sw, T, H), "Material1")
box((1.0 + sw / 2, -hy - T / 2, H / 2), (sw, T, H), "Material1")
box((0, -hy - T / 2, 2.6 + (H - 2.6) / 2), (2.0, T, H - 2.6), "Material1")
# free-standing partition
part = box((0, 0.8, 1.5), (6.0, 0.25, 3.0), "Material1")
# plinths + sculpture
for x in (-4.6, 4.6):
    box((x, -2.0, 0.5), (0.6, 0.6, 1.0), "Material7")
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.28, location=(-4.6, -2.0, 1.28))
s = bpy.context.active_object; s.name = gname("Component#"); s.data.materials.append(mat["Color_M07"]); objs.append(s)
bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.25, radius2=0.0, depth=0.6, location=(4.6, -2.0, 1.3))
s = bpy.context.active_object; s.name = gname("Component#"); s.data.materials.append(mat["Color_M07"]); objs.append(s)
# bench
box((0, -2.6, 0.43), (2.0, 0.5, 0.06), "Material12")
for x in (-0.85, 0.85):
    box((x, -2.6, 0.2), (0.08, 0.45, 0.40), "Material12")

# artworks: (centre, wall normal, w, h, canvas material)
ART = [
    ((-4.0, hy, 1.6), (0, -1, 0), 1.6, 1.1, "Color_A01"),
    (( 0.0, hy, 1.7), (0, -1, 0), 2.2, 1.4, "Color_A02"),
    (( 4.0, hy, 1.6), (0, -1, 0), 1.2, 1.5, "Color_A03"),
    (( 0.0, 0.8 - 0.125, 1.6), (0, -1, 0), 2.4, 1.3, "Color_A04"),
    ((hx, -1.5, 1.6), (-1, 0, 0), 1.3, 1.0, "Color_A05"),
    ((-hx, 1.8, 1.6), (1, 0, 0), 1.0, 1.3, "Color_A03"),
]
art_meta = []
for (c, n, w, h, cm) in ART:
    c, n = Vector(c), Vector(n)
    along = Vector((1, 0, 0)) if abs(n.y) > 0.5 else Vector((0, 1, 0))
    fd, fw = 0.05, 0.06                                   # frame depth, frame bar width
    base = c + n * (fd / 2)
    def sz(a, b, d):   # size in world axes: a along wall, b vertical, d along normal
        return (a if along.x else d, a if along.y else d, b)
    box(base + n * 0.0, sz(w - 2 * fw, h - 2 * fw, 0.025), cm)              # canvas
    box(base + Vector((0, 0, h / 2 - fw / 2)), sz(w, fw, fd), "Color_B02")  # frame top
    box(base - Vector((0, 0, h / 2 - fw / 2)), sz(w, fw, fd), "Color_B02")  # frame bottom
    box(base + along * (w / 2 - fw / 2), sz(fw, h - 2 * fw, fd), "Color_B02")
    box(base - along * (w / 2 - fw / 2), sz(fw, h - 2 * fw, fd), "Color_B02")
    # track-light can on a rail 1.5 m out from the artwork, under the ceiling
    lp = Vector((c.x, c.y, H - 0.25)) + n * 1.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.06, depth=0.18, location=lp)
    cyl = bpy.context.active_object; cyl.name = gname("Component#")
    cyl.rotation_euler = (c - lp).to_track_quat('-Z', 'Y').to_euler()
    cyl.data.materials.append(mat["Material22"]); objs.append(cyl)
    art_meta.append({"centre": list(c), "normal": list(n), "w": w, "h": h, "light": list(lp)})
# track rails
for y in (hy - 1.5, -0.8, 2.3):
    box((0, y, H - 0.03), (W - 1.0, 0.04, 0.04), "Material22")
box((hx - 1.5, 0, H - 0.03), (0.04, D - 1.0, 0.04), "Material22")
box((-hx + 1.5, 0, H - 0.03), (0.04, D - 1.0, 0.04), "Material22")

# ---- make it messy like SketchUp ------------------------------------------------------
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
flipped = 0; dup = 0
for o in objs:
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    whole = o in (ceiling, west) or (o is part)
    for f in list(bm.faces):
        if whole and (o is not part or f.normal.y > 0.5):   # partition: only its north face
            f.normal_flip(); flipped += 1
        elif not whole and random.random() < 0.06:
            f.normal_flip(); flipped += 1
    if o is north:   # duplicated coplanar faces
        for f in list(bm.faces)[:4]:
            nv = [bm.verts.new(v.co) for v in f.verts]; bm.faces.new(nv); dup += 1
    bmesh.ops.split_edges(bm, edges=bm.edges[:])          # every face owns its verts
    bm.to_mesh(o.data); bm.free()
# split the walls / ceiling / floor into loose ungrouped pieces (2-3 objects each)
bpy.ops.object.select_all(action='DESELECT')
for o in list(objs):
    if o.data.materials[0].name in ("Material1", "_Default", "Material3"):
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT')
        bpy.ops.object.mode_set(mode='OBJECT')
        for i, p in enumerate(o.data.polygons): p.select = (i % 3 == 0)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.name.endswith(".001"): o.name = gname("Face")

out = os.path.join(HERE, "gallery_sketchup.obj")
bpy.ops.wm.obj_export(filepath=out, export_materials=True, export_uv=False, export_normals=True,
                      export_triangulated_mesh=True, path_mode='STRIP')
tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
truth = {"objects": len(bpy.data.objects), "triangles": tris, "flipped_faces_injected": flipped,
         "duplicate_faces_injected": dup, "materials": list(MATS), "artworks": art_meta,
         "room": {"W": W, "D": D, "H": H, "T": T}}
json.dump(truth, open(os.path.join(HERE, "_truth.json"), "w"), indent=1)
print("SOURCE", truth["objects"], "objects", tris, "tris", flipped, "flipped", dup, "dup")
