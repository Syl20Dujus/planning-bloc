import openpyxl,re,json,datetime,sys
from openpyxl.cell.rich_text import CellRichText,TextBlock
from openpyxl.utils import get_column_letter as L, column_index_from_string as CI
MOIS=['JANVIER','FEVRIER','MARS','AVRIL','MAI','JUIN','JUILLET','AOUT','SEPTEMBRE','OCTOBRE','NOVEMBRE','DECEMBRE']
CATS={'OFF':'OFF','CA':'CA','REC':'REC','ARRET MALADIE':'AM','SANS SOLDE':'SS','SS':'SS'}
def norm(t): return re.sub(r'\s+',' ',str(t)).strip()
def cellinfo(c):
    v=c.value
    if v is None: return '',0
    if isinstance(v,CellRichText):
        parts=[];st=[];un=''
        for b in v:
            if isinstance(b,TextBlock): parts.append(b.text); 
            else: parts.append(str(b))
            sb=bool(isinstance(b,TextBlock) and b.font and b.font.strike) or (not isinstance(b,TextBlock) and bool(c.font and c.font.strike))
            if not sb: un+=str(b)
            if str(b).strip(): st.append(bool(isinstance(b,TextBlock) and b.font and b.font.strike) or (not isinstance(b,TextBlock) and bool(c.font and c.font.strike)))
        t=norm(''.join(parts)); 
        flag=2 if st and all(st) else (1 if any(st) else 0)
        if flag==1 and not __import__('re').sub(r'[\d\s&/\-H.]','',un): flag=2
        return t,flag
    if isinstance(v,(datetime.datetime,datetime.date)): return v,0
    if isinstance(v,float) and v.is_integer(): v=int(v)
    t=norm(v); return t,(2 if t and c.font and c.font.strike else 0)
def parse(path,months):
    wb=openpyxl.load_workbook(path,rich_text=True)
    out={}
    for m in months:
        ws=wb[MOIS[m]+' 2026']
        rows=list(ws.iter_rows())
        hdr=None; cats={}
        def hdrmap(row):
            hs=[(c.column,CATS[norm(c.value).upper()]) for c in row if c.column>=CI('V') and c.value and norm(c.value).upper() in CATS]
            if len(hs)<3: return None
            mp={}; hs.sort()
            for k,(col,cat) in enumerate(hs):
                end=hs[k+1][0] if k+1<len(hs) else 80
                for cc in range(col,end): mp[cc]=cat
            return mp
        for row in rows:
            mp=hdrmap(row)
            if mp: cats=mp; break
        def rend(): return min(cats) if cats else CI('V')
        for i,row in enumerate(rows):
            b=norm(row[1].value) if len(row)>1 and row[1].value else ''
            a=row[0].value
            if b in('PAIRE','IMPAIRE'):
                hdr={}
                for c in row[2:]:
                    if c.column>=rend(): break
                    hdr[c.column]=norm(c.value) if c.value else ''
            elif b=='CHIRURGIENS' and isinstance(a,(datetime.datetime,datetime.date)):
                iso=(a.date() if isinstance(a,datetime.datetime) else a).isoformat()
                mar=rows[i+1]
                mp=hdrmap(row)
                if mp: cats=mp
                r=[];x={};xs=[]
                for c in row:
                    col=c.column
                    if col<3: continue
                    if col<rend():
                        ct,cf=cellinfo(c); st,sf=cellinfo(mar[col-1]) if col-1<len(mar) else ('',0)
                        if ct or st: r.append([col-3,ct,cf,st,sf])
                for rr in (row,mar):
                  for c in rr:
                    col=c.column
                    if col<rend(): continue
                    t,f=cellinfo(c)
                    if not t or t.upper() in CATS: continue
                    k=cats.get(col)
                    xs.append((k,t,f,col))
                out[iso]={'p':m,'r':r,'xs':xs,'hdr':[hdr.get(cc,'') for cc in range(3,rend())] if hdr else None}
    return out
if __name__=='__main__':
    res=parse(sys.argv[1],[int(a) for a in sys.argv[2].split(',')])
    json.dump(res,open(sys.argv[3],'w'),ensure_ascii=False,default=str)
    print(len(res),min(res),max(res))
