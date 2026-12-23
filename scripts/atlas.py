"""Compile GTFS routes, platform sequences, track geometry and service calendars."""
import csv, io, json, os, re, subprocess, zipfile
from collections import defaultdict, Counter
from pathlib import Path

CACHE = Path(os.getenv('GTFS_DIR', '.cache'))
OUT = Path('public/data')
CACHE.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True,parents=True)
S3='https://rrgtfsfeeds.s3.amazonaws.com/'
TTC='merged-gtfs-ttc-routes-and-schedules'
SOURCES={
 'nyc':S3+'gtfs_subway.zip',
 TTC:'https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/b811ead4-6eaf-4adb-8408-d389fb5a069c/resource/c920e221-7a1c-488b-8c5b-6d8cd4e85eaf/download/completegtfs.zip',
 'path':'https://www.panynj.gov/content/dam/path/gtfs/PATH_GTFS.zip',
 'lirr':S3+'gtfslirr.zip','mnr':S3+'gtfsmnr.zip',
 **{'bus_'+x:S3+'gtfs_'+x+'.zip' for x in ('m','bx','b','q','si','busco')}
}

def simplify(points, tol):
    """Preserve turns, dropping nearly collinear points."""
    if len(points)<3:return points
    x,y=points[0]
    dx,dy=points[-1][0]-x,points[-1][1]-y
    mag=dx*dx+dy*dy or 1
    largest=tol*tol
    pivot=0
    for i,(a,b) in enumerate(points):
        u,v=a-x,b-y
        k=min(1,max(0,(u*dx+v*dy)/mag))
        d=(u-dx*k)**2+(v-dy*k)**2
        if d>largest:largest,pivot=d,i
    if not pivot:return [points[0],points[-1]]
    return simplify(points[:pivot+1],tol)[:-1]+simplify(points[pivot:],tol)

def seconds(s):
    h,m,s=map(int,s.split(':'))
    return h*3600+m*60+s

def dataset():
    return dict(routes={},stops={},calendar={},exceptions={},schedule=[],patterns=[],shapes={})

def load(name, datasets):
    print(name, flush=True)
    target=CACHE/name
    if not target.exists():
        subprocess.run(['curl','--retry','3','-fsSL',SOURCES[name],'-o',str(target)],check=True)
    z=zipfile.ZipFile(target)
    def rows(key):
        if key+'.txt' in z.namelist():
            with io.TextIOWrapper(z.open(key+'.txt'),encoding='utf-8-sig',newline='') as f:
                yield from csv.DictReader(f)
    routes={}
    for r in rows('routes'):
        route=r['route_id']
        mode='bus' if name.startswith('bus_') else {'nyc':'subway',TTC:'ttc'}.get(name,name)
        if name==TTC:
            if r['route_type']=='3':mode='ttcbus'
            elif r['route_type']=='0' and route not in ['5','6']:mode='streetcar'
        color=r.get('route_color') or '60727A'
        if mode=='ttc':color={'1':'F7C817','2':'159553','4':'A23EA6','5':'F47B20','6':'667683'}.get(route,color)
        if mode=='streetcar':color='D8313F'
        if mode in ('bus','ttcbus'):color='1665B5'
        label=r.get('route_short_name') or {'mnr':'MN','lirr':'LI'}.get(mode,route)
        title=r['route_long_name']
        if mode=='path':title=r['route_desc'] or title;label='P'
        if mode=='subway' and route in ['GS','FS','H']:label='S'
        routes[route]=(mode,dict(id=route,name=title,label=label,color='#'+color))
    stops={}
    for s in rows('stops'):
        if not (s['stop_lon'] and s['stop_lat']):continue
        n=re.sub(r' - (North|East|West|South)bound Platform.*','',s['stop_name']).removesuffix(' Station')
        stops[s['stop_id']]=[n,round(float(s['stop_lon']),6),round(float(s['stop_lat']),6)]
    calendar={r['service_id']:[r['start_date'],r['end_date'],''.join(r[k] for k in 'monday tuesday wednesday thursday friday saturday sunday'.split())] for r in rows('calendar')}
    exceptions=defaultdict(dict)
    for r in rows('calendar_dates'):exceptions[r['service_id']][r['date']]=int(r['exception_type'])
    shapes=defaultdict(list)
    for s in rows('shapes'):
        shapes[s['shape_id']].append((int(s['shape_pt_sequence']),round(float(s['shape_pt_lon']),6),round(float(s['shape_pt_lat']),6)))
    trips={}
    counts=Counter()
    sample={}
    departures={}
    for r in rows('trips'):
        rid=r['route_id']
        mode,meta=routes[rid]
        ds=datasets[mode]
        ds['routes'][rid]=meta
        sid=r['shape_id']
        key=rid,sid,r.get('direction_id','')
        tid=r['trip_id']
        counts[key]+=1
        if mode in ['bus','ttcbus']:
            departures[tid]=(key,r['service_id'])
            if key in sample:continue
        sample[key]=tid
        trips[tid]=(key,r['service_id'])
    times=defaultdict(list)
    with io.TextIOWrapper(z.open('stop_times.txt'),encoding='utf-8-sig',newline='') as f:
        reader=csv.reader(f)
        names=next(reader)
        it,ia,ip,iq,idep=[names.index(col) for col in ('trip_id','arrival_time','stop_id','stop_sequence','departure_time')]
        for row in reader:
            if row and row[it] in departures and isinstance(departures[row[it]],tuple) and row[idep]:
                key,svc=departures[row[it]]
                departures[row[it]]=[key,svc,seconds(row[idep])]
            if row and row[it] in trips and row[ip] in stops and (row[ia] or row[idep]):
                times[row[it]].append((int(row[iq]),row[ip],seconds(row[ia] or row[idep])))
    patterns={}
    for tid,(key,service) in trips.items():
        rid,sid,direction=key
        mode=routes[rid][0]
        ds=datasets[mode]
        ts=sorted(times[tid])
        if len(ts)<2:continue
        seq=tuple(x[1] for x in ts)
        k=(key,seq)
        bus=mode in ['bus','ttcbus']
        if k not in patterns:
            for stop in seq:ds['stops'][stop]=stops[stop]
            shp=name+':'+sid
            if shp not in ds['shapes']:
                coords=[(x,y) for _,x,y in sorted(shapes.get(sid,[]))]
                ds['shapes'][shp]=simplify(coords,0.000045 if bus else 0.000013)
            patterns[k]=len(ds['patterns'])
            ds['patterns'].append(dict(r=rid,g=shp,s=seq,d=direction,n=counts[key] if bus else 0,t=[x[2]-ts[0][2] for x in ts]))
        index=patterns[k]
        if not bus:
            ds['patterns'][index]['n']+=1
            if service in calendar:ds['calendar'][service]=calendar[service]
            if service in exceptions:ds['exceptions'][service]=exceptions[service]
            if mode in ('subway','ttc','streetcar','path','lirr','mnr'):
                ds['schedule'].append([service,index,ts[0][2],[x[2]-ts[0][2] for x in ts]])
    lookup={key:idx for (key,seq),idx in patterns.items()}
    for item in departures.values():
        if len(item)!=3:continue
        key,svc,depart=item
        if key not in lookup:continue
        ds=datasets[routes[key[0]][0]]
        if svc in calendar:ds['calendar'][svc]=calendar[svc]
        if svc in exceptions:ds['exceptions'][svc]=exceptions[svc]
        ds['schedule'].append([svc,lookup[key],depart])
    print(len(trips),len(patterns),flush=True)

if __name__=='__main__':
    parts=defaultdict(dataset)
    for name in SOURCES:load(name,parts)
    for name,ds in parts.items():
        assert ds['patterns'] and len(ds['stops'])>=10
        schedule={k:ds.pop(k) for k in ['schedule','calendar','exceptions']}
        for suffix,data in [('',ds),('-times',schedule)]:
            if suffix and not data['schedule']:continue
            dest=OUT/(name+suffix+'.json')
            dest.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
            print(dest,len(ds['routes']),len(ds['patterns']),dest.stat().st_size)
