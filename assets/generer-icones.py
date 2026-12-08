"""Génère les icônes Missives (enveloppe avec un cœur) en PNG, sans dépendance :
icon.png (fond plein) et adaptive-icon.png (fond transparent, pour Android). Usage : python generer-icones.py <dossier> [taille]"""
import struct, sys, zlib

FOND = (252, 231, 243)     # accentDoux (rose pâle)
ROSE = (219, 39, 119)      # accent
ROSE_F = (190, 24, 93)     # accentFonce
BLANC = (255, 255, 255)

def rect_arrondi(x, y, x0, y0, x1, y1, r):
    if not (x0 <= x <= x1 and y0 <= y <= y1):
        return False
    cx = min(max(x, x0 + r), x1 - r); cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r

def triangle(x, y, a, b, c):
    def s(p, q, r): return (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1])
    d1, d2, d3 = s((x, y), a, b), s((x, y), b, c), s((x, y), c, a)
    return not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0))

def coeur(x, y, cx, cy, t):
    # courbe implicite du cœur, centrée en (cx, cy), taille t
    u = (x - cx) / t; v = (cy - y) / t + 0.25
    return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0

def motif(x, y):
    # enveloppe rose avec rabat plus foncé et un cœur blanc au centre
    if rect_arrondi(x, y, 0.14, 0.26, 0.86, 0.76, 0.07):
        if coeur(x, y, 0.50, 0.56, 0.12):
            return BLANC
        if triangle(x, y, (0.15, 0.27), (0.85, 0.27), (0.50, 0.55)):
            return ROSE_F
        return ROSE
    return None

def rendre(taille, echelle, fond):
    ss = 3
    lignes = []
    for j in range(taille):
        ligne = bytearray(b"\x00")
        for i in range(taille):
            r = g = b = a = 0
            for sj in range(ss):
                for si in range(ss):
                    x = ((i + (si + 0.5) / ss) / taille - 0.5) / echelle + 0.5
                    y = ((j + (sj + 0.5) / ss) / taille - 0.5) / echelle + 0.5
                    c = motif(x, y)
                    if c is None and fond is not None:
                        c = fond
                    if c is not None:
                        r += c[0]; g += c[1]; b += c[2]; a += 255
            n = ss * ss
            if a:
                k = a / 255
                ligne += bytes((round(r / k), round(g / k), round(b / k), round(a / n)))
            else:
                ligne += b"\x00\x00\x00\x00"
        lignes.append(bytes(ligne))
    return b"".join(lignes)

def png(chemin, taille, donnees):
    def bloc(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    with open(chemin, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", taille, taille, 8, 6, 0, 0, 0))
                + bloc(b"IDAT", zlib.compress(donnees, 9)) + bloc(b"IEND", b""))

dossier = sys.argv[1]
T = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
png(f"{dossier}/icon.png", T, rendre(T, 1.0, FOND))             # icône iOS / générale : fond plein
png(f"{dossier}/adaptive-icon.png", T, rendre(T, 0.66, None))   # Android : dessin dans la zone sûre (66 %)
print("ok")
