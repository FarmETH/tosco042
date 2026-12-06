"""
SketchUp .obj  ->  web-ready .glb   (repeatable Blender pipeline)
=================================================================

Run headless (about 2-3 minutes on an M4 Pro, most of it the Cycles bake):

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python pipeline.py -- \
        [--src source/gallery_sketchup.obj] [--out .] [--samples 96] [--scale 1.0] [--quick]

Steps (each one is a function below, run in this order by main()):

  1  import        Import the .obj. Export a straight, unfixed conversion as gallery_before.glb
                   (the "before" in index.html) and record its stats.
  2  clean         Join everything, merge SketchUp's split vertices, delete duplicate faces and
                   faces nobody can see (floor underside, roof top).
  3  organise      Split by material, rename generic SketchUp materials to real mesh names using
                   MATERIAL_MAP, one collection per material group.
  4  normals       Recalculate normals outside on every mesh and count faces that were flipped.
  5  collision     Low-poly *_COL boxes (axis-aligned bounds per loose part) in a Collision collection.
  6  uv            UVMap = world-scale box mapping for tiling PBR maps; Lightmap = unique UVs for baking.
  7  pbr           Principled materials from CC0 Poly Haven maps (diffuse, roughness, normal), tinted
                   with the original SketchUp colour so the client's colour intent survives.
  8  lighting      Gallery lighting: one track spot per artwork (aimed at the canvas centre from the
                   ceiling track), two soft ceiling fills, dim world. Values in LIGHTING are the
                   place to apply the client's lighting notes.
  9  bake          Cycles bake (diffuse: direct + indirect + colour, so soft AO and bounce light are
                   included) into <Mesh>_BaseColor.jpg on the Lightmap UVs.
  10 finalise      One material per mesh: baked base colour + tiled roughness/normal, textures named
                   <Mesh>_BaseColor / <Mesh>_Roughness / <Mesh>_Normal. Name check.
  11 export        gallery.glb (Draco geometry, WebP textures), gallery.blend, report.json, stats.js.

To run it on the real client model: point --src at their .obj, edit MATERIAL_MAP (their material
names -> mesh name + PBR set) and LIGHTING, run again. Everything else is automatic.
Textures: CC0 Poly Haven (see https://polyhaven.com/license).
"""
import bpy, bmesh, os, sys, json, time, math, fnmatch, shutil
from mathutils import Vector

# ----------------------------------------------------------------------------------------------
# configuration
# ----------------------------------------------------------------------------------------------
HERE = os.path.dirname(os.path.abspath(__file__))
TEXLIB = os.environ.get("TEXLIB", "./polyhaven_textures")  # folder of Poly Haven CC0 textures

# source material name pattern -> (mesh name, PBR set). First match wins.
MATERIAL_MAP = [
    ("Material1",  "Walls"),
    ("_Default",   "Ceiling"),
    ("Material3",  "Floor"),
    ("Material7",  "Plinths"),
    ("Color_M07",  "Sculptures"),
    ("Material12", "Bench"),
    ("Color_B02",  "Frames"),
    ("Color_A0*",  "Artworks"),
    ("Material22", "TrackLights"),
]
# mesh name -> PBR + bake settings
#   tex:   Poly Haven set;  tile: metres per texture repeat;  tint: 'kd' = soft-light the texture
#   over the original SketchUp colour, None = texture colour as is;  bake: lightmap resolution;
#   detail: resolution of the tiled roughness/normal maps kept in the .glb (0 = none)
#   collide: 'parts' = one box per loose part, 'whole' = one box for the mesh, None = no collision
PBR = {
    "Walls":       dict(tex="plastered_wall",    tile=2.5, tint="kd", tint_fac=0.85, nrm=0.5, bake=2048, detail=1024, collide="parts"),
    "Ceiling":     dict(tex="plastered_wall",    tile=2.5, tint="kd", tint_fac=0.9,  nrm=0.3, bake=1024, detail=512,  collide=None),
    "Floor":       dict(tex="laminate_floor_02", tile=2.0, tint=None,                nrm=0.8, bake=2048, detail=1024, collide="parts"),
    "Plinths":     dict(tex="brushed_concrete",  tile=1.0, tint="kd", tint_fac=0.7,  nrm=0.6, bake=512,  detail=512,  collide="parts"),
    "Sculptures":  dict(tex="concrete_floor_02", tile=0.6, tint="kd", tint_fac=0.6,  nrm=0.8, bake=512,  detail=512,  collide=None),
    "Bench":       dict(tex="oak_veneer_01",     tile=1.0, tint=None,                nrm=0.6, bake=512,  detail=512,  collide="whole"),
    "Frames":      dict(tex="oak_veneer_01",     tile=0.8, tint="kd", tint_fac=0.8,  nrm=0.5, bake=1024, detail=512,  collide=None),
    "Artworks":    dict(tex="cotton_jersey",     tile=0.4, tint="kd", tint_fac=0.92, nrm=0.6, bake=1024, detail=512,  collide=None),
    "TrackLights": dict(tex="metal_plate",       tile=0.5, tint="kd", tint_fac=0.9,  nrm=0.0, bake=256,  detail=0,    collide=None),
}
LIGHTING = dict(
    spot_watts=70, spot_colour=(1.0, 0.89, 0.76), spot_out=1.5, spot_drop=0.25, spot_blend=0.35,
    fill_watts=260, fill_colour=(1.0, 0.97, 0.93), world=(0.30, 0.31, 0.33),
)
EYE_HEIGHT = 1.6
CULL_HIDDEN = True       # delete floor underside / roof top faces

# ----------------------------------------------------------------------------------------------
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default):
    return type(default)(args[args.index(name) + 1]) if name in args else default
SRC = os.path.join(HERE, arg("--src", "source/gallery_sketchup.obj"))
OUT = os.path.join(HERE, arg("--out", "."))
SAMPLES = arg("--samples", 96)
SCALE = arg("--scale", 1.0)              # e.g. 0.0254 if the SketchUp export is in inches
QUICK = "--quick" in args                # tiny bakes, for testing the script
TEX_OUT = os.path.join(OUT, "textures")

REPORT = {"steps": [], "meshes": {}, "collision": [], "lights": [], "files": {}}
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print("[pipeline]", s); LOG.append(s)

def step(fn):
    def run(*a, **k):
        t = time.time(); log(f"--- {fn.__name__}"); r = fn(*a, **k)
        REPORT["steps"].append({"step": fn.__name__, "seconds": round(time.time() - t, 2),
                                "doc": (fn.__doc__ or "").strip()})
        return r
    return run

def meshes(col=None):
    obs = col.objects if col else bpy.context.scene.objects
    return [o for o in obs if o.type == 'MESH']

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

def select_only(obs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or (obs[0] if obs else None)

def kb(path):
    return round(os.path.getsize(path) / 1024, 1)

def glb_export(path, objs, draco=False, images='WEBP', quality=82):
    select_only(objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_extras=True,
                              export_image_format=images, export_image_quality=quality,
                              export_draco_mesh_compression_enable=draco,
                              export_draco_mesh_compression_level=7, export_lights=False,
                              export_cameras=False)
    return kb(path)

# ----------------------------------------------------------------------------------------------
@step
def import_obj():
    """Import the SketchUp .obj and export an unfixed straight conversion for comparison."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.wm.obj_import(filepath=SRC, global_scale=SCALE)
    obs = meshes()
    mats = sorted({s.material.name for o in obs for s in o.material_slots if s.material})
    for m in bpy.data.materials:
        m.use_backface_culling = True          # web engines cull back faces; show what they show
    mtl = SRC[:-4] + ".mtl"
    before = {"objects": len(obs), "triangles": sum(tris(o) for o in obs), "materials": len(mats),
              "material_names": mats, "textures": 0, "obj_kb": kb(SRC),
              "mtl_kb": kb(mtl) if os.path.exists(mtl) else 0,
              "object_names_sample": sorted(o.name for o in obs)[:8]}
    before["glb_kb"] = glb_export(os.path.join(OUT, "gallery_before.glb"), obs, images='NONE')
    REPORT["before"] = before
    select_only(obs)            # the importer rotates objects to Z-up; bake that into the mesh data
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    log("before:", before["objects"], "objects,", before["triangles"], "tris,", len(mats), "materials")

@step
def clean():
    """Join all loose SketchUp geometry, merge split vertices, delete duplicate and never-seen faces."""
    obs = meshes()
    select_only(obs); bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = "Gallery"
    me = o.data
    if me.has_custom_normals:
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.mode_set(mode='OBJECT')
    bm = bmesh.new(); bm.from_mesh(me)
    # duplicate faces first (same corner positions), before merging makes them collapse silently
    seen, dups = set(), []
    for f in bm.faces:
        key = frozenset(tuple(round(c, 4) for c in v.co) for v in f.verts)
        if key in seen: dups.append(f)
        else: seen.add(key)
    bmesh.ops.delete(bm, geom=dups, context='FACES')
    v0 = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0005)
    merged = v0 - len(bm.verts)
    # faces nobody can see: the underside of the floor slab and the top of the roof/ceiling slab
    # (they would only waste lightmap space). CULL_HIDDEN = False keeps them.
    hidden = []
    if CULL_HIDDEN:
        zs = [v.co.z for v in bm.verts]; z0, z1 = min(zs), max(zs)
        hidden = [f for f in bm.faces if all(abs(v.co.z - z0) < 1e-3 for v in f.verts)
                  or all(abs(v.co.z - z1) < 1e-3 for v in f.verts)]
        bmesh.ops.delete(bm, geom=hidden, context='FACES_ONLY')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(me); bm.free()
    REPORT["clean"] = {"vertices_merged": merged, "duplicate_faces_removed": len(dups),
                       "loose_vertices_removed": len(loose),
                       "hidden_faces_removed": len(hidden)}
    log("merged", merged, "verts; removed", len(dups), "duplicate faces,", len(hidden), "never-seen faces")

@step
def organise():
    """Split by material and rename to real names; one collection per material group."""
    o = bpy.data.objects["Gallery"]
    select_only([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    groups = {}
    for ob in meshes():
        src = ob.material_slots[0].material.name if ob.material_slots else "_none"
        target = next((t for pat, t in MATERIAL_MAP if fnmatch.fnmatch(src, pat)), None)
        if target is None:
            target = "Misc"; log("WARNING unmapped material", src, "-> Misc")
        groups.setdefault(target, []).append(ob)
    root = bpy.context.scene.collection
    for target, obs in groups.items():
        select_only(obs); bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = ob.data.name = target
        col = bpy.data.collections.new("MAT_" + target); root.children.link(col)
        for c in ob.users_collection: c.objects.unlink(ob)
        col.objects.link(ob)
        REPORT["meshes"][target] = {"source_materials": sorted(s.material.name for s in ob.material_slots),
                                    "collection": col.name}
    log("meshes:", ", ".join(f"{k} <- {v['source_materials']}" for k, v in REPORT["meshes"].items()))

@step
def normals():
    """Recalculate normals outside on every mesh; count how many faces were flipped."""
    total = 0
    for ob in meshes():
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
        old = [f.normal.copy() for f in bm.faces]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.normal_update()
        flipped = sum(1 for f, n in zip(bm.faces, old) if f.normal.dot(n) < 0)
        bm.to_mesh(ob.data); bm.free()
        ob.data.shade_smooth(); ob.data.set_sharp_from_angle(angle=math.radians(35))
        REPORT["meshes"][ob.name]["normals_flipped"] = flipped
        total += flipped
    REPORT["normals_flipped_total"] = total
    log("faces flipped back:", total)

def loose_parts(ob):
    """Parts = faces connected through manifold edges (2 faces). Boxes that only touch at a
    corner edge after the vertex merge (wall meets wall) stay separate parts."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    seen, parts = set(), []
    for f0 in bm.faces:
        if f0.index in seen: continue
        stack, pts = [f0], []
        seen.add(f0.index)
        while stack:
            f = stack.pop(); pts += [ob.matrix_world @ v.co for v in f.verts]
            for e in f.edges:
                if len(e.link_faces) != 2: continue
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); stack.append(g)
        parts.append(pts)
    bm.free(); return parts

def aabb(points):
    lo = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    hi = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    return lo, hi

@step
def collision():
    """Low-poly box collision meshes (*_COL) in a Collision collection."""
    col = bpy.data.collections.new("Collision"); bpy.context.scene.collection.children.link(col)
    m = bpy.data.materials.new("M_Collision")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (0.1, 0.85, 0.6, 1); p.inputs["Alpha"].default_value = 0.0
    for name, spec in PBR.items():
        ob = bpy.data.objects.get(name)
        if not ob or not spec.get("collide"): continue
        parts = loose_parts(ob)
        boxes = [aabb(sum(parts, []))] if spec["collide"] == "whole" else [aabb(p) for p in parts]
        for i, (lo, hi) in enumerate(boxes, 1):
            me = bpy.data.meshes.new(f"{name}_{i:02d}_COL"); bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.0)
            for v in bm.verts:
                v.co = Vector(((lo.x + hi.x) / 2 + v.co.x * (hi.x - lo.x), (lo.y + hi.y) / 2 + v.co.y * (hi.y - lo.y),
                               (lo.z + hi.z) / 2 + v.co.z * (hi.z - lo.z)))
            bm.to_mesh(me); bm.free()
            c = bpy.data.objects.new(me.name, me); col.objects.link(c)
            c.data.materials.append(m); c.display_type = 'WIRE'; c["collision"] = True
            c.hide_render = True
            # glTF space (Y up): x, z_blender, -y_blender
            REPORT["collision"].append({"name": c.name, "tris": 12,
                "min": [round(lo.x, 3), round(lo.z, 3), round(-hi.y, 3)],
                "max": [round(hi.x, 3), round(hi.z, 3), round(-lo.y, 3)]})
    log(len(REPORT["collision"]), "collision boxes")

@step
def uvs():
    """UVMap: world-scale box mapping for tiling maps. Lightmap: unique non-overlapping UVs for the bake."""
    for ob in meshes():
        if ob.name not in PBR: continue
        tile = PBR[ob.name]["tile"]
        me = ob.data
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        me.uv_layers.new(name="UVMap"); me.uv_layers.new(name="Lightmap")
        bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv["UVMap"]
        for f in bm.faces:
            n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                c = ob.matrix_world @ l.vert.co
                u, v = {0: (c.y, c.z), 1: (c.x, c.z), 2: (c.x, c.y)}[ax]
                l[uv].uv = (u / tile, v / tile)
        bm.to_mesh(me); bm.free()
        me.uv_layers.active = me.uv_layers["Lightmap"]
        select_only([ob]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        res = PBR[ob.name]["bake"]
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=6 / res, area_weight=0.0,
                                 scale_to_bounds=False)
        bpy.ops.uv.pack_islands(rotate=True, margin=6 / res)
        bpy.ops.object.mode_set(mode='OBJECT')
        me.uv_layers.active = me.uv_layers["UVMap"]
        for l in me.uv_layers: l.active_render = (l.name == "UVMap")

def prepared(texset, kind, res, dst_name):
    """Copy a Poly Haven map at the target resolution into textures/ under the mesh's name."""
    names = {"diff": ["diff_4k", "albedo_4k"], "nor": ["nor_gl_2k"], "rough": ["rough_2k"]}[kind]
    src = next(os.path.join(TEXLIB, texset, f"{texset}_{n}.jpg") for n in names
               if os.path.exists(os.path.join(TEXLIB, texset, f"{texset}_{n}.jpg")))
    dst = os.path.join(TEX_OUT, dst_name + ".jpg")
    if not os.path.exists(dst):
        img = bpy.data.images.load(src); img.scale(res, res)
        img.filepath_raw = dst; img.file_format = 'JPEG'; img.save(); bpy.data.images.remove(img)
    img = bpy.data.images.load(dst, check_existing=True); img.name = dst_name
    if kind != "diff": img.colorspace_settings.name = "Non-Color"
    return img

def node(nt, kind, x, y, **kw):
    n = nt.nodes.new(kind); n.location = (x, y)
    for k, v in kw.items(): setattr(n, k, v)
    return n

def sock(n, name, typ=None, out=False):
    return next(s for s in (n.outputs if out else n.inputs) if s.name == name and (typ is None or s.type == typ))

@step
def pbr():
    """Principled PBR materials from CC0 Poly Haven maps, tinted with the original SketchUp colour."""
    os.makedirs(os.path.join(TEX_OUT, "source"), exist_ok=True)
    for ob in meshes():
        spec = PBR.get(ob.name)
        if not spec: continue
        det = spec["detail"] or 256
        diff = prepared(spec["tex"], "diff", 1024, f"source/{spec['tex']}_diff_1k")
        rough = prepared(spec["tex"], "rough", det, f"{ob.name}_Roughness")
        nor = prepared(spec["tex"], "nor", det, f"{ob.name}_Normal") if spec["nrm"] else None
        for slot in ob.material_slots:
            src = slot.material
            kd = tuple(src.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value) \
                if src.node_tree and "Principled BSDF" in src.node_tree.nodes else (*src.diffuse_color[:3], 1)
            m = bpy.data.materials.new(f"PBR_{ob.name}_{src.name}"); m.use_nodes = True
            nt = m.node_tree; P = nt.nodes["Principled BSDF"]
            uv = node(nt, "ShaderNodeUVMap", -1100, 0, uv_map="UVMap")
            d = node(nt, "ShaderNodeTexImage", -800, 300, image=diff); nt.links.new(uv.outputs[0], d.inputs[0])
            if spec["tint"]:
                mix = node(nt, "ShaderNodeMix", -450, 300, data_type='RGBA', blend_type='SOFT_LIGHT')
                sock(mix, "Factor", 'VALUE').default_value = spec["tint_fac"]
                sock(mix, "A", 'RGBA').default_value = kd
                nt.links.new(d.outputs[0], sock(mix, "B", 'RGBA'))
                # soft light keeps the SketchUp colour and takes the texture's variation
                nt.links.new(sock(mix, "Result", 'RGBA', out=True), P.inputs["Base Color"])
            else:
                nt.links.new(d.outputs[0], P.inputs["Base Color"])
            r = node(nt, "ShaderNodeTexImage", -800, 0, image=rough); nt.links.new(uv.outputs[0], r.inputs[0])
            nt.links.new(r.outputs[0], P.inputs["Roughness"])
            if nor:
                nimg = node(nt, "ShaderNodeTexImage", -800, -300, image=nor); nt.links.new(uv.outputs[0], nimg.inputs[0])
                nm = node(nt, "ShaderNodeNormalMap", -450, -300, uv_map="UVMap")
                nm.inputs["Strength"].default_value = spec["nrm"]
                nt.links.new(nimg.outputs[0], nm.inputs["Color"]); nt.links.new(nm.outputs[0], P.inputs["Normal"])
            slot.material = m
        log("PBR", ob.name, "<-", spec["tex"])

@step
def lighting():
    """Track spots aimed at each artwork, soft ceiling fills, dim world."""
    L = LIGHTING
    col = bpy.data.collections.new("Lights"); bpy.context.scene.collection.children.link(col)
    floor, ceil = bpy.data.objects["Floor"], bpy.data.objects.get("Ceiling")
    flo, fhi = aabb([floor.matrix_world @ v.co for v in floor.data.vertices])
    centre = (flo + fhi) / 2
    ceiling_z = min((ceil.matrix_world @ v.co).z for v in ceil.data.vertices) if ceil else 3.0
    for i, part in enumerate(loose_parts(bpy.data.objects["Artworks"]), 1):
        lo, hi = aabb(part); c = (lo + hi) / 2; size = hi - lo
        thin = min(range(2), key=lambda k: size[k])           # the canvas's thin horizontal axis
        n = Vector((0, 0, 0)); n[thin] = 1 if centre[thin] > c[thin] else -1
        can = Vector((c.x, c.y, ceiling_z - L["spot_drop"])) + n * L["spot_out"]
        d = (c - can).normalized(); pos = can + d * 0.12
        lt = bpy.data.lights.new(f"Spot_Artwork_{i:02d}", 'SPOT')
        lt.energy = L["spot_watts"]; lt.color = L["spot_colour"]; lt.shadow_soft_size = 0.05
        diag = math.hypot(max(size[0], size[1]), size[2])
        lt.spot_size = 2 * math.atan((diag / 2 + 0.35) / (c - pos).length); lt.spot_blend = L["spot_blend"]
        lo_ = bpy.data.objects.new(lt.name, lt); col.objects.link(lo_)
        lo_.location = pos; lo_.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        REPORT["lights"].append({"name": lt.name, "type": "spot", "watts": lt.energy,
                                 "cone_deg": round(math.degrees(lt.spot_size), 1)})
    W, D = fhi.x - flo.x, fhi.y - flo.y
    for i, x in enumerate((centre.x - W / 4, centre.x + W / 4), 1):
        lt = bpy.data.lights.new(f"Fill_Ceiling_{i:02d}", 'AREA'); lt.shape = 'RECTANGLE'
        lt.size, lt.size_y = W / 2.6, D / 1.8; lt.energy = L["fill_watts"]; lt.color = L["fill_colour"]
        o = bpy.data.objects.new(lt.name, lt); col.objects.link(o); o.location = (x, centre.y, ceiling_z - 0.02)
        REPORT["lights"].append({"name": lt.name, "type": "area", "watts": lt.energy})
    w = bpy.context.scene.world or bpy.data.worlds.new("World"); bpy.context.scene.world = w
    w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (*L["world"], 1)
    # light cans and rails must not shadow the spots that sit inside them
    if "TrackLights" in bpy.data.objects: bpy.data.objects["TrackLights"].visible_shadow = False
    log(len(REPORT["lights"]), "lights")

@step
def bake():
    """Cycles bake: diffuse direct + indirect + colour into <Mesh>_BaseColor on the Lightmap UVs."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for dv in prefs.devices: dv.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        log("GPU not available, baking on CPU:", e)
    sc.cycles.samples = 8 if QUICK else SAMPLES
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 1
    sc.cycles.sample_clamp_indirect = 3.0
    sc.render.bake.margin = 8; sc.render.bake.use_clear = True
    REPORT["bake"] = {"type": "DIFFUSE (direct + indirect + colour)", "samples": sc.cycles.samples, "maps": {}}
    for ob in meshes():
        if ob.name not in PBR: continue
        res = 128 if QUICK else PBR[ob.name]["bake"]
        name = f"{ob.name}_BaseColor"
        img = bpy.data.images.new(name, res, res, alpha=False)
        for slot in ob.material_slots:
            nt = slot.material.node_tree
            uv = node(nt, "ShaderNodeUVMap", -1100, -700, uv_map="Lightmap")
            t = node(nt, "ShaderNodeTexImage", -800, -700, image=img); t.name = "BAKE"
            nt.links.new(uv.outputs[0], t.inputs[0]); nt.nodes.active = t
        uvl = ob.data.uv_layers                       # the bake lays out on the active UV map
        uvl.active = uvl["Lightmap"]; uvl["Lightmap"].active_render = True
        select_only([ob]); t0 = time.time()
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'}, margin=8, use_clear=True)
        path = os.path.join(TEX_OUT, name + ".jpg")
        img.filepath_raw = path; img.file_format = 'JPEG'; img.save()
        uvl.active = uvl["UVMap"]; uvl["UVMap"].active_render = True
        REPORT["bake"]["maps"][ob.name] = {"res": res, "seconds": round(time.time() - t0, 1)}
        log("baked", name, res, f"{time.time() - t0:.1f}s")

@step
def finalise():
    """One material per mesh: baked base colour + tiled roughness/normal; texture names match mesh names."""
    for ob in meshes():
        if ob.name not in PBR: continue
        spec = PBR[ob.name]
        old = ob.material_slots[0].material.node_tree
        rough = next(n.image for n in old.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.name.endswith("_Roughness"))
        nor = next((n.image for n in old.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.name.endswith("_Normal")), None)
        base = bpy.data.images[f"{ob.name}_BaseColor"]
        m = bpy.data.materials.new(f"M_{ob.name}"); m.use_nodes = True; m.use_backface_culling = True
        nt = m.node_tree; P = nt.nodes["Principled BSDF"]
        lm = node(nt, "ShaderNodeUVMap", -1100, 300, uv_map="Lightmap")
        uv = node(nt, "ShaderNodeUVMap", -1100, -100, uv_map="UVMap")
        b = node(nt, "ShaderNodeTexImage", -800, 300, image=base); nt.links.new(lm.outputs[0], b.inputs[0])
        nt.links.new(b.outputs[0], P.inputs["Base Color"])
        if spec["detail"]:
            r = node(nt, "ShaderNodeTexImage", -800, 0, image=rough); nt.links.new(uv.outputs[0], r.inputs[0])
            nt.links.new(r.outputs[0], P.inputs["Roughness"])
        else:
            P.inputs["Roughness"].default_value = 0.45
        if nor and spec["detail"]:
            n = node(nt, "ShaderNodeTexImage", -800, -300, image=nor); nt.links.new(uv.outputs[0], n.inputs[0])
            nm = node(nt, "ShaderNodeNormalMap", -450, -300, uv_map="UVMap"); nm.inputs["Strength"].default_value = spec["nrm"]
            nt.links.new(n.outputs[0], nm.inputs["Color"]); nt.links.new(nm.outputs[0], P.inputs["Normal"])
        ob.data.materials.clear(); ob.data.materials.append(m)
        used = [base] + ([rough] if spec["detail"] else []) + ([nor] if nor and spec["detail"] else [])
        texs = []
        for im in used:
            p = bpy.path.abspath(im.filepath_raw or im.filepath)
            texs.append({"name": im.name, "res": f"{im.size[0]}x{im.size[1]}", "jpg_kb": kb(p),
                         "uv": "Lightmap" if im is base else "UVMap"})
        bad = [t["name"] for t in texs if not t["name"].startswith(ob.name + "_")]
        assert not bad, f"texture names do not match mesh {ob.name}: {bad}"
        info = REPORT["meshes"][ob.name]
        info.update({"triangles": tris(ob), "material": m.name, "pbr_source": spec["tex"], "textures": texs,
                     "collision_boxes": sum(1 for c in REPORT["collision"] if c["name"].startswith(ob.name + "_"))})
    # tidy: drop the intermediate materials and the original SketchUp ones
    for m in list(bpy.data.materials):
        if m.users == 0: bpy.data.materials.remove(m)
    log("name check passed: every texture starts with its mesh name")

@step
def export():
    """gallery.glb (Draco + WebP), size comparisons, gallery.blend, report.json, stats.js."""
    render = [o for o in meshes() if not o.get("collision")]
    cols = [o for o in meshes() if o.get("collision")]
    tmp = os.path.join(OUT, "_tmp.glb")
    sizes = {"no_compression_kb": glb_export(tmp, render + cols, draco=False, images='JPEG', quality=88)}
    sizes["draco_jpeg_kb"] = glb_export(tmp, render + cols, draco=True, images='JPEG', quality=88)
    sizes["geometry_only_raw_kb"] = glb_export(tmp, render + cols, draco=False, images='NONE')
    sizes["geometry_only_draco_kb"] = glb_export(tmp, render + cols, draco=True, images='NONE')
    os.remove(tmp)
    final = os.path.join(OUT, "gallery.glb")
    sizes["final_kb"] = glb_export(final, render + cols, draco=True, images='WEBP', quality=82)
    REPORT["files"]["glb_sizes"] = sizes
    bpy.ops.file.make_paths_relative()
    blend = os.path.join(OUT, "gallery.blend")
    for c in cols: c.hide_set(False)
    bpy.context.preferences.filepaths.save_version = 0      # no gallery.blend1 backups
    bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True, relative_remap=True)
    REPORT["files"]["blend_kb"] = kb(blend)
    b = REPORT["before"]
    REPORT["after"] = {"objects": len(render), "triangles": sum(tris(o) for o in render),
                       "materials": len(render), "collision_meshes": len(cols),
                       "collision_triangles": 12 * len(cols),
                       "textures": sum(len(v.get("textures", [])) for v in REPORT["meshes"].values()),
                       "glb_kb": sizes["final_kb"]}
    tex_dir = sum(os.path.getsize(os.path.join(TEX_OUT, f)) for f in os.listdir(TEX_OUT) if f.endswith(".jpg"))
    REPORT["files"]["textures_folder_kb"] = round(tex_dir / 1024, 1)
    log("glb", sizes, "| before obj", b["obj_kb"], "KB")

def main():
    t = time.time()
    os.makedirs(TEX_OUT, exist_ok=True)
    for f in os.listdir(TEX_OUT):
        if f.endswith(".jpg"): os.remove(os.path.join(TEX_OUT, f))   # names may change between runs
    REPORT.update({"source": os.path.relpath(SRC, OUT), "blender": bpy.app.version_string,
                   "samples": SAMPLES, "quick": QUICK})
    import_obj(); clean(); organise(); normals(); collision(); uvs(); pbr(); lighting(); bake(); finalise(); export()
    REPORT["runtime_seconds"] = round(time.time() - t, 1); REPORT["log"] = LOG
    json.dump(REPORT, open(os.path.join(OUT, "report.json"), "w"), indent=1)
    open(os.path.join(OUT, "stats.js"), "w").write("window.PIPELINE_REPORT = " + json.dumps(REPORT) + ";\n")
    log(f"done in {REPORT['runtime_seconds']}s")

main()
