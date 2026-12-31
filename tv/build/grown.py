"""Grown things for the TV scenes: formulas (below 0 is inside) that melt into each other, and fur on them. Used by hollow.py and hollow-cat.py."""
import bpy, bmesh, math, numpy as np
F = np.float32
def ball(x, y, z, c, r):
    r = (r, r, r) if np.isscalar(r) else r; x, y, z = x - c[0], y - c[1], z - c[2]; k = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2); return k * (k - 1) / (np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2) + 1e-6)
def limb(x, y, z, a, b, r, r2=None, waist=0):
    """From a to b, r thick at a and r2 at b; waist: thinner in the middle, as bones are."""
    u = np.array(b, F) - np.array(a, F); w = (x - a[0], y - a[1], z - a[2]); h = np.clip((w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / float(u @ u), 0, 1)
    return np.sqrt(sum((w[i] - u[i] * h) ** 2 for i in range(3))) - (r + ((r if r2 is None else r2) - r) * h) * (1 - waist * np.sin(h * np.pi))
def melt(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def carve(a, b, k): return -melt(-a, b, k)
def shape(name, f, lo, hi, h, mat=None):
    import openvdb
    ax = [np.arange(int(math.ceil((hi[i] - lo[i]) / h)) + 1, dtype=F) * h + lo[i] for i in range(3)]; d = np.empty([len(q) for q in ax], F)
    for i in range(0, len(ax[0]), 24): d[i:i + 24] = f(*np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing="ij"))
    if min(d[0].min(), d[-1].min(), d[:, 0].min(), d[:, -1].min(), d[:, :, 0].min(), d[:, :, -1].min()) < 0: print(f"CUT OFF: {name} reaches the edge of its box")
    g = openvdb.FloatGrid(4.0); g.copyFromArray(np.clip(d, -4 * h, 4 * h)); p, q = g.convertToQuads(0.0); p = p.astype(F) * h + np.array(lo, F); e = np.eye(3, dtype=F) * h * .5
    for _ in range(4): G = np.stack([f(*(p + o).T) - f(*(p - o).T) for o in e], 1) / h; p -= G * np.clip(f(*p.T) / np.maximum((G * G).sum(1), .05), -h, h)[:, None]
    me = bpy.data.meshes.new(name); me.from_pydata(p.tolist(), [], q.tolist()); me.validate(); b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); me.shade_smooth()
    if mat: me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def hold(parent, *things):
    for o in things: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return parent
def pivot(name, at):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = at; bpy.context.view_layer.update(); return o
def fur(skin, n, long, flow, mat, thick=.006, lift=.35, seed=1, wild=.16):
    """Hair on a mesh. long(p): how long; flow(p): which way it lies (it is pressed onto the skin); lift: how far it stands up; wild: untidiness."""
    me = skin.data; me.calc_loop_triangles(); r = np.random.default_rng(seed); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("vertices", T); T = T.reshape(-1, 3)
    V = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get("co", V); V = V.reshape(-1, 3); N = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get("normal", N); N = N.reshape(-1, 3)
    A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; w = np.linalg.norm(np.cross(B - A, C - A), axis=1); t = r.choice(len(T), n, p=w / w.sum()); u, v = r.random((2, n)); k = u + v > 1; u[k], v[k] = 1 - u[k], 1 - v[k]; W = np.stack([1 - u - v, u, v], 1)
    P = sum(V[T[t, i]] * W[:, i:i + 1] for i in range(3)); M = sum(N[T[t, i]] * W[:, i:i + 1] for i in range(3)); M /= np.linalg.norm(M, axis=1, keepdims=True) + 1e-9
    D = np.asarray(flow(P), F); D = D - M * (D * M).sum(1, keepdims=True); D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-6; clump = np.stack([np.sin(P @ np.array(q)) for q in ((9, 5, 7), (-6, 11, 4), (7, -8, 9))], 1) * wild; D = D + clump + r.normal(0, wild, (n, 3)); L = (np.broadcast_to(np.asarray(long(P), F), (n,)) * r.uniform(.65, 1.15, n))[:, None]
    Q = np.empty((n, 4, 3), F)
    for i in range(4): s = i / 3; Q[:, i] = P - M * .004 + (D * s + M * lift * (s - .55 * s * s)) * L
    cu = bpy.data.hair_curves.new(skin.name + "-fur"); cu.add_curves([4] * n); cu.attributes["position"].data.foreach_set("vector", Q.ravel())
    (cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT")).data.foreach_set("value", np.tile(np.array([1, .9, .6, .12], F) * thick, n)); cu.materials.append(mat)
    o = bpy.data.objects.new(skin.name + "-fur", cu); bpy.context.scene.collection.objects.link(o); o.matrix_world = skin.matrix_world.copy(); return o
