import json,math,sys
d=json.load(open(sys.argv[1]))
K=10;C=math.cos(math.radians(50))
def P(lon,lat):return ((lon-10)*C*K,-(lat-50)*K)
out=[]
for f in d['features']:
    pr=f['properties'];iso=pr.get('ISO_A2_EH') or pr.get('ISO_A2')
    g=f['geometry'];polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    parts=[]
    for poly in polys:
        for ring in poly[:1]:
            pts=[(x,y) for x,y in ring if -12<x<32 and 34<y<64]
            if len(pts)<4:continue
            q=[];last=None
            for x,y in pts:
                X,Y=P(x,y);X=round(X,1);Y=round(Y,1)
                if last and abs(X-last[0])+abs(Y-last[1])<0.25:continue
                q.append((X,Y));last=(X,Y)
            if len(q)<3:continue
            parts.append('M'+'L'.join(f'{x:g},{y:g}' for x,y in q)+'Z')
    if parts:out.append([iso,''.join(parts)])
json.dump(out,open(sys.argv[2],'w'),separators=(',',':'),ensure_ascii=False)
