"""Bake City of Toronto open data to compact, local, metre-scale meshes.

Run with a directory containing the five source datasets listed in the README.
Uses GDAL's OpenFileGDB reader via its C API to retain Z and handle TINs.
"""
import csv
import ctypes as ct
from ctypes.util import find_library
from pathlib import Path
import json
import math
import sys
import numpy as np
import shapely as geo
from shapely.affinity import affine_transform

ROOT = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[1] / 'public/toronto'
OUT.mkdir(exist_ok=True)
LAT, LON = 43.642556, -79.387083
COS = math.cos(math.radians(LAT))
MX = 6378137 * math.radians(LON)
MY = 6378137 * math.asinh(math.tan(math.radians(LAT)))


def buildings():
    libraries = list(Path(sys.prefix).glob("lib/python*/site-packages/pyogrio/.dylibs/libgdal*"))
    library = find_library("gdal") or next(iter(libraries), None)
    if not library:
        raise RuntimeError("Install GDAL with the OpenFileGDB driver")
    lib = ct.CDLL(str(library))
    P, I, S, D = ct.c_void_p, ct.c_int, ct.c_char_p, ct.c_double

    def fn(name, result, *args):
        f = getattr(lib, name)
        f.argtypes, f.restype = args, result
        return f

    fn("GDALAllRegister", None)()
    path = str(next(ROOT.glob("*.gdb"))).encode()
    db = fn("GDALOpenEx", P, S, I, P, P, P)(path, 4, None, None, None)
    if not db:
        raise RuntimeError("Could not read " + path.decode())
    layer = fn("GDALDatasetGetLayer", P, P, I)
    filter_rect = fn("OGR_L_SetSpatialFilterRect", None, P, D, D, D, D)
    read = fn("OGR_L_GetNextFeature", P, P)
    field = fn("OGR_F_GetFieldAsInteger", I, P, I)
    steal = fn("OGR_F_StealGeometry", P, P)
    polygons = fn("OGR_G_ForceToMultiPolygon", P, P)
    delete = fn("OGR_F_Destroy", None, P)
    dispose = fn("OGR_G_DestroyGeometry", None, P)
    size = fn("OGR_G_WkbSize", I, P)
    export = fn("OGR_G_ExportToWkb", I, P, I, P)
    name = fn("OGR_L_GetName", S, P)
    geom_type = fn("OGR_G_GetGeometryName", S, P)
    for i in range(fn("GDALDatasetGetLayerCount", I, P)(db)):
        data = layer(db, i)
        tile = name(data).decode()[11:14]
        if tile[:2] not in ('48','49','50','51','52') or tile[-1] not in 'FGHJ':
            continue
        print(tile, flush=True)
        if tile not in ('50G', '50H', '51G','51H'):
            filter_rect(data, MX - 4100/COS, MY - 2000/COS, MX + 4100/COS, MY + 4100/COS)
        while f := read(data):
            ident = field(f, 0)
            height = field(f, 2)
            shape = steal(f)
            if shape and geom_type(shape) != b'MULTIPOLYGON':
                shape = polygons(shape)
            delete(f)
            if not shape:
                continue
            buffer = ct.create_string_buffer(size(shape))
            export(shape, 1, buffer)
            dispose(shape)
            yield ident, height, geo.from_wkb(buffer.raw, on_invalid="ignore")
    fn("GDALClose", I, P)(db)


def flat(coords):
    return [round(v * 4) for xy in coords for v in xy[:2]]


def project(x, y):
    return (x - LON) * 111320 * COS, (LAT - y) * 111320


def blocks():
    result = []
    for ident, h, g in buildings():
        if not g or h < 3 or ident in (2612, 2681):
            continue
        x1, y1, x2, y2 = g.bounds
        x, z = ((x1+x2)*.5-MX)*COS, (MY-(y1+y2)*.5)*COS
        dist = math.hypot(x, z)
        if dist > 4100 or dist > 2500 and h < 14 or dist > 3350 and h < 35:
            continue
        # Combine horizontal and sloping roof faces into stepped envelopes.
        # Each level covers all the floors above it. Omit internal floor slabs.
        parts = geo.get_parts(g)
        points, rings = geo.get_coordinates(parts, include_z=True, return_index=True)
        levels = np.full(len(parts), -np.inf)
        np.maximum.at(levels, rings, points[:, 2])
        levels -= np.max(levels) - h
        area = geo.area(parts) * COS**2
        valid = (area > (0.4 if dist < 1500 else 2)) & (levels > 2)
        if not valid.any():
            continue
        step = max(5, h / 10) if dist < 1750 else max(10, h / 4)
        snap = np.floor((h-levels)/step)
        envelope = geo.Polygon()
        previous = 0
        for band in sorted(set(snap[valid])):
            selected = valid & (snap == band)
            height = int(round(levels[selected].max()))
            tolerance = 0.85 if dist < 1400 else 1.8
            try:
                faces = geo.force_2d(parts[selected])
                roof = geo.union_all(geo.buffer(faces, 0), grid_size=.08)
                envelope = geo.union(roof, envelope, grid_size=.08)
                if envelope.area < previous * 1.12 + 24:
                    continue
                previous = envelope.area
                shape = envelope.buffer(.65, join_style=2).buffer(-.65, join_style=2)
                shape = shape.simplify(tolerance, preserve_topology=False)
            except geo.GEOSException:
                continue
            for poly in geo.get_parts(shape):
                if poly.geom_type != 'Polygon' or poly.area < (38 if dist < 1500 else 170):
                    continue
                coords = [((px-MX)*COS, (MY-py)*COS) for px,py in poly.exterior.coords[:-1]]
                result.append([ident, height, *flat(coords)])
    return result


def street_map():
    widths = {'Major Arterial': 15, 'Minor Arterial': 12, 'Collector': 10,
              'Local': 7, 'Expressway': 13, 'Expressway Ramp': 7, 'Laneway': 4,
              'Trail': 3, 'Major Railway': -1, 'Minor Railway': -1}
    bounds = geo.box(-3600, -3700, 3600, 1800)
    roads, names = [], []
    for row in csv.DictReader((ROOT/'roads.csv').open()):
        kind = row['FEATURE_CODE_DESC']
        if kind not in widths:
            continue
        for path in json.loads(row['geometry'])['coordinates']:
            if len(path) < 2:
                continue
            line = geo.LineString([project(*p[:2]) for p in path])
            if not line.intersects(bounds):
                continue
            for part in geo.get_parts(line.intersection(bounds).simplify(.75)):
                if part.length < 2:
                    continue
                name = row["LINEAR_NAME_FULL"]
                names.append(name if name != "None" else "")
                roads.append([widths[kind], int(kind.startswith('Expressway')), *flat(part.coords)])
    trees = []
    for row in csv.reader((ROOT/'trees.csv').open()):
        if not row[-1].startswith('{'):
            continue
        point = json.loads(row[-1])['coordinates']
        if not point:
            continue
        x,z = project(*point[0][:2])
        if math.hypot(x,z) < 1800:
            trees.extend([round(x*4), round(z*4), round(float(row[-2] or 14))])
    areas = []
    for kind, name in enumerate(['parks', 'lake']):
        for r in json.load((ROOT/(name+'.geojson')).open())['features']:
            if not kind and r['properties']['AREA_CLASS'] not in ('Park', 'Open Green Space', 'Boulevard'):
                continue
            shape = geo.geometry.shape(r['geometry'])
            shape = affine_transform(shape, [COS*111320,0,0,-111320,-LON*COS*111320,LAT*111320])
            if not shape.intersects(bounds):
                continue
            shape = geo.make_valid(shape).intersection(geo.box(-12000,-4600,12000,12000))
            for p in geo.get_parts(shape.simplify(1.6)):
                if p.geom_type=='Polygon' and p.area > 100:
                    areas.append([kind, flat(p.exterior.coords[:-1]), *[flat(h.coords[:-1]) for h in p.interiors]])
    return dict(roads=roads, trees=trees, areas=areas, names=names)


if __name__ == '__main__':
    import gzip
    for name, bake in [('terrain', street_map), ('blocks', blocks)]:
        if len(sys.argv) > 2 and name != sys.argv[2]:
            continue
        raw = json.dumps(bake(), separators=(',', ':')).encode()
        (OUT/(name+'.gz')).write_bytes(gzip.compress(raw, mtime=0))
        print(name, len(raw), flush=True)
