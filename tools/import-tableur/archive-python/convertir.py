"""Régénère data/reel2026.json depuis le tableur « PLANNING 2026 » exporté en .xlsx.
Usage : REEL_JSON=<app>/data/reel2026.json python3 convertir.py PLANNING.xlsx 8,9,10,11 sortie.json
  (mois 0 = janvier … 11 = décembre ; seuls ces mois sont relus, les autres restent tels quels)."""
import json,re,sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from xparse import parse
from conv2 import convert,decode,R,Q,S
from conv import staff_list
IADE=['NADIA','CINDY','CYNDIE','JEAN YVES','PHILIPPE','CHRISTINE','ALEX','RAPHAËL','RAPHAEL','CAROL','SEBASTIEN','NATHALIE','SYLVAIN','THIBAULT','MARION','NATACHA']
def xconv(d):
    r=[[c[0],c[1],c[2],c[3]] for c in d['r']]; x={}
    for k,t,f,col in d['xs']:
        if not k or not any(t.upper().startswith(n) for n in IADE): continue
        if k=='OFF': t=re.sub(r'\s+R$','',t)
        x.setdefault(k,[]).append(t)
    return {'p':d['p'],'r':r,'x':x}
P=parse(sys.argv[1],[int(a) for a in sys.argv[2].split(',')])
idx={s:i for i,s in enumerate(S)}
def sid(s):
    if s not in idx: idx[s]=len(S); S.append(s)
    return idx[s]
chg=0
for iso in sorted(P):
    n=xconv(P[iso]); nc=len(R['cols'][str(n['p'])]); n['r']=[c for c in n['r'] if c[0]<nc]
    for c in n['r']:
        c[3]=re.sub(r'(\d+H)\.$',r'\1',c[3]); c[1]=c[1].replace(' de la semaine','')
        if c[3] and not staff_list(c[3]): print('NON LU',iso,c)
    o=R['days'].get(iso,{}); rec={'p':n['p'],'r':n['r']}
    if n['x']: rec['x']=n['x']
    R['days'][iso]=rec
    if o.get('r')==n['r'] and iso in Q['d']: continue
    chg+=1; out,lost=convert(rec,R['cols'][str(rec['p'])],iso)
    if lost: print('PERDU',iso,[(g['lab'],g['raw']) for g in lost])
    old={k:decode(v) for k,v in Q['d'].get(iso,{}).items()}
    for rk,v in list(out.items()):
        a=old.get(rk)
        if a and a[0]==v[0] and sorted([(a[1],a[2])]+[tuple(x) for x in a[4]])==sorted([(v[1],v[2])]+[tuple(x) for x in v[4]]): out[rk]=a
    nd={}
    for rk,v in out.items():
        e=[sid(v[0]),sid(v[1]),sid(v[2]),v[3]]
        if v[4]: e.append([[sid(a),sid(b)] for a,b in v[4]])
        nd[rk]=e
    Q['d'][iso]=nd
json.dump({'R26R':Q,'REEL26':R},open(sys.argv[3],'w'),ensure_ascii=False,separators=(',',':'))
print(len(P),'jours relus,',chg,'jours de salles recalculés')
