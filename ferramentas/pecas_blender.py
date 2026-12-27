# Peças do Estica! no Blender: python3 ferramentas/pecas_blender.py public/modelos/estica.glb
# Gera 4 malhas com nome: tabuleiro, pino, peca, encaixe. As cores finais são dadas no jogo (Three.js).
# Medidas na escala do jogo: distância entre pinos = 1.
import bpy, sys, math
from mathutils import Vector

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(nome, cor, rugosidade=.4):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = cor + (1,); p.inputs['Roughness'].default_value = rugosidade
    return m

def fecha(o, nome, m, bevel=0, seg=2, liso=0):
    o.name = o.data.name = nome
    o.data.materials.clear(); o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40)
    if liso:
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = liso
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    for mod in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    o.select_set(False)
    return o

def torno(nome, perfil, m, seg=32, **kw):
    # perfil: lista (raio, altura) de baixo para cima; gira em volta do eixo Z
    vs, fs = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for r, z in perfil: vs.append((r * math.cos(a), r * math.sin(a), z))
    n = len(perfil)
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n - 1): fs.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    fs.append(tuple(i * n for i in reversed(range(seg))))           # tampa de baixo
    if perfil[-1][0] > 0: fs.append(tuple(i * n + n - 1 for i in range(seg)))  # tampa de cima
    me = bpy.data.meshes.new(nome); me.from_pydata(vs, [], fs); me.validate(); me.update()
    o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o)
    return fecha(o, nome, m, **kw)

def junta(nome, objs):
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = bpy.context.object; o.name = o.data.name = nome; o.select_set(False); return o

madeira = mat('madeira', (.62, .38, .18), .45)
plastico = mat('plastico', (.9, .9, .9), .28)
tab_mat = mat('tabuleiro', (.05, .03, .025), .3)
fundo = mat('encaixe', (.015, .01, .01), .6)

# Pino: base larga, haste, gola onde o elástico encaixa e cabeça arredondada
torno('pino', [(0, 0), (.12, 0), (.12, .03), (.085, .06), (.07, .1), (.068, .27), (.058, .30), (.06, .33),
               (.095, .35), (.1, .38), (.085, .42), (.05, .445), (0, .45)], madeira, seg=20)

# Peça (como a das fotos): gota de ponta para cima com cruz de aletas no topo e aba na base
corpo = torno('peca', [(0, 0), (.2, 0), (.235, .02), (.235, .045), (.2, .06), (.215, .1), (.2, .18),
                       (.16, .26), (.1, .33), (.04, .38), (0, .39)], plastico, seg=32)
aletas = []
for ang in (0, math.pi / 2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .3), rotation=(0, 0, ang))
    a = bpy.context.object; a.scale = (.34, .03, .16); bpy.ops.object.transform_apply(scale=True)
    # aleta afina para cima, acompanhando a gota
    for v in a.data.vertices:
        if v.co.z > .3: v.co.x *= .35
    aletas.append(fecha(a, 'aleta', plastico, bevel=.012, seg=2))
junta('peca', [corpo] + aletas)

# Encaixe: triângulo de quinas redondas, rebaixado (a ponta aponta para +Y)
r, raio = .42, .1
cant = [Vector((0, r)), Vector((-r * math.sin(math.radians(60)), -r / 2)), Vector((r * math.sin(math.radians(60)), -r / 2))]
cont = []
for i, c in enumerate(cant):
    dentro = c - c.normalized() * raio * 2
    a0 = math.atan2(c.y, c.x)
    for k in range(-4, 5):
        a = a0 + k * math.radians(15)
        cont.append(dentro + Vector((math.cos(a), math.sin(a))) * raio)
n = len(cont)
vs = [(p.x, p.y, 0) for p in cont] + [(p.x * .86, p.y * .86, -.03) for p in cont] + [(p.x * .86, p.y * .86, .012) for p in cont]
fs = [tuple(range(n, 2 * n))[::-1]]
fs += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
fs += [(2 * n + i, 2 * n + (i + 1) % n, (i + 1) % n, i) for i in range(n)]
me = bpy.data.meshes.new('encaixe'); me.from_pydata(vs, [], fs); me.validate(); me.update()
o = bpy.data.objects.new('encaixe', me); sc.collection.objects.link(o); fecha(o, 'encaixe', fundo)

# Tabuleiro: hexágono com moldura alta e campo um pouco mais baixo
def hexagono(nome, R, z0, z1, m, bevel):
    vs = [(R * math.cos(i * math.pi / 3), R * math.sin(i * math.pi / 3), z) for z in (z0, z1) for i in range(6)]
    fs = [tuple(range(5, -1, -1)), tuple(range(6, 12))] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)]
    me = bpy.data.meshes.new(nome); me.from_pydata(vs, [], fs); me.validate(); me.update()
    o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o); return fecha(o, nome, m, bevel=bevel, seg=3)
base = hexagono('base', 4.95, -.32, -.02, tab_mat, .1)
moldura = []
for i in range(6): # seis réguas da moldura, com quinas boleadas
    a, b = i * math.pi / 3, (i + 1) * math.pi / 3
    p, q = Vector((4.75 * math.cos(a), 4.75 * math.sin(a))), Vector((4.75 * math.cos(b), 4.75 * math.sin(b)))
    meio = (p + q) / 2; d = q - p
    bpy.ops.mesh.primitive_cube_add(size=1, location=(meio.x, meio.y, .02), rotation=(0, 0, math.atan2(d.y, d.x)))
    c = bpy.context.object; c.scale = (d.length + .32, .32, .1); bpy.ops.object.transform_apply(scale=True)
    moldura.append(fecha(c, 'moldura', tab_mat, bevel=.04, seg=3))
junta('tabuleiro', [base] + moldura)

for o in sc.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
for o in sc.objects: print(o.name, len(o.data.polygons), 'faces')
