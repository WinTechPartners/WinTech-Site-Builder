# Headless Blender hero render for the Farmhouse builder.
# Run: blender -b --factory-startup --python hero.py -- config.json
# config: {"scene":"devices|objects|abstract","primary":"#hex","second":"#hex","dark":"#hex",
#          "width":1344,"height":768,"samples":64,"seed":1,"out":"/abs/path/hero.png"}
# Builds a clean studio scene in the partner's brand colors: no text, no logos, no people.
# Works on Blender 3.4 (Debian bookworm) and 4.x: only Base Color, Metallic and Roughness are set.
import bpy, json, math, random, sys

cfg = json.load(open(sys.argv[sys.argv.index('--') + 1]))
rnd = random.Random(int(cfg.get('seed', 1)))

def rgb(h):
    h = h.lstrip('#')
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)

PRIMARY, SECOND, DARK = rgb(cfg['primary']), rgb(cfg['second']), rgb(cfg['dark'])

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = int(cfg.get('samples', 64))
scene.cycles.seed = int(cfg.get('seed', 1))
# Distro Blender builds ship without OpenImageDenoise, so noise is held down with
# adaptive sampling and clamped indirect light instead of a denoiser.
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.02
scene.cycles.sample_clamp_indirect = 3.0
scene.cycles.max_bounces = 6
scene.render.resolution_x, scene.render.resolution_y = int(cfg['width']), int(cfg['height'])
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.filepath = cfg['out']
try:
    scene.view_settings.view_transform = 'Filmic'
except Exception:
    pass
try:
    scene.view_settings.look = 'Medium High Contrast'
except Exception:
    pass

def material(name, color, metallic=0.0, rough=0.35, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = color
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    if emit is not None:
        for key in ('Emission Color', 'Emission'):
            if key in b.inputs:
                b.inputs[key].default_value = emit
                break
        if 'Emission Strength' in b.inputs:
            b.inputs['Emission Strength'].default_value = strength
    return m

def bevel(obj, width=0.04, segs=6):
    mod = obj.modifiers.new('bevel', 'BEVEL')
    mod.width, mod.segments = width, segs
    try:
        mod.limit_method = 'ANGLE'
    except Exception:
        pass
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj

def box(size, loc, mat, rot=(0, 0, 0), bw=0.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    return bevel(o, bw)

def cyl(r, depth, loc, mat, verts=96, bw=0.03):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc)
    o = bpy.context.object
    o.data.materials.append(mat)
    return bevel(o, bw)

def sphere(r, loc, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r, location=loc)
    o = bpy.context.object
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o

def torus(major, minor, loc, rot, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=128, minor_segments=32, location=loc, rotation=rot)
    o = bpy.context.object
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o

# Seamless studio backdrop: a floor plane that curves up into a back wall.
backdrop = material('backdrop', tuple(c * 0.9 for c in DARK[:3]) + (1.0,), 0.0, 0.6)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
floor = bpy.context.object
floor.scale = (40, 40, 1)
bpy.ops.object.transform_apply(scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.subdivide(number_cuts=40)
bpy.ops.object.mode_set(mode='OBJECT')
for v in floor.data.vertices:
    if v.co.y > 4:
        t = v.co.y - 4
        v.co.z = t * t * 0.25
floor.data.materials.append(backdrop)
for p in floor.data.polygons:
    p.use_smooth = True

brand = material('brand', PRIMARY, 0.15, 0.28)
second = material('second', SECOND, 0.1, 0.32)
satin = material('satin', (0.82, 0.83, 0.85, 1), 0.85, 0.22)
graphite = material('graphite', (0.035, 0.037, 0.042, 1), 0.4, 0.3)
glass = material('glass', (0.012, 0.013, 0.016, 1), 0.0, 0.06, emit=PRIMARY, strength=0.35)
plinth = material('plinth', (0.32, 0.33, 0.35, 1), 0.0, 0.45)

kind = cfg.get('scene', 'devices')
X = 1.2  # subject sits right of center, leaving calm space for the headline

if kind == 'devices':
    cyl(2.6, 0.35, (X, 0, 0.175), plinth)
    # laptop: base, hinge and an opened lid with a glowing (blank) screen
    base = box((2.4, 1.6, 0.08), (X - 0.2, -0.1, 0.39), satin, bw=0.03)
    lid = box((2.4, 0.06, 1.55), (X - 0.2, 0.68, 1.15), satin, rot=(math.radians(-18), 0, 0), bw=0.03)
    box((2.2, 0.02, 1.38), (X - 0.2, 0.63, 1.16), glass, rot=(math.radians(-18), 0, 0), bw=0.01)
    # phone standing beside it
    box((0.42, 0.06, 0.86), (X + 1.45, -0.55, 0.78), graphite, rot=(math.radians(-8), 0, math.radians(-25)), bw=0.05)
    box((0.38, 0.02, 0.8), (X + 1.44, -0.58, 0.785), glass, rot=(math.radians(-8), 0, math.radians(-25)), bw=0.02)
    # small network unit in the brand color, with status lights
    unit = box((1.0, 0.7, 0.22), (X - 1.55, -0.9, 0.46), brand, rot=(0, 0, math.radians(18)), bw=0.06)
    for i in range(4):
        sphere(0.025, (X - 1.9 + i * 0.12, -1.27 + i * 0.04, 0.5), material('led%d' % i, (0, 0, 0, 1), 0, 0.2, emit=SECOND, strength=8))
elif kind == 'objects':
    heights = [0.9, 1.5, 0.6]
    xs = [X - 1.5, X, X + 1.5]
    for x, h in zip(xs, heights):
        cyl(0.62, h, (x, rnd.uniform(-0.3, 0.3), h / 2), plinth, bw=0.02)
    sphere(0.5, (xs[0], 0, heights[0] + 0.5), brand)
    box((0.8, 0.8, 0.8), (xs[1], 0, heights[1] + 0.4), second, rot=(0, 0, math.radians(30)), bw=0.12)
    cyl(0.32, 1.1, (xs[2], 0, heights[2] + 0.55), satin, bw=0.08)
    torus(0.32, 0.08, (xs[2], 0, heights[2] + 1.18), (math.radians(90), 0, 0), brand)
else:  # abstract brand sculpture
    cyl(2.2, 0.3, (X, 0, 0.15), plinth)
    for i, (mat, r) in enumerate([(brand, 1.35), (second, 1.0), (satin, 0.68)]):
        torus(r, 0.11 + i * 0.02, (X, 0, 1.55), (math.radians(90), math.radians(rnd.uniform(-25, 25)), math.radians(15 + i * 35)), mat)
    sphere(0.36, (X, 0, 1.55), brand)
    box((0.5, 0.5, 0.5), (X - 1.7, -0.6, 0.55), second, rot=(0, 0, math.radians(25)), bw=0.1)

# Three-point studio light
def area(name, loc, rot, energy, size, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy, d.size, d.color = energy, size, color
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    return o

area('key', (X - 4, -4, 5), (math.radians(50), 0, math.radians(-45)), 900, 4)
area('fill', (X + 5, -3, 2.5), (math.radians(70), 0, math.radians(55)), 350, 5)
area('rim', (X + 1, 5, 4.5), (math.radians(-55), 0, math.radians(180)), 1100, 3, PRIMARY[:3])

world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = tuple(c * 0.5 for c in DARK[:3]) + (1.0,)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 50
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 4.0
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
cam.location = (0.3, -11.5, 3.6)
target = bpy.data.objects.new('target', None)
scene.collection.objects.link(target)
target.location = (0.3, 0, 0.95)
c = cam.constraints.new('TRACK_TO')
c.target = target
c.track_axis, c.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'
cam_data.dof.focus_object = target
cam_data.dof.focus_distance = 11.6

bpy.ops.render.render(write_still=True)
print('HERO_RENDERED', cfg['out'])
