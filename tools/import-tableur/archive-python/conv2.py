import json,re,collections,datetime
from conv import staff_list, chir_parse, R, Q, S
ROOMKEYS=['s1','s2','s3','s4','s5','s6','s7','s8','s9','s10','s11','s12','coro1','coro2','coro3','eto','endos1','endos2']
def base_label(l):
    l=re.sub(r'^Salle fermée — ','',l); l=re.sub(r' \((absent|barré en partie)\)$','',l); return l
# habitual rooms learned from the existing per-room data
HAB=collections.defaultdict(collections.Counter)
for iso,d in Q['d'].items():
    wd=datetime.date.fromisoformat(iso).weekday()
    for rk,v in d.items():
        if re.match(r'^s\d+$',rk):
            HAB[(base_label(S[v[0]]),wd)][rk]+=1
            HAB[(base_label(S[v[0]]),None)][rk]+=1
COLDEF={'GYNECO 1':[1,2],'ORTHO':[3,4],'ORTHO 2':[4],'GYNECO 2':[5,6],'CTV':[6,10],'DIG 1':[7],'DIG 2':[8],'ORL':[9]}
def label_of(lab,flag):
    if not lab: return ''
    return 'Salle fermée — %s (absent)'%lab if flag==2 else ('%s (barré en partie)'%lab if flag==1 else lab)
PIN={'IADE ORTHO':[3,4],'ORTHO 2':[4],'iade ortho2':[4],'ESTHETIQUE/VASCULIARE':[4],'DIG 1':[7,8],'DIG 2':[8,7],'ORL':[9],'GYNECO 1':[1,2],'GYNECO 1+':[2,1],'CTV':[6,10],'CTV+':[10,6],'GYNECO 2':[5,6],'ORTHO':[3,4]}
DEDIC={'IADE ORTHO','iade ortho2','ESTHETIQUE/VASCULIARE','GYNECO 1+','CTV+','DIG 1','DIG 2'}
CHIRDEF={'Lanfrey':[5,6]}
def convert(day,cols,iso):
    wd=datetime.date.fromisoformat(iso).weekday()
    cells={c[0]:c for c in day['r']}
    out={}
    def put(room,label,staff):
        if not label and not staff: return
        p=staff[0] if staff else ('','',0)
        out[room]=[label,p[0],p[1],p[2],[(a[0],a[1]) for a in staff[1:]]]
    groups=[];loose=[];lasthdr=''
    for i,h in enumerate(cols):
        c=cells.get(i)
        hh=h or (lasthdr+'+')
        if h: lasthdr=h
        if h in('CHIR CARD','HYBRIDE','ENDO 1','ENDO 2','Z3','CORO PLUS') or hh in('Z1 + Z2','Z1 + Z2+'):
            if not c: continue
            lab,rooms=chir_parse(c[1]); st=staff_list(c[3])
            if h=='CHIR CARD': put('s11',label_of(lab,c[2]),st)
            elif h=='HYBRIDE': put('s12',label_of(lab,c[2]),st)
            elif h=='ENDO 1': put('endos1',label_of(lab,c[2]),st)
            elif h=='ENDO 2': put('endos2',label_of(lab,c[2]),st)
            elif h=='Z3': put('coro3','Rythmo',st)
            elif h=='CORO PLUS': put('coroeto','ETO',st)
            else: put('coro1' if h=='Z1 + Z2' else 'coro2','Cardio',st)
            continue
        if not c: continue
        raw=c[1].strip()
        if raw.lower().startswith('visite') or raw.lower() in('c',): raw=''
        if raw:
            lab,rooms=chir_parse(raw)
            g=next((x for x in groups if x['raw']==raw and len(rooms)>1),None)
            if g: g['cells'].append(staff_list(c[3])); g['flag']=max(g['flag'],c[2])
            else: groups.append({'lab':lab,'flag':c[2],'rooms':rooms,'cells':[staff_list(c[3])],'hdr':hh,'raw':raw,'ded':{},'join':{},'multi':False})
        else:
            loose.append((PIN.get(hh,[]),staff_list(c[3]),hh))
    single=collections.Counter(g['rooms'][0] for g in groups if len(g['rooms'])==1)
    taken=set(single)
    for g in groups:
        if g['lab'] and not g['rooms']:
            cand=CHIRDEF.get(g['lab'],[])+PIN.get(g['hdr'],[])+[int(rk[1:]) for rk,_ in HAB[(g['lab'],wd)].most_common()]
            pick=next((n for n in cand if n and n not in taken),None)
            if pick is not None: g['rooms']=[pick]; taken.add(pick)
    for g in groups:
        if len(g['rooms'])>1 and len(g['cells'])==1:
            rest=[r for r in g['rooms'] if r not in taken]
            g['rooms']=rest or g['rooms'][:1]
    byroom={};merged=[]
    hasI=lambda cc:any(s[2]==1 for c1 in cc for s in c1)
    for g in groups:
        k=tuple(g['rooms'])
        if len(k)==1 and k in byroom:
            o=byroom[k]
            names=[o['lab'],g['lab']] if hasI(o['cells']) or not hasI(g['cells']) else [g['lab'],o['lab']]
            o['cells']=[sum(o['cells']+g['cells'],[])]
            o['lab']=' / '.join(names); o['flag']=min(o['flag'],g['flag'])
        else:
            if len(k)==1: byroom[k]=g
            merged.append(g)
    groups=merged
    owner={}
    for g in groups:
        for r in g['rooms']: owner.setdefault(r,g)
    standalone=collections.defaultdict(list)
    for pins,st,hh in loose:
        tgt=next((p for p in pins if p in owner),None)
        if tgt is not None:
            owner[tgt]['ded' if hh in DEDIC else 'join'].setdefault(tgt,[]).extend(st)
        elif pins: standalone[pins[0]]+=st
        elif groups and groups[-1]['rooms']: groups[-1]['join'].setdefault(groups[-1]['rooms'][-1],[]).extend(st)
    lost=[]
    for g in groups:
        lab=label_of(g['lab'],g['flag']); rooms=g['rooms']
        if not rooms: lost.append(g); continue
        per={r:list(g['ded'].get(r,[])) for r in rooms}
        if len(g['cells'])>1:   # same chir text in two cells: MAR on the first room, IADE on the last
            cs=sorted(g['cells'],key=lambda cc:1 if hasI([cc]) else 0)
            for k,r in enumerate(rooms):
                per[r]=(cs[k] if k<len(cs) else [])+per[r]
            filled=[per[r] for r in rooms if per[r]]
            for r in rooms:
                if not per[r] and filled: per[r]=list(filled[0])
        else:
            own=g['cells'][0]
            lack=[r for r in rooms if not per[r]]
            if lack:
                for r in lack: per[r]=list(own)
            elif own:
                if any(s[2]==1 for s in own): per[rooms[0]]=own+per[rooms[0]]
                else: per[rooms[-1]]=per[rooms[-1]]+own
        for r in rooms:
            st=sorted(per[r]+g['join'].get(r,[]),key=lambda s:0 if s[2]==1 else 1)
            put('s%d'%r,lab,st)
    for r,st in standalone.items():
        if 's%d'%r in out: out['s%d'%r][4]+= [(a[0],a[1]) for a in st]
        else: put('s%d'%r,'',st)
    return out,lost
def decode(v):
    return [S[v[0]],S[v[1]],S[v[2]],v[3],[(S[a],S[b]) for a,b in (v[4] if len(v)>4 else [])]]
if __name__=='__main__':
    bad=0;tot=0
    for iso in sorted(R['days']):
        if not('2026-08-31'<=iso<='2026-10-30'): continue
        d=R['days'][iso]; new,lost=convert(d,R['cols'][str(d['p'])],iso)
        old={k:decode(v) for k,v in Q['d'][iso].items()}
        for rk in ROOMKEYS:
            tot+=1
            a=old.get(rk); b=new.get(rk)
            if b: b=[b[0],b[1],b[2],b[3],b[4]]
            if a!=b: bad+=1; print(iso,rk,'OLD',a,'NEW',b)
        if lost: print(iso,'LOST',lost)
        ok=[k for k in old if k not in ROOMKEYS]
        if ok: print(iso,'otherkeys',ok)
    print(bad,tot)
