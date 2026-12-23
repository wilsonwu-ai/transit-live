"""Regenerate the display grid from public OpenStreetMap Overpass exports.

Supply a directory containing nyc.json and toronto.json, each from an Overpass
'out geom' query on ways tagged railway=subway (NY) or subway and light_rail
(Toronto). See README for bounds, ODbL attribution and the MTA station file.
"""
import collections
import json
import math
from pathlib import Path
import sys

root = Path(sys.argv[1])
output = {}
for city, lon, lat in [('nyc', -74, 40.75), ('toronto', -79.4, 43.7)]:
    src = json.loads((root / f'{city}.json').read_text())
    grid = collections.defaultdict(collections.Counter)
    sx = round(111320 * math.cos(math.radians(lat)) / 40, 3)
    sy = 111320 / 40
    for edge in src['elements']:
        tags = edge['tags']
        if tags.get('service') in ['yard', 'spur', 'siding', 'crossover']:
            continue
        layer = tags.get('layer','0').split(';')[0]
        level = max(-4, min(3, int(layer))) if layer.lstrip('-').isdigit() else 0
        if tags.get('bridge', 'no') != 'no':
            level = max(1, level)
        elif tags.get('tunnel') == 'yes' or tags.get('location') == 'underground':
            level = min(-1, level)
        elif tags.get('cutting') == 'yes':
            level = -0.5
        points = [((p['lon'] - lon) * sx, (p['lat'] - lat) * sy) for p in edge['geometry']]
        for (x, y), (u, v) in zip(points, points[1:]):
            n = max(1, math.ceil(math.hypot(x-u, y-v)*4))
            for i in range(n):
                a = math.floor(x+(u-x)*i/n)
                b = math.floor(y+(v-y)*i/n)
                grid[a*4096+b][level] += 1
    levels = collections.defaultdict(list)
    for key, count in sorted(grid.items()):
        levels[count.most_common(1)[0][0]].append(key)
    output[city] = dict(lon=lon,lat=lat,sx=sx,sy=sy,levels=levels,asOf=src['osm3s']['timestamp_osm_base'])
structures = {'At Grade':0,'Elevated':1,'Embankment':0.5,'Open Cut':-0.5,'Subway':-1,'Viaduct':2}
output['nyc']['stations'] = {s['gtfs_stop_id']:structures[s['structure']] for s in json.loads((root / 'stations.json').read_text())}
Path('src/structures.json').write_text(json.dumps(output,separators=(',',':'))+'\n')
