# Convertit le classeur Google « Planning MAR 2027 » (export .xlsx) en data/mar2027.json
# Usage : python3 -I tests/outil-tableur/convertirMar2027.py "Planning MAR 2027.xlsx" data/mar2027.json "source"
# Reprend par jour : astreinte -> astreinteOp, astreinte II -> astreinte2, coro-cs -> coroCs, cs-coro -> csCoro,
# endo-cs -> csApresMidi, cs-J -> csJournee, colonnes OFF -> off. Les salles restent dans le planning 2027 (IADE).
import sys, json, re, difflib, datetime, openpyxl

MAR = ['Bianca','Cacheux','Chaarani','Chessa','Cuignet','Dobrowolska','Fratani','Guinot','Landi','Maghrebi','Marchesan','Mas','Meriem',
       'Missaoui','Montis','Muanasaka','Perez','Radutoiu','Soltani','Tartaglia','Wolter']
COLS = {'astreinte':'astreinteOp', 'astreinte ii':'astreinte2', 'coro-cs':'coroCs', 'cs-coro':'csCoro', 'endo-cs':'csApresMidi', 'cs-j':'csJournee'}
MOIS = {'janvier':1, 'fevrier':2, 'février':2, 'mars':3, 'avril':4, 'mai':5, 'juin':6, 'juillet':7, 'aout':8, 'août':8,
        'septembre':9, 'octobre':10, 'novembre':11, 'decembre':12, 'décembre':12}

def nom(v):
    if not isinstance(v, str): return ''
    t = re.sub(r'\(.*?\)?$', '', v).strip()
    if not t or '/' in t or t.upper() == 'IADE': return ''
    low = {m.lower(): m for m in MAR}
    if t.lower() in low: return low[t.lower()]
    m = difflib.get_close_matches(t.lower(), list(low), n=1, cutoff=0.75)
    return low[m[0]] if m else t

def main(src, dst, label):
    wb = openpyxl.load_workbook(src, data_only=True)
    out, inconnus = {}, set()
    for ws in wb:
        mois = MOIS.get(ws.title.split()[0].lower()); an = int(ws.title.split()[-1])
        hdr = [(str(c.value).strip().lower() if c.value else '') for c in ws[2]]
        for r in ws.iter_rows(min_row=3, values_only=True):
            if not r[0]: continue
            m = re.match(r'\s*(\d+)(?:/(\d+))?', str(r[0]))
            if not m: continue
            j, mm = int(m.group(1)), int(m.group(2)) if m.group(2) else mois
            iso = datetime.date(an, mm, j).isoformat()
            e = {'astreinteOp':'', 'astreinte2':'', 'coroCs':'', 'csCoro':'', 'csApresMidi':'', 'csJournee':'', 'off':[]}
            for i, h in enumerate(hdr):
                if i == 0: continue
                if i >= len(r): break
                n = nom(r[i])
                if not n: continue
                if n not in MAR: inconnus.add(n)
                if h in COLS: e[COLS[h]] = n
                elif h == 'off' and n not in e['off']: e['off'].append(n)
            out[iso] = e
    json.dump({'src': label, 'd': out}, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'jours', min(out), '->', max(out), '| noms hors liste MAR :', sorted(inconnus))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'Planning MAR 2027')
