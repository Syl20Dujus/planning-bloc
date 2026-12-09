import json,re,collections
import os
_D=json.load(open(os.environ['REEL_JSON'])); R=_D['REEL26']; Q=_D['R26R']
S=Q['s']
IADE={'NADIA':'Nadia','CINDY':'Cindy','CYNDIE':'Cindy','JEAN YVES':'Jean Yves','PHILIPPE':'Philippe','CHRISTINE':'Christine','ALEX':'Alex','RAPHAËL':'Raphaël','CAROL':'Carol','SEBASTIEN':'Sébastien','NATHALIE':'Nathalie','SYLVAIN':'Sylvain','THIBAULT':'Thibault','MARION':'Marion','NATACHA':'Natacha','LAURINE':'Laurine','ANGELIQUE':'Angélique','ANGÉLIQUE':'Angélique','ARTHUR':'Arthur','WENDY':'Wendy'}
MAR={'RADUTOIU':'Radutoiu','WOLTER':'Wolter','CACHEUX':'Cacheux','TARTAGLIA':'Tartaglia','LANDI':'Landi','DOBROWOLSKA':'Dobrowolska','MAGHREBI':'Maghrebi','BIANCA':'Bianca','CHAARANI':'Chaarani','CHESSA':'Chessa','CUIGNET':'Cuignet','CUINGNET':'Cuignet','FRATANI':'Fratani','GUINOT':'Guinot','MARCHESAN':'Marchesan','MERIEM':'Meriem','MISSAOUI':'Missaoui','MONTIS':'Montis','MUANASAKA':'Muanasaka','PEREZ':'Perez','SOLTANI':'Soltani','MATRIC':'Matric','DANILA':'Danila'}
def staff_list(t):
    """-> list of (name,hor,type)"""
    out=[]
    t=t.replace(' / ',' ').strip()
    if not t: return out
    names=sorted(list(IADE)+list(MAR),key=len,reverse=True)
    pat=re.compile('('+'|'.join(re.escape(n) for n in names)+')')
    parts=pat.split(t.upper())
    i=1
    while i<len(parts):
        n=parts[i]; rest=parts[i+1].strip(' .') if i+1<len(parts) else ''
        if n in IADE:
            h=rest.upper().replace('SUP','sup')
            h=re.sub(r'\s+',' ',h)
            out.append((IADE[n],h,1))
        else: out.append((MAR[n],'',2))
        i+=2
    if not out:
        m=re.match(r'^(\d+)\s*H?$',t)
        if m: out.append(('—',m.group(1)+'H',1))
    return out
def cap(n):
    return ' '.join(w[:1].upper()+w[1:].lower() if not re.match(r'^\d',w) and w.upper() not in('CH','Q','C') else w.upper() for w in n.split())
FIX={'Tourne':'Tourné','Ryhmo':'Rythmo','Mitraclips':'Mitraclips','Martinez':'Martinez'}
def chir_parse(t):
    """-> (label, rooms[], )"""
    s=t.strip()
    rooms=[]
    low=s.lower()
    # lassave martinez 9 - 13H
    time=''
    m=re.search(r'-\s*(\d+)\s*H\b',s,re.I)
    if m: time=m.group(1)+'H'; s=s[:m.start()]+s[m.end():]
    s2=s
    # room numbers: standalone ints not followed by H
    def repl(mm):
        rooms.append(int(mm.group(1))); return ' '
    s2=re.sub(r'(?<![\dH])(\d{1,2})(?![\dH])(?!\s*H\b)',repl,s2)
    s2=s2.replace('&',' ')
    s2=re.sub(r'\s+',' ',s2).strip(' -')
    parts=[p.strip() for p in re.split(r'/',s2) if p.strip()]
    if low.startswith('lassave martinez'): parts=['Lassave','Martinez Q']
    elif re.search(r'[A-Z]{3,}.* [a-zé]{4,}$',s2) and '/' not in s2:
        mm=re.match(r'^(.*?) ([a-zé ]+)$',s2); parts=[mm.group(1)]+[mm.group(2)]
    lab=' / '.join(FIX.get(cap(p),cap(p)) for p in parts)
    lab=lab.replace('De La Semaine','').strip()
    if time: lab+=' '+time
    return lab,rooms
if __name__=='__main__':
    seen=collections.Counter()
    for iso,d in R['days'].items():
        for c in d['r']:
            if c[1]: seen[c[1]]+=1
            for n,h,t in staff_list(c[3]): pass
            if c[3] and not staff_list(c[3]): print('UNPARSED staff',iso,c)
    for k,v in sorted(seen.items()): print(v,repr(k),chir_parse(k))
