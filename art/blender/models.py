"""Deterministic skill props. All authored coordinates use Y-up, with +Z forward.

Run with Blender 5.3:
    blender -b --factory-startup -P art/blender/models.py
Use a trailing "-- --export-only" to skip rendering when iterating on geometry.
"""
from math import atan2, cos, pi, sin, sqrt, tau
from pathlib import Path
from random import Random
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt, tessellate_polygon

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from export import run


def rgb(hexcode, glow=0):
    return (*bytes.fromhex(hexcode), glow)


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(4))


def tint(color, factor):
    return (*(min(255, value * factor) for value in color[:3]), color[3])


def unit(t):
    return max(0, min(1, t))


def ease(t):
    t = unit(t)
    return t*t*(3 - 2*t)


def ellipse(x, y, z, rx, ry, count=32, phase=0):
    return [(x + rx*cos(tau*i/count+phase), y + ry*sin(tau*i/count+phase), z)
            for i in range(count)]


def line(a, b, t):
    return Vector(a).lerp(Vector(b), t)


def curve(points, subdivisions=4):
    """Catmull–Rom samples interpolating a small set of control points."""
    controls = [Vector(p) for p in (points[0], *points, points[-1])]
    output = []
    for j in range(1, len(controls)-2):
        a, b, c, d = controls[j-1:j+3]
        for i in range(subdivisions):
            t = i/subdivisions
            output.append(0.5 * (2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t
                                 + (-a+3*b-3*c+d)*t*t*t))
    return [*output, controls[-1]]


class Model:
    def __init__(self):
        self.points = []
        self.colors = []
        self.faces = []
        self.groups = []
        self.morphs = {}

    def vertex(self, point, color, group):
        self.points.append(tuple(point))
        self.colors.append(color)
        self.groups.append(group)
        return len(self.points)-1

    def rings(self, rings, color, group="", cap=True):
        """Join consistently CCW rings, ordered along their positive axis."""
        strips = [[self.vertex(p, color(p, j, i) if callable(color) else color, group)
                   for i, p in enumerate(ring)] for j, ring in enumerate(rings)]
        for a, b in zip(strips, strips[1:]):
            n = max(len(a), len(b))
            for i in range(n):
                k = (i+1) % n
                if len(a) == 1:
                    self.faces.append((a[0], b[k], b[i]))
                elif len(b) == 1:
                    self.faces.append((a[i], a[k], b[0]))
                else:
                    self.faces.append((a[i], a[k], b[k], b[i]))
        if cap:
            for ring, reverse in ((strips[0], True), (strips[-1], False)):
                if len(ring) > 2:
                    self.faces.append(tuple(reversed(ring)) if reverse else tuple(ring))
        return strips

    def ellipsoid(self, center, scale, color, n=16, h=8, group="", angle=0):
        if n <= 48:
            n = max(7, round(n * .74))
            h = max(4, round(h * .62))
        cx, cy, cz = center
        sx, sy, sz = scale
        c, s = cos(angle), sin(angle)
        rings = []
        for j in range(h+1):
            latitude = -pi/2 + pi*j/h
            radius = cos(latitude)
            ys = sy*sin(latitude)
            ring = []
            for i in range(1 if j in (0, h) else n):
                u = tau*i/n
                xs = sx*radius*cos(u)
                ring.append((cx + xs*c - ys*s, cy + xs*s + ys*c,
                             cz - sz*radius*sin(u)))
            rings.append(ring)
        return self.rings(rings, color, group)

    def tube(self, points, radii, color, n=8, group="", guide=(0, 0, 1)):
        centers = [Vector(p) for p in points]
        values = [radii]*len(points) if isinstance(radii, (float, int)) else radii
        rings = []
        for j, (center, radius) in enumerate(zip(centers, values)):
            tangent = (centers[min(j+1, len(centers)-1)] - centers[max(0, j-1)]).normalized()
            side = Vector(guide)
            if abs(side.dot(tangent)) > .96:
                side = Vector((0, 1, 0)) if abs(tangent.y) < .96 else Vector((1, 0, 0))
            u = side.cross(tangent).normalized()
            v = tangent.cross(u)
            a, b = (radius, radius) if isinstance(radius, (float, int)) else radius
            rings.append([center + a*cos(tau*i/n)*u + b*sin(tau*i/n)*v
                          for i in range(1 if a == 0 else n)])
        return self.rings(rings, color, group)

    def disk(self, profile, color, n=36, center=(0, 0, 0), axis="z", cap=True):
        x, y, z = center
        rings = []
        for offset, radius in profile:
            if axis == "z":
                ring = ellipse(x, y, z+offset, radius, radius, n)
            else:
                ring = [(x+radius*cos(tau*i/n), y+offset, z-radius*sin(tau*i/n)) for i in range(n)]
            rings.append(ring if radius else [ring[0]])
        strips = self.rings(rings, color, cap=cap)
        if not cap:
            for i, a in enumerate(strips[-1]):
                k = (i+1) % n
                self.faces.append((a, strips[-1][k], strips[0][k], strips[0][i]))
        return strips

    def prism(self, contour, z, depth, bevel, color, group="", cap_color=None):
        """Small chamfered extrusion of a convex or simple polygon in XY."""
        center = sum((Vector(v) for v in contour), Vector((0, 0))) / len(contour)
        edge = [Vector(v) for v in contour]
        inner = [p.lerp(center, min(.34, bevel / max((p-center).length, 1e-5))) for p in edge]
        bevel = min(bevel, depth*.49)
        strips = self.rings([
            [(x, y, z-depth/2) for x, y in inner],
            [(x, y, z-depth/2+bevel) for x, y in edge],
            [(x, y, z+depth/2-bevel) for x, y in edge],
            [(x, y, z+depth/2) for x, y in inner],
        ], color, group, cap=False)
        for ring, reverse in ((strips[0], True), (strips[-1], False)):
            if cap_color is not None:
                for index in ring:
                    self.colors[index] = cap_color

            for tri in tessellate_polygon([[Vector(self.points[i]) for i in ring]]):
                indices = tuple(ring[i] for i in tri)
                self.faces.append(indices[::-1] if reverse else indices)

    def box(self, center, dims, bevel, color, angle=0, group="", cap_color=None):
        x, y, z = center
        w, h, d = (a/2 for a in dims)
        b = min(bevel, w*.68, h*.68)
        corners = [(w, h-b), (w-b, h), (-w+b, h), (-w, h-b),
                   (-w, -h+b), (-w+b, -h), (w-b, -h), (w, -h+b)]
        self.prism([(x+u*cos(angle)-v*sin(angle), y+u*sin(angle)+v*cos(angle))
                    for u, v in corners], z, d*2, b, color, group, cap_color)

    def fit(self, width=None, height=None, depth=None, base=False, center_xz=False):
        columns = tuple(zip(*self.points))
        low = [min(coords) for coords in columns]
        high = [max(coords) for coords in columns]
        origin = ((low[0]+high[0])/2 if center_xz else 0, low[1] if base else 0,
                  (low[2]+high[2])/2 if center_xz else 0)
        scales = [(dim/(b-a)) if dim else 1
                  for dim, a, b in zip((width, height, depth), low, high)]
        self.points = [tuple((p[k]-origin[k])*scales[k] for k in range(3)) for p in self.points]


def frog():
    m = Model()
    leaf, jade, moss = rgb("83af47"), rgb("588b45"), rgb("365c3c")
    lime, cream = rgb("bac964"), rgb("f1dc99")
    rose, mouth = rgb("e8826c"), rgb("533338")
    red, white = rgb("d34845"), rgb("fff0db")
    m.ellipsoid((0, .83, -.04), (.98, .82, .76),
                lambda p,j,i: mix(moss, leaf, ease((p[1]+p[2]+.25)/1.85)), 32, 17)
    m.ellipsoid((0, .79, .467), (.74, .69, .385),
                lambda p,j,i: mix(lime, cream, ease((p[2]-.43)*3.0)), 26, 13)
    for side in (-1, 1):
        m.ellipsoid((.79*side, .51, -.18), (.46, .47, .63), jade, 20, 11, "limb", angle=-side*.35)
        m.ellipsoid((.80*side, .18, .14), (.48, .18, .48), leaf, 18, 9, "limb")
        m.ellipsoid((.90*side, .18, .64), (.33, .16, .34), lime, 16, 8, "limb")
        m.tube(curve([(.72*side,.79,.32), (1.00*side,.57,.51), (1.01*side,.31,.71),
                      (.98*side,.19,.85)],3), [.16]*9+[.10], leaf, 10, "limb")
        for k in range(3):
            for cx, cz, spread, length, big in ((.81, .29, .18, .29, 1),(.96, .79, .14, .25, .8)):
                x = (cx + (k-1)*spread)*side
                z = cz + length - abs(k-1)*.06
                m.tube([(x-side*(k-1)*.05,.16,cz-.06),(x,.12,z-.10),
                        (x+side*(k-1)*.036,.08,z), (x+side*(k-1)*.04,.08,z+.035)],
                       [.105*big,.103*big,.080*big,0], leaf if cz<.5 else lime, 8, "limb")
        for j, (x,y,z,r) in enumerate(((.90,1.52,-.34,.12),(.99,1.35,-.31,.08),
                         (.75,1.82,-.35,.092),(.60,1.85,-.54,.080),
                         (.97,1.22,-.53,.094),(.50,1.65,-.67,.091),
                         (.99,.87,-.48,.09),(.83,.94,-.64,.071))):
            surface = (0,1.51,.03) if y>1.24 else (0,.83,-.04)
            radii = (1.06,.49,.70) if y>1.24 else (.98,.82,.76)
            axis = Vector(tuple((p-c)/s for p,c,s in zip((side*x,y,z),surface,radii))).normalized()
            spot = [c+d*s*.981 for c,d,s in zip(surface,axis,radii)]
            m.ellipsoid(spot,(r,r*.76,r),jade if j%2 else moss,9,5)
    m.ellipsoid((0, 1.51, .03), (1.06, .49, .70),
                lambda p,j,i: mix(jade, leaf, ease((p[1]+p[2]-.9)*1.1)), 32, 16)
    m.ellipsoid((0, 1.225, .52), (.715, .248, .263),
                lambda p,j,i: mix(lime,cream,ease((p[2]-.58)*4)),26,10,"throat")
    m.ellipsoid((0, 1.48, .51), (.91, .32, .27), lime, 28, 12)
    smile = [(-.89,1.54,.48),(-.73,1.46,.67),(-.38,1.426,.752),
             (0,1.416,.774),(.38,1.426,.752),(.73,1.46,.67),(.89,1.54,.48)]
    m.tube(curve(smile,4), [.027+.015*sin(pi*i/24) for i in range(25)], mouth, 8)
    for side in (-1,1):
        m.ellipsoid((side*.69,1.56,.644),(.148,.072,.061),rose,14,7,angle=side*.18)
        m.ellipsoid((side*.198,1.708,.704),(.038,.024,.024),moss,9,6,angle=-side*.22)
        m.ellipsoid((side*.51,1.89,.04),(.395,.42,.40),jade,22,12)
        m.ellipsoid((side*.50,1.91,.258),(.329,.344,.269),leaf,24,13)
        m.ellipsoid((side*.50,1.932,.387),(.274,.282,.187),rgb("fff0bd"),24,13,f"eye{side}")
        m.ellipsoid((side*.483,1.956,.527),(.188,.202,.091),rgb("e3a33d"),22,12,f"eye{side}")
        m.ellipsoid((side*.478,1.950,.589),(.135,.157,.043),rgb("23263a"),20,11,f"eye{side}")
        m.ellipsoid((side*.478-.049,2.022,.622),(.052,.056,.019),rgb("fff9e7"),12,7,f"eye{side}")
        m.ellipsoid((side*.478+.052,1.882,.622),(.022,.022,.015),rgb("e7b778"),9,5,f"eye{side}")
        lid = [(side*.50+x,1.934+.5*x*x,.37-.24*abs(x))
               for x in (-.24,-.16,-.08,0,.08,.16,.24)]
        m.tube(lid,.024,moss,8,f"lid{side}")
        brow = [(side*.50+x,1.95+y,z) for x,y,z in
                ((-.28,.10,.355),(-.20,.24,.402),(-.07,.306,.415),
                 (.08,.301,.415),(.22,.226,.397),(.28,.094,.348))]
        m.tube(curve(brow,3),.043,jade,8)
    # A cloth band loops under the chin and knots into two tapered ends at the right.
    loops = []
    for dy, swell in ((-.10,0),(-.073,.025),(.065,.035),(.11,0)):
        loops.append([( (.96+swell)*cos(tau*i/72),
                        1.105+dy+.035*cos(tau*i/72),
                        .035-(.746+swell)*sin(tau*i/72)) for i in range(72)])
    m.rings(loops,lambda p,j,i: mix(red,white,ease(((i+1)%9-3)/2)),cap=False)
    m.ellipsoid((.73,1.09,.63),(.171,.13,.112),red,17,8,angle=.24)
    for k in range(2):
        path = curve([(.72,1.09,.66),(.82,1.00,.72),
                      (.91+.14*k,.79+.09*k,.76),(.84+.28*k,.59+.13*k,.73)],5)
        m.tube(path, [(.092-.027*i/15,.040) for i in range(16)],
               lambda p,j,i: white if 3 <= j%7 <= 5 else red, 8)

    def blink(p, group):
        if group.startswith("eye"):
            p.y = 1.934 + (p.y-1.934)*.09
            p.z -= .20
        if group.startswith("lid"):
            p.z += .207
            p.y += .039*cos((p.x-float(group[3:])*.5)*9)
        return p

    def croak(p, group):
        if group == "throat":
            p.x *= 1.10
            dy = p.y-1.225
            p.y = 1.205 + dy*(.69 if dy>0 else 1.12)
            p.z = .44 + (p.z-.44)*1.78 + .051
        return p

    def squash(p, group):
        p.x *= 1.15 + .14*(group == "limb")
        p.y *= .65 if group != "limb" else .78
        p.z *= 1.12
        return p

    m.morphs = dict(croak=croak, blink=blink, squash=squash)
    return m


def glove():
    m = Model()
    honey, amber, raw = rgb("ba7746"), rgb("a25d3b"), rgb("dd9252")
    grain, piping, thread = rgb("784834"), rgb("d79d63"), rgb("ffcf8c")
    rings = []
    for r, depth in ((0,-.38),(.64,-.37),(.92,-.24),(1,-.09),(.97,.065),(.80,.035),(.50,-.04),(0,-.075)):
        rings.append([(r*(.84+.09*sin(u))*cos(u),
                       -.14+r*.83*sin(u), depth + r*r*.18*cos(u)**2)
                      for u in ([0] if r == 0 else [tau*i/32 for i in range(32)])])
    m.rings(rings,lambda p,j,i: mix(amber,honey,ease((p[2]+.2)*3)*(1-.60*(j>5))))
    fingers = [
        [(-.50,.23,-.04),(-.42,.78,.00),(-.40,1.21,.03),(-.39,1.47,.15)],
        [(-.17,.29,-.04),(-.12,.90,-.04),(-.09,1.35,.03),(-.055,1.61,.14)],
        [(.18,.25,-.04),(.25,.82,-.025),(.32,1.24,.036),(.36,1.50,.16)],
        [(.52,.10,-.02),(.63,.66,.015),(.70,1.02,.109),(.74,1.22,.221)],
    ]
    for k, controls in enumerate(fingers):
        path = curve(controls,4)
        widths = [(.239-.001*i-k*.012,.179-.002*i) for i in range(len(path))]
        widths[-2] = (.162-k*.009,.122)
        widths[-1] = (0,0)
        m.tube(path,widths,lambda p,j,i: mix(amber,raw,ease((p[2]+.12)*3.2)),12)
        welt = [(p.x+.080,p.y,p.z+.164) for p in path[3:-4]]
        m.tube(welt,[.015]*5+[.006],grain,7)
        for i in range(4,10,2):
            p = path[i]
            m.tube([(p.x+.051,p.y-.022,p.z+.166),(p.x+.107,p.y+.014,p.z+.158)],.011,thread,6)
    thumb_controls = [(-.62,-.33,.04),(-.84,.03,.17),(-1.075,.45,.27),(-1.16,.79,.32),
                      (-1.12,.96,.31)]
    thumb = curve(thumb_controls,4)
    m.tube(thumb,[(.257-.003*i,.204-.002*i) if i<14 else
                  ((.19-.04*(i-14),.155-.03*(i-14)) if i<16 else (0,0)) for i in range(17)],
           lambda p,j,i: mix(amber,honey,ease((p[2]+.1)*2.6)),14)
    for i in range(4,14,2):
        p = thumb[i]
        m.tube([(p.x-.082,p.y-.026,p.z+.167),(p.x-.065,p.y+.028,p.z+.175)],.012,thread,6)
    web_top = [(-1.08,.76,.29),(-.91,.92,.23),(-.76,1.02,.18),(-.57,1.10,.09),(-.43,1.14,.04)]
    web_bottom = [(-.85,.20,.16),(-.67,.25,.11),(-.49,.31,.06)]
    m.tube(curve(web_top,3),.073,amber,9)
    m.tube(curve(web_bottom,3),.066,grain,9)
    for k in range(4):
        t = (k+.37)/4
        a = line(web_bottom[0], web_bottom[-1], t)
        b = line(web_top[0], web_top[-1], t)
        interlace = [line(a,b,i/8) + Vector((0,0,.033*sin(i*pi/2+k*pi))) for i in range(9)]
        m.tube(interlace,.039,honey,8)
    for k in range(4):
        t = (k+1)/5
        a = line(web_bottom[0],web_top[0],t)
        b = line(web_bottom[-1],web_top[-1],t)
        m.tube([line(a,b,i/8)+Vector((0,0,.021*cos(i*pi/2+k*pi))) for i in range(9)],
               .033,piping if k%2 else raw,8)
    palm_curve = [(-.74,.27,.20),(-.73,-.22,.20),(-.56,-.56,.134),(0,-.68,.075),
                  (.55,-.54,.155),(.77,-.18,.23),(.77,.32,.20)]
    m.tube(curve(palm_curve,4),.055,grain,9)
    palm_stitch = curve([(-.65,.24,.205),(-.63,-.21,.181),(-.49,-.48,.119),(0,-.596,.092),
                          (.48,-.46,.151),(.68,-.15,.204),(.69,.30,.222)],6)
    for a,b in zip(palm_stitch[::2], palm_stitch[1::2]):
        m.tube([a,b],.014,thread,6)
    for i in range(3):
        path = [(-.37+i*.055,-.208-i*.065,-.037),(-.20,-.29-i*.049,-.007),
                (.0,-.33-i*.048,-.002),(.24,.0-i*.090,-.019)]
        m.tube(curve(path,3),.011,rgb("a56842"),6)
    m.box((.025,-.761,-.045),(1.14,.38,.47),.098,amber)
    m.box((.07,-.754,.179),(.94,.243,.16),.065,honey,angle=-.065)
    m.box((.405,-.749,.252),(.24,.197,.081),.035,piping,angle=-.065)
    m.box((.405,-.751,.294),(.136,.100,.017),.009,grain,angle=-.065)
    for i in range(5):
        m.ellipsoid((-.31+i*.108,-.737,.261),(.025,.023,.016),grain,8,5)
    for side in (-1,1):
        for i in range(6):
            x = -.47+i*.11
            y = -.755+.083*side-.065*x
            m.tube([(x,y,.258),(x+.055,y-.004,.258)],.011,thread,6)
    palm_y, palm_z = .14, .075
    m.points = [(x,y+palm_y,z+palm_z) for x,y,z in m.points]
    m.fit(height=2.6)

    def close(p, group):
        p.y -= palm_y
        p.z -= palm_z
        fold = ease((-p.x-.52)/.58) * ease((p.y+.46)/.83)
        side = ease((p.x-.50)/.40) * ease((p.y+.43)/1.33)
        above = max(0,p.y-.29)
        bend = above/.663
        p.x *= 1 - .12*ease(above) - .30*fold - .12*side
        p.y += .663*sin(bend)-above - p.z*sin(bend) - .08*fold
        p.z = .663*(1-cos(bend)) + p.z*cos(bend) + .49*fold + .16*side
        p.y += palm_y
        p.z += palm_z
        return p

    m.morphs["close"] = close
    return m
def melon_skin(p, j, i):
    azimuth = atan2(-p[2], p[0])
    jagged = .62*sin(p[1]*16+azimuth*3) + .32*sin(p[1]*31-azimuth*6)
    stripe = ease((cos(10*azimuth+jagged)-.08)*1.70)
    vein = .5+.5*sin(25*azimuth + 16*p[1]+sin(p[1]*31))
    return tint(mix(rgb("75a93f"),rgb("255c3f"),stripe), .92+.13*vein)


def melon():
    m = Model()
    m.ellipsoid((0,0,0),(1,1,1),melon_skin,84,25)
    m.ellipsoid((0,.965,0),(.174,.058,.156),rgb("4d7838"),16,7)
    stem = curve([(0,.949,0),(.012,1.061,-.016),(.082,1.173,-.036),
                  (.148,1.206,-.006)],4)
    m.tube(stem,[(.080-.035*i/12,.064-.030*i/12) for i in range(13)],rgb("52703b"),10)
    m.ellipsoid((.145,1.209,-.006),(.047,.028,.043),rgb("bbab67"),12,7)
    curl = [( .082+.241*i/36+.084*sin(i/36*tau*1.43),
             1.112+.092*(1-cos(i/36*tau*1.43)), .036+.095*i/36)
            for i in range(37)]
    m.tube(curl,[.033*(1-i/39)+.007 for i in range(37)],rgb("78a344"),7)
    return m


def melon_half():
    m = Model()
    n = 68
    shell = []
    for j in range(13):
        t = j*pi/24
        shell.append(ellipse(0,0,-cos(t),sin(t),sin(t),n) if j else [(0,0,-1)])
    profile = [(0,1),(.014,.989),(.022,.972),(.025,.947),(.028,.917),(.026,.889),
               (.027,.863),(.029,.835),(.037,.797),(.049,.66),(.057,.47),(.056,.25),(.055,0)]
    colors = ["739a45","7dad52","a8c36b","d1df8d","f9e6ac","fae8bd","f9d5a5",
              "ee8869","e64a49","df343e","e84a4a","de4148","eb5353"]
    core = [ellipse(0,0,z,r,r,n) if r else [(0,0,z)] for z,r in profile[1:]]
    m.rings(shell+core,lambda p,j,i: melon_skin(p,j,i) if j<len(shell) else
            tint(rgb(colors[j-len(shell)+1]),.97+.037*cos(i*1.3+j)),cap=False)
    rng = Random(56)
    for count, radius, turn in ((13,.655,.15),(8,.425,.47),(3,.23,.04)):
        for i in range(count):
            azimuth = tau*i/count+turn+rng.uniform(-.115,.115)
            r = radius+rng.uniform(-.047,.043)
            x,y = r*cos(azimuth),r*sin(azimuth)
            p = Vector((x,y,.063 if radius < .63 else .056))
            d = Vector((cos(azimuth),sin(azimuth),0))
            m.tube([p-d*.063,p-d*.026,p+d*.017,p+d*.058],
                   [0,(.032,.020),(.026,.017),0],
                   lambda p,j,i: mix(rgb("2d2128"),rgb("493132"),ease((p[2]-.062)*34)),8)
    m.ellipsoid((.14,.95,-.153),(.108,.073,.069),rgb("58783e"),14,7)
    m.fit(base=True, center_xz=True)
    return m


def ico(level, seed, jitter):
    mesh = bmesh.new()
    bmesh.ops.create_icosphere(mesh, subdivisions=level, radius=1)
    mesh.verts.index_update()
    rng = Random(seed)
    vertices = [v.co.normalized() for v in mesh.verts]
    vertices = [(p+Vector(tuple(rng.uniform(-jitter,jitter) for _ in range(3)))).normalized()
                for p in vertices]
    faces = [tuple(v.index for v in f.verts) for f in mesh.faces]
    mesh.free()
    return vertices, faces


def meteor():
    m = Model()
    verts, faces = ico(2,74,.202)
    rng = Random(168)
    centers = [sum((verts[i] for i in face),Vector()).normalized() for face in faces]
    sizes = [rng.uniform(.887,1.06) for _ in verts]
    corners = [rng.uniform(.868,1.020) for _ in faces]
    hot, ember, deep = rgb("ffc25a",245), rgb("f54d1f",213), rgb("762d29",65)
    slate, brown, edge = rgb("302d36"), rgb("64494a"), rgb("87483b")
    dents = [Vector(p).normalized() for p in ((.40,.58,.46),(-.54,-.37,.68),(-.51,.30,-.67))]

    def irregular(p):
        distance = max(p.normalized().dot(d) for d in dents)
        depth = 1 - .23*ease((distance-.855)/.145)
        return Vector((p.x*1.025,p.y*depth,p.z*.965))*depth

    for face in faces:
        m.faces.append(tuple(m.vertex(irregular(verts[i]*.784),mix(hot,ember,rng.random()),"") for i in face))
    for i, vertex in enumerate(verts):
        around = [j for j, f in enumerate(faces) if i in f]
        u = vertex.cross(Vector((.25,.77,.39))).normalized()
        v = vertex.cross(u)
        around.sort(key=lambda j: atan2(centers[j].dot(v),centers[j].dot(u)))
        footprint = [centers[j]*corners[j] for j in around]
        heat = [mix(ember,hot,rng.uniform(.16,.91)) for _ in around]
        plate = tint(mix(slate,brown,rng.uniform(.05,.90)), rng.uniform(.86,1.13))
        rings = []
        for inset, radius in ((.009,.927),(.047,.975),(.111,1.012),(.31,1.004)):
            rings.append([irregular(q.lerp(vertex*sizes[i],inset)*radius) for q in footprint])
        rings.append([irregular(vertex*sizes[i]*.995)])
        m.rings(rings,lambda p,j,k: (heat[k] if j==0 else
                          mix(deep,edge,.69) if j==1 else mix(plate,edge,.37) if j==2 else
                          tint(plate,.99+.24*sin(i*6+k*9))),cap=False)
    radius = max(Vector(p).length for p in m.points)
    m.points = [tuple(Vector(p)/radius) for p in m.points]
    return m


def stone(m, center, radii, seed, color, n=8, flat=.4):
    x,y,z = center
    sx,sy,sz = radii
    rng = Random(seed)
    azimuth = [tau*i/n + rng.uniform(-.16,.16) for i in range(n)]
    profile = [rng.uniform(.85,1.14) for _ in range(n)]
    top = [rng.uniform(-.13,.13) for _ in range(n)]
    turn = rng.uniform(-.36,.36)
    rings = []
    for j, (height, rim) in enumerate(((-1,.71),(-.68,.94),(.14,1.0),(.70,.87),(1,.64))):
        ring = []
        for i,u in enumerate(azimuth):
            uu = u + turn + .08*sin(j*.9+u)
            r = rim * profile[i] * (1+.10*sin(j*1.84+i*2.2))
            ring.append((x+sx*r*cos(uu),y+sy*(height+top[i]+flat*.17*sin(2*u)),-sz*r*sin(uu)+z))
        rings.append(ring)
    m.rings(rings,lambda p,j,i: tint(color,.78+j*.095+.094*sin(i*3.92+seed)))


def groove_outline(path, width):
    points = [Vector(p) for p in path]
    offsets = []
    for i in range(len(points)):
        previous = points[max(0,i-1)]
        following = points[min(len(points)-1,i+1)]
        tangent = (following-previous).normalized()
        offsets.append(Vector((-tangent.y,tangent.x))*width)
    return [tuple(p-o) for p,o in zip(points,offsets)] + [
        tuple(p+o) for p,o in reversed(list(zip(points,offsets)))
    ]


def engraved_panel(m, border, channels, facing, shadow, glow):
    """Triangulate a stone panel with closed constraints for the recessed channels."""
    points = []
    contours = []
    voids = []
    for contour in (border, *(ring for pair in channels for ring in pair)):
        contours.append(tuple(range(len(points),len(points)+len(contour))))
        points.extend(Vector(p) for p in contour)
    index = 1
    for pair in channels:
        voids.append((index,index+1 if len(pair)==2 else -1))
        index += len(pair)
    coords, _, faces, source, _, regions = delaunay_2d_cdt(points,[],contours,0,1e-7)
    panel_faces = []
    for tri, regions_here in zip(faces,regions):
        if 0 not in regions_here:
            continue
        recess = int(any(outside in regions_here and inside not in regions_here
                         for outside,inside in voids))
        panel_faces.append(tuple((recess,i) for i in tri))
    source_index = {old:i for i,indices in enumerate(source) for old in indices}
    lips = set()
    for ring_number, ring in enumerate(contours[1:],1):
        ring = [source_index[i] for i in ring]
        if any(ring_number==inside for outside,inside in voids):
            ring.reverse()
        for a,b in zip(ring,ring[1:]+ring[:1]):
            panel_faces.append(((0,a),(0,b),(1,b),(1,a)))
        lips.update(ring)
    indices = {}
    for layer,i in sorted({key for face in panel_faces for key in face}):
        z = .484 if layer else .531
        color = glow if layer else shadow if i in lips else facing
        indices[layer,i] = m.vertex((*coords[i],z),color,"")
    m.faces.extend(tuple(indices[key] for key in face) for face in panel_faces)


def pillar():
    m = Model()
    charcoal, slate, chip = rgb("394850"), rgb("4c666b"), rgb("829486")
    inner, deep = rgb("293f44"), rgb("154248")
    teal, light = rgb("33beb2",146), rgb("97fce1",225)
    outline = [(.73,-.10),(.68,4.71),(.49,5.19),(.24,5.57),
               (-.18,5.48),(-.46,5.56),(-.70,5.29),(-.73,4.86),(-.70,.0)]
    m.prism(outline,0,.90,.123,slate,cap_color=slate)
    m.box((0,.18,0),(1.48,.48,1.03),.115,charcoal)
    m.box((0,.48,0),(1.40,.21,.99),.05,chip)
    m.box((0,.66,.40),(1.19,.16,.18),.038,slate)
    medallion = [(.51,2.05),(.51,3.92),(.27,4.53),(-.27,4.53),
                 (-.51,3.92),(-.51,2.05),(-.29,1.51),(.29,1.51)]
    # Beveled raised rim around a recessed face, open at the center.
    rim = []
    for scale,z in ((1.18,.425),(1.13,.519),(1.015,.568),(.92,.554),(.84,.531)):
        rim.append([(x*scale,3+(y-3)*scale,z) for x,y in medallion])
    m.rings(rim,lambda p,j,i: (charcoal,slate,chip,slate,inner)[j],cap=False)
    def diamond(y,w,h):
        return [(w,y),(0,y+h),(-w,y),(0,y-h)]

    border = [(x*.84,3+(y-3)*.84) for x,y in medallion]
    cuts = [
        (diamond(3.61,.334,.512),diamond(3.61,.237,.372)),
        (diamond(3.61,.119,.202),),
        (groove_outline([(0,3.01),(0,2.43)],.049),),
        (diamond(2.12,.155,.235),diamond(2.12,.071,.108)),
        (groove_outline([(-.30,3.14),(-.31,2.79),(-.16,2.58)],.039),),
        (groove_outline([(.30,3.14),(.31,2.79),(.16,2.58)],.039),),
    ]
    engraved_panel(m,border,cuts,inner,deep,light)
    path = [(-.22,1.15,.446),(0,.94,.453),(.22,1.15,.446)]
    m.tube(path,.042,deep,8)
    m.tube([(x,y,z+.026) for x,y,z in path],.018,teal,7)
    for x,y,r,z in ((0,4.17,.050,.533),(0,4.93,.072,.451),
                    (-.26,2.48,.031,.532),(.26,2.48,.031,.532),(0,1.82,.041,.532)):
        m.ellipsoid((x,y,z),(r,r,.022),light,9,6)
    # The broken corners and diagonal spalls follow the same stone palette.
    for side in (-1,1):
        for j,(y,x) in enumerate(((.77,.61),(4.68,.51),(5.06,.44),(1.47,.53))):
            points = [(side*(x-.13),y+.026,.438),(side*x,y-.048,.455),(side*(x+.115),y-.155,.332)]
            m.tube(points,[.010,.031,.016],charcoal,6)
            m.tube([(x,y-.041,z+.003) for x,y,z in points],[.006,.015,.008],chip,5)
    m.fit(width=1.5,height=5.6,base=True,center_xz=True)
    return m


def wall():
    m = Model()
    palette = [rgb(x) for x in ("67787e","71857f","576973","7b7f73","687176","88918a","6e7a80")]
    rng = Random(941)
    # The stones overlap vertically and stagger at every joint.
    layers = [
        [(-2.33,.90),(-.91,.88),(.64,.91),(2.18,1.0)],
        [(-2.37,.78),(-.55,1.21),(1.35,.91),(2.56,.61)],
        [(-2.12,1.04),(-.36,1.07),(1.48,1.06),(2.57,.47)],
        [(-2.38,.78),(-.89,.96),(.86,1.10),(2.38,.74)],
        [(-2.34,.78),(-.51,1.23),(1.43,1.14),(2.59,.52)],
        [(-2.30,.72),(-.93,.86),(.96,1.12),(2.24,.70)],
        [(-2.11,.77),(-.35,1.18),(1.48,.90),(2.45,.57)],
    ]
    m.box((0,4.49,0),(5.21,8.84,.76),.28,rgb("3a454a"))
    for row, cells in enumerate(layers):
        for j,(x, width) in enumerate(cells):
            height = rng.uniform(.79,.97)
            y = .72+row*1.29+rng.uniform(-.15,.13)
            if row == 6:
                y += (.18,.65,-.19,.15)[j]
                height *= (1.04,1.14,.89,1.02)[j]
            stone(m,(x,y,rng.uniform(-.065,.066)),(width,height,rng.uniform(.64,.80)),
                  59+row*17+j*11,palette[(row*3+j)%len(palette)],8)
    for j in range(14):
        x = rng.uniform(-2.85,2.85)
        y = rng.uniform(.15,.35)
        z = rng.choice((-1,1)) * rng.uniform(.45,1.04)
        r = rng.uniform(.11,.43)
        stone(m,(x,y,z),(r,r*.78,r*.69),383+j*17,rng.choice(palette),6)
    for x,z,tall in ((-2.40,.64,.39),(-1.2,.73,.33),(-.92,.84,.26),
                      (.53,.76,.27),(1.68,.82,.39),(2.49,.69,.43),(.78,-.55,.36),(-1.77,-.64,.32)):
        for j in range(5):
            spread = (j-2)*.056
            y = tall*rng.uniform(.72,1.47)
            blade = [(x+spread*.44,.11,z),(x+spread,y*.61,z+.051),
                     (x+spread*1.8,y,z+.065+j*.027)]
            m.tube(blade,[(.070,.025),(.048,.016),0],
                   rgb("628448") if j%2 else rgb("a0af58"),5)
    for x,y,z,w in ((-2.24,8.55,.49,.23),(-.51,9.61,.34,.36),(1.47,8.74,.49,.19),
                    (2.25,6.31,.66,.22),(-.40,4.79,.67,.21),(-2.12,2.31,.68,.24)):
        for j in range(3):
            m.ellipsoid((x+(j-1)*w*.7,y-.07*j,z), (w,.11,.105),
                        rgb("74875a") if j%2 else rgb("809264"),9,6,angle=-.13)
    m.fit(width=6,height=10,depth=1.6,base=True,center_xz=True)
    return m
def slipper():
    m = Model()
    navy, blue, sky = rgb("214567"), rgb("2676bf"), rgb("70b5e4")
    cream, ice = rgb("fff0d5"), rgb("c5e7ee")
    rings = []
    for y, width, length in ((.006,.91,.93),(.013,1,1),(.037,1,1),(.048,.976,.989),
                             (.058,.91,.94),(.066,.883,.911),(.069,.56,.72),(.073,0,0)):
        ring = []
        for i in range(28 if width else 1):
            u = tau*i/28
            z = -.248*length*sin(u)
            x = .126*width*cos(u)*(.91+.15*z/.248)
            ring.append((x,y+.009*ease((z-.14)/.1),z))
        rings.append(ring)
    sole = [navy,navy,blue,cream,cream,ice,sky,sky]
    m.rings(rings,lambda p,j,i: sole[j])
    for sign in (-1,1):
        border = [(sign*(.075+.033*sin(pi*i/15)),.062,-.188+.39*i/15) for i in range(16)]
        m.tube(border,.007,blue,7)
    for j in range(5):
        z = .10+j*.022
        m.tube(curve([(-.07,.074,z),(-.031,.078,z+.008),(.031,.078,z+.008),(.07,.074,z)],2),
               .0039,ice,6)
    strap = [(x,y,.053+.022*cos(pi*x/.24)) for x,y in
             ((-.110,.043),(-.106,.087),(-.085,.137),(-.046,.164),
              (0,.169),(.046,.163),(.084,.135),(.105,.088),(.114,.046))]
    m.tube(curve(strap,3),[(.0128,.074)]*25,lambda p,j,i: mix(blue,sky,ease((p[1]-.064)*9)),12)
    for zshift in (-.060,.060):
        trace = [(x,y+.006,z+zshift) for x,y,z in strap]
        m.tube(curve(trace,3),.0072,cream,7)
    # The round inset carries a small four-point enamel spark.
    m.ellipsoid((0,.182,.068),(.046,.012,.038),navy,18,8)
    m.ellipsoid((0,.191,.069),(.039,.007,.031),cream,16,7)
    m.ellipsoid((0,.195,.069),(.015,.004,.016),rgb("f19b41"),12,6)
    m.tube([(-.026,.195,.069),(.026,.195,.069)],.003,blue,6,guide=(0,1,0))
    m.tube([(0,.195,.048),(0,.195,.090)],.003,blue,6,guide=(0,1,0))
    for s in (-1,1):
        x,y = s*.054,.063
        m.ellipsoid((x,y,-.158),(.046,.044,.068),navy,15,8)
        m.disk([(-.228,.026),(-.236,.035),(-.251,.041),(-.271,.041),(-.278,.035),
                (-.278,.025),(-.264,.023),(-.247,.019)],
               lambda p,j,i: (sky,cream,ice,cream,navy,navy,blue,sky)[j],
               18,(x,y,0),cap=False)
        # The lip is the rear face. Its winding is reversed along the nozzle axis.
        for j in range(len(m.faces)-18*8,len(m.faces)):
            m.faces[j] = m.faces[j][::-1]
        m.disk([(-.256,0),(-.253,.019),(-.249,.018),(-.244,0)],rgb("e49140",49),16,(x,y,0))
        for k in range(3):
            m.ellipsoid((x-.019+k*.019,.103,-.195),(.005,.005,.013),sky,8,5)
    m.fit(depth=.5,base=True,center_xz=True)
    return m


def clock():
    m = Model()
    brass, gold, yellow = rgb("a8783c"), rgb("d3a750"), rgb("ffe09a")
    ink, dark = rgb("2b5863"), rgb("305362")
    rim = [(-.080,.88),(-.080,.938),(-.063,.984),(-.039,1),(.026,1),(.057,.987),
           (.080,.952),(.080,.887),(.062,.871),(.046,.877),(.046,.922),(-.055,.925)]
    m.disk(rim,lambda p,j,i: (brass,brass,gold,yellow,brass,gold,yellow,gold,brass,
                              dark,brass,brass)[j],64,cap=False)
    m.disk([(-.071,0),(-.071,.906),(.018,.915),(.045,.88),(.052,.856),(.054,.79),
            (.056,.66),(.055,.41),(.049,0)],
           lambda p,j,i: (dark,dark,ink,ink,rgb("a2b7a0"),rgb("faf0ca"),
                          rgb("f8e7ba"),rgb("fff3d5"),rgb("ffeac0"))[j],64)
    for i in range(60):
        a = tau*i/60
        large = i%5 == 0
        cardinal = i%15 == 0
        r = .769 if cardinal else .789 if large else .815
        dims = ((.058,.153,.038) if cardinal else (.044,.103,.031)
                if large else (.015,.037,.012))
        if not large:
            m.tube([((r+d)*sin(a),(r+d)*cos(a),.056) for d in (-.017,.017)],
                   .009,rgb("718a84"),6)
            continue
        m.box((r*sin(a),r*cos(a),.065),dims,.01,
              yellow if cardinal else gold if large else rgb("718a84"),
              -a,cap_color=ink if large else None)
    m.disk([(.046,.09),(.062,.093),(.074,.079),(.080,.048),(.080,0)],
           lambda p,j,i: brass if j<2 else gold if j==2 else dark,24)
    for side in (-1,1):
        m.box((side*.60,-.862,-.003),(.23,.31,.13),.048,brass,angle=side*.34)
        m.tube([(side*.43,.813,-.005),(side*.53,.983,-.006)],.041,brass,9)
        start = len(m.points)
        profile = [(.962,.181),(.970,.234),(1.009,.244),(1.036,.219),
                   (1.077,.190),(1.172,.167),(1.234,.118),(1.270,.058),(1.278,0)]
        m.disk(profile,lambda p,j,i: (brass,brass,gold,yellow,gold,gold,yellow,brass,brass)[j],
               26,(side*.50,0,-.002),"y")
        for j in range(start,len(m.points)):
            x,y,z = m.points[j]
            u,v = x-side*.5,y-1.025
            angle = -side*.34
            m.points[j] = (side*.5+u*cos(angle)-v*sin(angle),1.025+u*sin(angle)+v*cos(angle),z*.31)
    m.tube([(0,.925,-.030),(0,1.165,-.030)],.034,dark,10)
    m.ellipsoid((0,1.171,-.028),(.111,.063,.060),gold,16,9)
    m.tube(curve([(-.155,.902,-.024),(-.116,1.01,-.019),(.116,1.01,-.019),
                  (.155,.902,-.024)],3),.023,brass,8)
    return m


def clock_hand():
    m = Model()
    gold, rim, dark = rgb("d4a753"), rgb("ffdf91"), rgb("2d5d69")
    outline = [(.108,-.024),(.105,.092),(.054,.201),(.065,.675),(.110,.726),
               (0,1),(-.110,.726),(-.065,.675),(-.054,.201),(-.105,.092),
               (-.108,-.024),(-.063,-.108),(.063,-.108)]
    m.prism(outline,0,.055,.017,gold,cap_color=rim)
    inset = [(.034,.154),(.027,.657),(.060,.742),(0,.926),(-.060,.742),(-.027,.657),(-.034,.154)]
    m.prism(inset,.030,.018,.008,dark)
    m.disk([(.021,.079),(.029,.084),(.051,.068),(.057,.045),(.048,0)],
           lambda p,j,i: (gold,gold,rim,dark,dark)[j],24)
    m.ellipsoid((0,.731,.043),(.028,.050,.009),rgb("72b1aa"),12,8)
    return m


def gum():
    m = Model()
    berry, pink, bright = rgb("b44b83"), rgb("e878a4"), rgb("fab0c3")
    rings = []
    n = 48
    for j,(rad,y) in enumerate(((0,.023),(.74,.013),(.91,.015),(.98,.044),
                                (.98,.082),(.87,.115),(.71,.155),(.48,.176),(.23,.207),(0,.211))):
        ring = []
        for i in range(n if rad else 1):
            a = tau*i/n
            r = rad*(1+.132*sin(a*3+.8)+.093*cos(a*5)+.06*sin(a*9-.5))
            ring.append((r*cos(a),y+.026*rad*sin(a*3+j*.85),-.87*r*sin(a)))
        rings.append(ring)
    m.rings(rings,lambda p,j,i: mix(berry,pink,ease((j-1)/5+.14*sin(i*.52))))
    cords = [
        [(-.71,.085,.16),(-.55,.21,.15),(-.26,.39,.12),(-.06,.59,.04),(.11,.78,-.04)],
        [(.65,.076,.27),(.48,.15,.22),(.31,.27,.10),(.23,.48,.01),(.12,.78,-.04)],
        [(.48,.07,-.54),(.32,.16,-.39),(.23,.30,-.27),(.09,.51,-.15),(.11,.78,-.04)],
        [(-.57,.09,-.41),(-.45,.15,-.32),(-.36,.28,-.23),(-.41,.49,-.28)],
        [(-.32,.072,.71),(-.17,.19,.50),(-.11,.34,.38),(-.06,.59,.04)],
    ]
    for j, points in enumerate(cords):
        path = curve(points,4)
        m.tube(path,[.020+.08*(1-i/(len(path)-1))**2 for i in range(len(path))],
               lambda p,j,i: tint(mix(pink,bright,ease(p.y*1.3)),.87+.15*cos(i*.8)),9,"elastic")
    bubbles = [((.11,.78,-.04),.127),((-.41,.51,-.28),.108),((.59,.22,-.19),.188),
               ((-.39,.15,.38),.158),((.22,.16,.52),.097),((-.32,.19,-.46),.092),
               ((.48,.12,.27),.071),((-.65,.14,.025),.071),((.16,.99,-.021),.047)]
    for j,(center,r) in enumerate(bubbles):
        group = "floating" if center[1]>.4 else ""
        if group:
            group += str(j)
        m.ellipsoid(center,(r,r*.95,r),lambda p,j,i: mix(berry,bright,ease(j/8)),18,10,group)
        m.ellipsoid((center[0]-.31*r,center[1]+.41*r,center[2]+.78*r),
                    (.30*r,.21*r,.10*r),rgb("ffdfdf"),11,7,group,angle=.43)
    m.fit(base=True,center_xz=True,width=2,depth=1.86)

    def stretch(p, group):
        if group == "elastic":
            t = max(0,p.y-.075)
            p.y += 1.65*t**1.3
            p.x *= 1-.14*ease(t)
        if group.startswith("floating"):
            anchor = (bubbles[int(group[8:])][0][1]-.075)
            p.y += 1.65*anchor**1.3
            p.x *= 1-.14*ease(anchor)
        return p

    m.morphs["stretch"] = stretch
    return m
def remesh_hand(m):
    """Join the palm and fingers into a single watertight skin before shading."""
    old_mesh = bpy.data.meshes.new("Hand skin source")
    old_mesh.from_pydata(m.points, [], m.faces)
    old_mesh.update()
    obj = bpy.data.objects.new("Hand skin source", old_mesh)
    bpy.context.scene.collection.objects.link(obj)
    for selected in bpy.context.selected_objects:
        selected.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    old_mesh.remesh_voxel_size = .009
    bpy.ops.object.voxel_remesh()
    smooth = obj.modifiers.new("Soften welded knuckles", "SMOOTH")
    smooth.factor = 1.05
    smooth.iterations = 5
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    mesh = obj.data
    mesh.calc_loop_triangles()
    decimate = obj.modifiers.new("Game skin", "DECIMATE")
    decimate.ratio = min(1.0, 2050 / len(mesh.loop_triangles))
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    color = (240,185,138,0)
    m.points = [tuple(vertex.co) for vertex in obj.data.vertices]
    m.colors = [tint(color,.942+.058*ease((p[1]+.07)*9.3)) for p in m.points]
    m.groups = ["skin"] * len(m.points)
    m.faces = [tuple(face.vertices) for face in obj.data.polygons]
    bpy.data.objects.remove(obj, do_unlink=True)


def hand():
    m = Model()
    base_color = (240,185,138,0)
    nail, cuticle = rgb("f4c5aa"), rgb("dca17e")
    wrist = [(0,.001,0),(0,.004,.081),(-.005,.014,.225),(-.008,.011,.36)]
    m.tube(wrist,[(.099,.064),(.115,.077),(.145,.081),(.164,.081)],base_color,22,guide=(0,1,0))
    m.ellipsoid((-.01,.009,.339),(.224,.103,.257),base_color,26,14)
    m.ellipsoid((-.126,-.023,.275),(.128,.091,.159),base_color,20,11)
    digits = [
        [(-.147,.01,.449),(-.188,.016,.598),(-.229,.020,.768),(-.243,.013,.861)],
        [(-.059,.023,.487),(-.067,.024,.664),(-.070,.019,.874),(-.081,.011,1.0)],
        [(.041,.018,.482),(.052,.018,.649),(.081,.016,.834),(.088,.006,.934)],
        [(.141,.007,.431),(.171,.006,.570),(.214,.010,.691),(.226,.002,.777)],
        [(-.132,-.010,.270),(-.217,-.024,.324),(-.287,-.018,.431),(-.325,-.008,.523)],
    ]
    guides = []
    for i, controls in enumerate(digits):
        path = curve(controls,5)
        vec = (path[-1]-path[-3]).normalized()
        last = path[-1].copy()
        size = (.056,.061,.057,.048,.081)[i]
        path = [p for p in path if (last-p).dot(vec)>size*.95]
        body = [1.05-.25*j/len(path)+.066*cos(j*.80) for j in range(len(path))]
        arc = [j*pi/10 for j in range(6)]
        path.extend(last - vec*size*(.92-.92*sin(angle)) for angle in arc)
        taper = [*body,*(.81*cos(angle) for angle in arc[:-1]),0]
        m.tube(path,[(t*size,t*size*.83) for t in taper],base_color,14,guide=(0,1,0))
        guides.append(path)
    remesh_hand(m)
    skin = BVHTree.FromPolygons([Vector(p) for p in m.points], m.faces)

    def on_skin(x, y, z, lift):
        """Seat a detail `lift` above the back of the hand, so it cannot float."""
        hit = skin.ray_cast(Vector((x,1,z)), Vector((0,-1,0)))[0]
        return (x, y if hit is None else hit.y+lift, z)

    for i,path in enumerate(guides):
        tip = path[-1]
        knuckle = path[7]
        w = (.030,.033,.031,.026,.039)[i]
        forward = (tip-path[-5]).normalized()
        center = tip-forward*(.047 if i!=4 else .061)+Vector((0,.030 if i!=4 else .044,0))
        for surface, width, lift in ((cuticle,w,-.0055),(nail,w*.83,-.002)):
            trajectory = []
            for a,h in ((-1.3,-.005),(-.8,.002),(.08,.003),(.86,-.003),(1.12,-.012)):
                q = center+forward*(a*w)
                trajectory.append(on_skin(q.x,q.y+h,q.z,lift+h*.25))
            m.tube(trajectory,[0,(width*.76,.009),(width,.010),(width*.77,.008),0],
                   surface,12,f"digit{i}",guide=(0,1,0))
        for j in range(2):
            z = knuckle.z+.021*j
            crease = [on_skin(knuckle.x+a*w,knuckle.y+.034,z-.007*(1-abs(a)/.66),-.001)
                      for a in (-.66,-.33,0,.33,.66)]
            m.tube(crease,(.0038 if j else .0043),cuticle,6,f"digit{i}")
    for i,p in enumerate(m.points):
        x,y,z = p
        if y<-.02 and .16<z<.51:
            crease = .454 - 1.55*x*x + .052*x
            curl = .287 + .82*abs(x+.045)
            shade = max((1-ease(abs(z-crease)/.025))*ease((y+.02)/-.055),
                        (1-ease(abs(z-curl)/.018))*ease((.08-x)/.22)*ease((y+.02)/-.057))
            m.colors[i] = mix(m.colors[i],rgb("cf926d"),.47*shade)

    def grab(p, group):
        if group == "":
            return p
        digit_index = int(group[5:]) if group.startswith("digit") else None
        if digit_index is None:
            if p.z < .28:
                return p
            digit_index = min(
                range(len(guides)), key=lambda i: min((p.x-q.x)**2 + (p.z-q.z)**2 for q in guides[i]))
        start, tip = guides[digit_index][0], guides[digit_index][-1]
        forward = Vector((tip.x-start.x,0,tip.z-start.z)).normalized()
        distance = (p-start).dot(forward)
        length = (tip-start).dot(forward)
        hinge = length*(.27 if digit_index==4 else .19)
        if distance <= hinge:
            return p
        along = distance-hinge
        sweep = 1.34 if digit_index==4 else 2.39
        bend = sweep * along/(length-hinge)
        radius = (length-hinge)/sweep
        down = Vector((0,-1,0))
        height = p.y-start.y
        delta = radius*sin(bend)-along + height*sin(bend)
        drop = radius*(1-cos(bend)) + height*(1-cos(bend))
        return p + forward*delta + down*drop

    m.morphs["grab"] = grab
    return m


def gate():
    m = Model()
    brass, gold, sunny = rgb("a66a33"), rgb("d5a048"), rgb("f4c877")
    ivory, deep = rgb("fff0b4"), rgb("835839")
    mint, turquoise = rgb("8dd3c0"), rgb("448c8c")
    for s in (-1,1):
        m.box((s*1.19,0,0),(.38,2.42,.35),.092,brass,cap_color=gold)
        m.box((s*1.19,0,.172),(.220,1.99,.083),.05,gold,cap_color=sunny)
        m.box((s*1.188,0,.213),(.049,1.64,.027),.014,brass)
        m.box((s*1.187,0,.227),(.019,1.60,.010),.005,ivory)
        for y in (-1.19,1.19):
            m.box((s*1.19,y,0),(.49,.33,.46),.083,brass,cap_color=sunny)
            m.box((s*1.19,y,.235),(.274,.244,.046),.041,gold)
            m.ellipsoid((s*1.19,y,.27),(.074,.074,.042),ivory,14,7)
            m.ellipsoid((s*1.211,y-.021,.303),(.023,.020,.009),brass,8,5)
        for y in (-.68,-.34,.34,.68):
            m.ellipsoid((s*1.187,y,.236),(.041,.041,.026),ivory,11,7)
    for s in (-1,1):
        m.box((0,s*1.19,0),(2.405,.38,.36),.08,brass,cap_color=gold)
        m.box((0,s*1.185,.18),(1.96,.195,.085),.046,gold,cap_color=sunny)
        for x in (-.87,-.59,-.30,.30,.59,.87):
            m.ellipsoid((x,s*1.188,.233),(.039,.039,.022),ivory,10,6)
    crown = [(.56,1.39),(.70,1.94),(.35,1.76),(0,2.18),(-.35,1.76),
             (-.70,1.94),(-.56,1.39),(-.39,1.32),(.39,1.32)]
    m.prism(crown,.014,.352,.093,brass,cap_color=sunny)
    crest = [(.469,1.46),(.545,1.77),(.321,1.653),(0,2.001),(-.321,1.653),
             (-.545,1.77),(-.469,1.46)]
    m.prism(crest,.206,.039,.018,gold)
    m.prism([(.154,1.648),(0,1.871),(-.154,1.648),(0,1.461)],.246,.086,.032,brass,cap_color=ivory)
    m.prism([(.109,1.652),(0,1.817),(-.109,1.652),(0,1.517)],.299,.053,.025,turquoise,cap_color=mint)
    for x,y in ((0,2.16),(-.68,1.92),(.68,1.92)):
        m.ellipsoid((x,y,.026),(.084,.082,.077),ivory,14,8)
    for s in (-1,1):
        for j in range(4):
            tip = (1.42+.86-j*.14,.56-j*.20)
            contour = [(1.30,.12-j*.103),(1.51,.10-j*.119),(1.86-j*.088,.195-j*.144),
                       tip,(tip[0]-.10,tip[1]+.042),(1.53,.39-j*.137),(1.31,.30-j*.110)]
            transformed = [(s*x,y) for x,y in contour]
            if s<0:
                transformed.reverse()
            m.prism(transformed,-.11+j*.018,.16,.044,brass,cap_color=sunny)
            center = sum((Vector(p) for p in transformed),Vector((0,0)))/len(transformed)
            m.prism([tuple(center.lerp(Vector(p),.77)) for p in transformed],-.018+j*.018,
                    .063,.02,mint if j%2 else ivory,cap_color=ivory if j<2 else mint)
            m.tube([(s*(1.44+.098*i),.21-.119*j+.041*i,.020+j*.018) for i in range(5)],
                   .013,turquoise if j>1 else gold,6)
        m.ellipsoid((s*1.375,.035,.131),(.126,.153,.092),sunny,15,8)
        m.prism([(s*1.375+.089,.035),(s*1.375,.131),(s*1.375-.089,.035),
                 (s*1.375,-.061)],.221,.037,.016,turquoise,cap_color=mint)
    m.prism([(.151,-1.19),(0,-1.28),(-.151,-1.19),(0,-1.10)][::-1],.245,.049,.019,deep,cap_color=ivory)
    return m


def rock():
    m = Model()
    vertices, faces = ico(2,309,.08)
    for i, (x,y,z) in enumerate(vertices):
        ripple = 1+.109*sin(5.7*x+3.9*z)+.046*cos(9*y+8*z)
        p = (x*.54*ripple+y*.081, y*.36*ripple+.046*z, z*.43*ripple)
        pigment = mix(rgb("535b58"),rgb("8d9180"),ease((y+.69)*.65))
        m.vertex(p,tint(pigment,.94+.09*cos(i*2.37)),"")
    m.faces.extend(faces)
    m.fit(base=True,center_xz=True)
    # Preserve a half-meter bounding radius around the boulder's own midpoint.
    y_mid = max(p[1] for p in m.points)/2
    radius = max(Vector((x,y-y_mid,z)).length for x,y,z in m.points)
    m.points = [tuple(Vector(p)*(.5/radius)) for p in m.points]
    return m


def main():
    models = {
        name: builder() for name,builder in (
            ("frog",frog),("glove",glove),("melon",melon),("melon_half",melon_half),
            ("meteor",meteor),("pillar",pillar),("wall",wall),("slipper",slipper),
            ("clock",clock),("clock_hand",clock_hand),("gum",gum),("hand",hand),
            ("gate",gate),("rock",rock),
        )
    }
    run(models,preview="--export-only" not in sys.argv)


if __name__ == "__main__":
    main()





