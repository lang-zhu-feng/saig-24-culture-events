"""Build a small ODbL map from a public Hubei OSM extract. No app DB access."""
import json,sys,osmium
from pathlib import Path
source=Path(sys.argv[1])
bounds=[114.24,30.55,114.41,30.73]
roads={'motorway':4,'trunk':4,'primary':3,'secondary':3,'tertiary':2,'unclassified':1,'residential':1,'pedestrian':1,'living_street':1,'footway':0,'steps':0,'service':0,'path':0,'cycleway':0}
data={'bounds':bounds,'source':'© OpenStreetMap contributors · ODbL 1.0','license':'https://www.openstreetmap.org/copyright',
      'timestamp':osmium.io.Reader(str(source)).header().get('osmosis_replication_timestamp'),'ways':[],'labels':[]}
def inside(x,y):
    return bounds[0]<=x<=bounds[2] and bounds[1]<=y<=bounds[3]
def name(t):
    return (t.get('name:zh') or t.get('name') or '')[:32]
def label(t,x,y):
    n=name(t)
    if not n:return
    if t.get('railway') in ('station','subway_entrance'):k='轨道交通'
    elif t.get('tourism') in ('museum','attraction','gallery') or t.get('amenity') in ('library','arts_centre','theatre','community_centre','cinema'):k='文化'
    elif t.get('leisure') in ('park','garden','stadium') or t.get('place')=='square':k='公园广场'
    elif t.get('historic') in ('monument','memorial','building','ruins'):k='历史建筑'
    else:return
    data['labels'].append([n,k,round(x,6),round(y,6)])

class Extract(osmium.SimpleHandler):
    def area(self,a):
        if a.from_way() or a.tags.get('natural')!='water':return
        for ring in a.outer_rings():
            if not any(n.location.valid() and inside(n.lon,n.lat) for n in ring):continue
            pts=[round(v,6) for n in ring if n.location.valid() for v in (n.lon,n.lat)]
            data['ways'].append([-2,name(a.tags),pts])
    def node(self,n):
        if n.location.valid() and inside(n.lon,n.lat):label(n.tags,n.lon,n.lat)
    def way(self,w):
        tags=w.tags
        if tags.get('area')!='yes' and tags.get('highway') in roads:k=roads[tags['highway']]
        elif tags.get('natural')=='water' or tags.get('waterway')=='riverbank':k=-2
        elif tags.get('leisure') in ('park','garden') or tags.get('landuse') in ('forest','grass'):k=-1
        elif 'building' in tags:k=-3
        elif tags.get('waterway') in ('river','canal'):k=-4
        else:return
        if not any(n.location.valid() and inside(n.lon,n.lat) for n in w.nodes):return
        pts=[(round(n.lon,6),round(n.lat,6)) for n in w.nodes if n.location.valid()]
        if len(pts)<2:return
        x,y=pts[len(pts)//2]
        if k<0 and inside(x,y):label(tags,x,y)
        if k==-3 and not (114.275<x<114.335 and 30.57<y<30.63):return
        if k==0 and not (114.26<x<114.36 and 30.565<y<30.665):return
        if k in (-1,-2,-3) and pts[0]!=pts[-1]:return
        data['ways'].append([k,name(tags) if k>0 or k in (-1,-2,-4) else '',[v for p in pts for v in p]])
Extract().apply_file(str(source),locations=True,idx='flex_mem')
data['ways'].sort(key=lambda w:w[0])
Path('web08/streets.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
import gzip
Path('web08/streets.json.gz').write_bytes(gzip.compress(Path('web08/streets.json').read_bytes(),mtime=0))
from collections import Counter
print(len(data['labels']),Counter(w[0] for w in data['ways']))
print([w[:2]+[w[2][:4]] for w in data['ways'] if '黎黄陂' in w[1]][:6])
