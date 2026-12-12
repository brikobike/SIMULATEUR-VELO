# Lacs et retenues près du parcours (champ « lakes » du pack).
import numpy as np


def simplify(xy, tol):
    """Douglas-Peucker sur une liste de points (x, z) ; renvoie les indices gardés."""
    P = np.asarray(xy, float)
    keep = np.zeros(len(P), bool); keep[0] = keep[-1] = True
    stack = [(0, len(P) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1: continue
        A, B = P[a], P[b]; d = B - A; L = np.hypot(*d)
        seg = P[a + 1:b] - A
        dist = np.abs(seg[:, 0] * d[1] - seg[:, 1] * d[0]) / L if L > 0 else np.hypot(seg[:, 0], seg[:, 1])
        k = int(np.argmax(dist))
        if dist[k] > tol:
            m = a + 1 + k; keep[m] = True
            stack += [(a, m), (m, b)]
    return np.nonzero(keep)[0]


def area(xy):
    x = np.asarray([p[0] for p in xy]); z = np.asarray([p[1] for p in xy])
    return abs(np.dot(x, np.roll(z, 1)) - np.dot(z, np.roll(x, 1))) / 2


def stitch(ways):
    """Assemble des morceaux de contour (relations OSM) en anneaux fermés."""
    ways = [list(w) for w in ways if len(w) >= 2]
    rings = []
    while ways:
        r = ways.pop(0)
        changed = True
        while r[0] != r[-1] and changed:
            changed = False
            for i, w in enumerate(ways):
                if w[0] == r[-1]: r += w[1:]
                elif w[-1] == r[-1]: r += w[::-1][1:]
                elif w[-1] == r[0]: r = w + r[1:]
                elif w[0] == r[0]: r = w[::-1] + r[1:]
                else: continue
                ways.pop(i); changed = True; break
        if len(r) >= 4: rings.append(r)
    return rings
