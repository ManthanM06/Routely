"""Refresh the OSM node reference by station code or exact normalized name."""
import json
from pathlib import Path
import re
import sys

data = Path(__file__).resolve().parents[1] / 'data'
stations = json.loads((data / 'stations.json').read_text())
nodes = json.loads(Path(sys.argv[1]).read_text())
reference = {}


def normalize(name):
    return re.sub('[^a-z]', '', name.lower().replace(' junction', '').replace(' railway station', ''))


for code, station in stations.items():
    matches = [n for n in nodes if n['ref'] == code]
    if not matches:
        matches = [n for n in nodes if normalize(n['name']) == normalize(station['name'])]
    if code in ('JOS', 'VDLR'):
        selected = {'JOS':12189363305,'VDLR':1343435452}[code]
        matches = [n for n in nodes if n['id'] == selected]
    if len(matches) != 1:
        raise ValueError(f'Check station {code} manually: {matches}')
    reference[code] = matches[0]

(data / 'station-reference.json').write_text(json.dumps(reference, indent=2, ensure_ascii=False)+'\n')
