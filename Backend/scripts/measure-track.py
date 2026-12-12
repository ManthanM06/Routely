"""Measure suburban station links along OSM rail ways. Requires pyosmium."""
import collections
import heapq
import json
import math
from pathlib import Path
import sys
import osmium as osm

data = Path(__file__).resolve().parents[1] / 'data'
stations = json.loads((data / 'station-reference.json').read_text())
services = json.loads((data / 'trains.json').read_text())
nodes = {}
graph = collections.defaultdict(list)
cells = collections.defaultdict(list)


def distance(a, b):
    return math.hypot((a[0]-b[0])*111195, (a[1]-b[1])*105050)


def nearby(point):
    y, x = [round(n*100) for n in point]
    for row in range(y-1, y+2):
        for col in range(x-1, x+2):
            for node in cells[row, col]:
                gap = distance(point, nodes[node])
                if gap <= 250:
                    yield node, gap


def measure(origin, destination):
    # Multiple parallel tracks may serve one station. Penalize lateral gaps
    # when selecting the path, then report just the track length.
    starts = dict(nearby(origin))
    ends = dict(nearby(destination))
    queue = [(gap*4, node, 0) for node, gap in starts.items()]
    heapq.heapify(queue)
    seen = set()
    best, length = distance(origin, destination)*2.5 + 500, None
    while queue:
        cost, node, rail = heapq.heappop(queue)
        if cost >= best:
            break
        if node in seen:
            continue
        seen.add(node)
        if node in ends and cost + ends[node]*4 < best:
            best, length = cost + ends[node]*4, rail
        for adjacent, weight in graph[node]:
            if adjacent not in seen:
                heapq.heappush(queue, (cost+weight, adjacent, rail+weight))
    return length


rails = osm.filter.TagFilter(('railway', 'rail'))
reader = osm.FileProcessor(sys.argv[1], osm.osm.NODE | osm.osm.WAY).with_locations('sparse_mem_array')
for way in reader.with_filter(rails):
    if not way.is_way() or way.tags.get('service') in ('yard','siding','spur'):
        continue
    previous = None
    for n in way.nodes:
        if not n.location.valid() or not (18.7 <= n.lat <= 20.04 and 72.66 <= n.lon <= 73.56):
            previous = None
            continue
        if n.ref not in nodes:
            nodes[n.ref] = (n.lat, n.lon)
            cells[round(n.lat*100),round(n.lon*100)].append(n.ref)
        if previous is not None:
            weight = distance(nodes[previous], nodes[n.ref])
            graph[previous].append((n.ref, weight))
            graph[n.ref].append((previous, weight))
        previous = n.ref

links = {}
pairs = {tuple(sorted(pair)) for trip in services for pair in zip(trip['stations_halted'],trip['stations_halted'][1:])}
for a, b in sorted(pairs):
    start, end = [(stations[k]['lat'], stations[k]['lng']) for k in (a,b)]
    length = measure(start,end)
    direct = distance(start,end)
    if length and .95*direct <= length <= 2.5*direct:
        links[a+'/'+b] = round(length/1000,3)
    else:
        print('Unmeasured',a,b,length,direct)
(data / 'track-km.json').write_text(json.dumps(links,indent=2)+'\n')
