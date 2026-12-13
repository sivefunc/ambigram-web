"""Generate the product stills from the actual editor meshes with Blender Cycles.
bun scripts/studio.ts && blender -b --factory-startup -t 6 -P scripts/studio.py
"""
from pathlib import Path
import math
import json
import bpy
import sys
from mathutils import Vector

def color(value):
    rgb = bytes.fromhex(value.lstrip('#'))
    return tuple(((v / 255 + .055) / 1.055) ** 2.4 for v in rgb) + (1,)

def material(value, print_lines=False):
    m = bpy.data.materials.new(name=value)
    nodes = m.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = color(value)
    shader.inputs['Roughness'].default_value = .42 if print_lines else .78
    if print_lines:
        link = m.node_tree.links.new
        pos = nodes.new('ShaderNodeNewGeometry')
        wave = nodes.new('ShaderNodeTexWave')
        wave.bands_direction = 'Z'
        wave.inputs['Scale'].default_value = 10.47
        link(pos.outputs['Position'],wave.inputs['Vector'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .22
        bump.inputs['Distance'].default_value = .024
        link(wave.outputs[0],bump.inputs['Height'])
        link(bump.outputs[0],shader.inputs['Normal'])
    return m

def aim(obj,target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

def lamp(location, size, power, tint):
    bpy.ops.object.light_add(type='AREA',location=location)
    light=bpy.context.object
    light.data.energy=power
    light.data.shape='DISK'
    light.data.size=size
    light.data.color=color(tint)[:3]
    aim(light,(0,0,10))

def shoot(i,proof):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.world=bpy.data.worlds.new("Sky")
    s.world.color=(.36,.37,.44)
    s.render.engine='CYCLES'
    s.cycles.samples=6 if proof else 24
    s.cycles.use_denoising=True
    s.cycles.max_bounces=5
    s.view_settings.view_transform='AgX'
    s.view_settings.look='AgX - Medium High Contrast'
    s.render.resolution_percentage=50 if proof else 100
    s.render.resolution_x=1200
    s.render.resolution_y=630 if i==3 else 1230
    s.render.image_settings.file_format='JPEG' if proof or i==3 else 'WEBP'
    s.render.image_settings.quality=93
    s.render.filepath=str(Path('test-results/studio/'+str(i)+'.jpg' if proof else ('public/share.jpg' if i==3 else 'src/site/studio-'+str(i)+'.webp')).resolve())
    data=json.loads(Path('test-results/studio/'+str(i)+'.json').read_text())
    def vectors(key):
        a = data[key]
        return list(zip(a[::3],a[1::3],a[2::3]))
    geom=bpy.data.meshes.new("Ambigram")
    coords=vectors('positions')
    geom.from_pydata(coords,[],vectors('indices'))
    geom.update()
    shape=bpy.data.objects.new('Print',geom)
    s.collection.objects.link(shape)
    for hexcolor in data['colors']:
        geom.materials.append(material(hexcolor,True))
    geom.polygons.foreach_set('material_index',data['materials'])
    bevel=shape.modifiers.new(name='Edge highlights',type='BEVEL')
    bevel.width=.095
    bevel.segments=2
    bevel.use_clamp_overlap=False
    bevel.angle_limit=.78
    tones=['f7aca1','83b3ee','c8b7f4','ffe2b7']
    bpy.ops.mesh.primitive_plane_add(size=9000,location=(0,0,-.015))
    floor=bpy.context.object
    floor.data.materials.append(material(tones[i]))
    azimuth=[.145,.25,1.42,.09][i]
    elevation=[.405,.32,.38,.16][i]
    v=Vector((math.sin(azimuth)*math.cos(elevation),-math.cos(azimuth)*math.cos(elevation),math.sin(elevation)))
    right=Vector((math.cos(azimuth),math.sin(azimuth),0))
    up=v.cross(right)
    def span(axis):
        a=[axis.dot(Vector(p)) for p in coords]
        return (min(a)+max(a))/2,max(a)-min(a)
    cx,width=span(right)
    cy,height=span(up)
    w=max(width,height*s.render.resolution_x/s.render.resolution_y)*1.16
    target=cx*right+cy*up
    bpy.ops.object.camera_add(location=target+v*510)
    cam=bpy.context.object
    s.camera=cam
    cam.data.type='ORTHO'
    cam.data.ortho_scale=w*s.render.resolution_y/s.render.resolution_x if i!=3 else w
    cam.data.clip_end=4000
    aim(cam,target)
    lamp((-150,-100,230),80,1450000,'fff1dd')
    lamp((60,160,130),110,960000,'fff5ea')
    lamp((160,-180,65),130,440000,'e3edff')
    # Two flags outside the crop cast diagonal studio shadows on the paper.
    for offset in (-1,1):
        spot=target+offset*up*w*.68
        spot.z=0
        pos=spot.lerp(Vector((-150,-100,230)),.44)
        bpy.ops.mesh.primitive_cube_add(location=pos)
        flag=bpy.context.object
        flag.scale=(210,20,1)
        flag.rotation_euler=(0,0,azimuth+.5)
        flag.visible_camera=False
    bpy.ops.render.render(write_still=True)

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for idx in ([3] if 'share' in args else range(4)):
    shoot(idx,'proof' in args)
