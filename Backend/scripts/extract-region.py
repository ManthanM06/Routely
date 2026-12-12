"""Clip Western Zone OSM to MMR roads and railway reference points (requires osmium)."""
import json
import sys
import osmium as osm

source, target, reference = sys.argv[1:]
stations = []
def inside(p):
    return p.valid() and 18.70 <= p.lat <= 20.04 and 72.66 <= p.lon <= 73.56

rail = osm.filter.TagFilter(('railway', 'station'), ('railway', 'halt'))
for node in osm.FileProcessor(source, osm.osm.NODE).with_filter(rail):
    if inside(node.location):
        stations.append(dict(id=node.id, lat=node.location.lat, lng=node.location.lon,
                             name=node.tags.get('name:en', node.tags.get('name','')), ref=node.tags.get('ref','')))
# Keep full ways and their referenced nodes. The extract contains no POI-only nodes.
highways = osm.filter.KeyFilter('highway','railway')
with osm.BackReferenceWriter(target, ref_src=source, overwrite=True) as writer:
    for way in osm.FileProcessor(source, osm.osm.NODE | osm.osm.WAY).with_locations('sparse_mem_array').with_filter(highways):
        if not way.is_way() or not any(inside(n.location) for n in way.nodes):
            continue
        if way.tags.get('railway') == 'station':
            nodes = [n for n in way.nodes if n.location.valid()]
            stations.append(dict(id=way.id, way=True, lat=round(sum(n.lat for n in nodes)/len(nodes),7),
                                 lng=round(sum(n.lon for n in nodes)/len(nodes),7),
                                 name=way.tags.get('name:en', way.tags.get('name','')), ref=way.tags.get('ref','')))
        if 'highway' in way.tags:
            writer.add_way(way)

with open(reference, 'w') as file:
    json.dump(stations, file, ensure_ascii=False, indent=2)

