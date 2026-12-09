"""Génère data/reel2027.json depuis le classeur « Planning_2027_Equipe11_vNN.xlsx » (onglets « Janvier 2027 » … « Décembre 2027 »).
Usage : python3 -I convertir2027.py Planning_2027_Equipe11_vNN.xlsx sortie.json
Format d'un jour dans le classeur : 4 lignes (chirurgiens matin, anesthésie matin, chirurgiens après-midi, anesthésie après-midi),
une colonne par salle dans l'ordre des salles de l'application (C à T), puis Renfort (U), Repos (W), Férié posé (X), CP pris (Z),
IADE HS / récup (AB, + en AC, − en AD), date du jour en AF. Absences longues : tableau « Congés » (CongeNom, CongeType, CongeDeb, CongeFin).
Sortie : {"R27": {s, d (matin), pm (après-midi, seulement ce qui change)}, "REEL27": {days: {iso: {p, r, x}}}}
  r : une entrée par IADE et par jour, « NOM 18H » (heure de fin, 11H45 pour une arrivée à 11 h 45), lue par ficheBuildIdx ;
  x : OFF (repos), CA, RF (récupération de férié), REC (« NOM 2H »), AM (arrêt).
Ne jamais afficher les données (noms) : seuls des comptes sont imprimés."""
import openpyxl, re, json, sys, datetime as dt, unicodedata

ROOMS = ['s1','s2','s3','s4','s5','s10','s6','s7','s8','s9','s11','s12','coro1','coro2','coro3','coroeto','endos1','endos2']
HDR = ['SALLE 1','SALLE 2','SALLE 3','SALLE 4','SALLE 5','SALLE 10','SALLE 6','SALLE 7','SALLE 8','SALLE 9','SALLE 11','SALLE 12',
       'CORO 1','CORO 2','CORO 3 RYTHMO','CORO ETO','ENDOS 1','ENDOS 2']
MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']
IADE = {'ALEX':'Alex','RAPHAEL':'Raphaël','NADIA':'Nadia','CYNDIE':'Cindy','CINDY':'Cindy','JEAN-YVES':'Jean Yves','JEAN YVES':'Jean Yves',
        'PHILIPPE':'Philippe','SEBASTIEN':'Sébastien','NATACHA':'Natacha','SYLVAIN':'Sylvain','THIBAULT':'Thibault','CHRISTINE':'Christine',
        'NOUVELLE IADE':'Nouvelle IADE','MARION':'Marion','CAROL':'Carol','NATHALIE':'Nathalie','LAURINE':'Laurine'}
MAR = {'RADUTOIU':'Radutoiu','WOLTER':'Wolter','CACHEUX':'Cacheux','TARTAGLIA':'Tartaglia','LANDI':'Landi','DOBROWOLSKA':'Dobrowolska',
       'MAGHREBI':'Maghrebi','BIANCA':'Bianca','CHAARANI':'Chaarani','CHESSA':'Chessa','CUIGNET':'Cuignet','CUINGNET':'Cuignet','FRATANI':'Fratani',
       'GUINOT':'Guinot','MARCHESAN':'Marchesan','MERIEM':'Meriem','MISSAOUI':'Missaoui','MONTIS':'Montis','MUANASAKA':'Muanasaka','PEREZ':'Perez',
       'SOLTANI':'Soltani','MATRIC':'Matric','DANILA':'Danila','DR MAS':'Mas'}
CHIR = {'MARTINEZ QUENTIN':'Martinez Q','MARTINEZ Q':'Martinez Q','MARTINEZ CLAUDINE':'Martinez C','MARTINEZ C':'Martinez C','MUNETONE':'Muneton',
        'MUNETON':'Muneton','TOURNE':'Tourné','MITRA':'Mitraclips','TAVI CH':'Tavi CH','ETO':'ETO','FIV':'FIV','CARDIO':'Cardio','RYTHMO':'Rythmo',
        'TAVI':'Tavi','GARDE':'Garde'}
SURG = {'BASSIL','TOURNE','BAISSAS','BERGES','RIZK','MUNETONE','MUNETON','NICOLAU','PELISSIER','LANFREY','MAURICE','LASSAVE','BEAUFIGEAU','PERET',
        'FLAGIELLO','MONASSIER','BARDOU','DUGUE','BENBRAHEM','PERU','BONNET','DIAZ','KOUAOUCI','PONSODA','BILLES','BOUGNOL','LAFONT','MENARD','PETIT','MARTINEZ'}

def plain(t): return unicodedata.normalize('NFD', str(t)).encode('ascii', 'ignore').decode().upper()
def sp(t): return re.sub(r'\s+', ' ', str(t or '')).strip()

def label(raw):
    t = sp(raw)
    if not t: return ''
    m = re.match(r'(?i)^cong[ée]\s+(.*)$', t)
    if m: return 'Salle fermée — %s (absent)' % label(m.group(1))
    m = re.match(r'(?i)^ferm[ée]e\s*(.*)$', t)
    if m: return ('Salle fermée ' + m.group(1)).strip()
    t = re.sub(r'(?i)\bmartinez\s+(c|q)[a-zé]+', lambda m: 'MARTINEZ ' + m.group(1).upper(), t)
    parts = [p.strip() for p in re.split(r'\s*[/:]\s*', t) if p.strip()]
    out = []
    for p in parts:
        u = plain(p)
        if u in CHIR: out.append(CHIR[u]); continue
        ws = p.split(' ')
        if len(ws) > 1 and all(plain(w) in SURG for w in ws) and plain(p) not in CHIR:
            out.extend(CHIR.get(plain(w), w.capitalize()) for w in ws); continue
        words = []
        for w in ws:
            uw = plain(w)
            if uw in CHIR: words.append(CHIR[uw])
            elif re.match(r'^\d', w) or uw in ('CH', 'FIV'): words.append(w)
            elif w.isupper(): words.append(w.capitalize())
            else: words.append(w)
        out.append(' '.join(words))
    return ' / '.join(out)

NAMEPAT = re.compile('(' + '|'.join(sorted([re.escape(k) for k in IADE] + [re.escape(k) for k in MAR] + [r'MAR \d+', r'MAR(?= \(|$)'], key=len, reverse=True)) + ')')

def staff(raw):
    """-> liste de (nom, horaire affiché, type 1 IADE / 2 MAR, fin en minutes ou None, début 11h45)"""
    t = sp(raw)
    if not t: return []
    u = plain(t.replace('·', ' / '))
    out = []
    for part in re.split(r'\s*/\s*', u):
        part = part.strip()
        if not part: continue
        m = NAMEPAT.search(part)
        if not m:
            hs = re.match(r'^HS\s+(.*)$', part)
            if hs: out.append(('—', 'HS ' + hs.group(1).replace(' ', ''), 1, None, False))
            continue
        k = m.group(1); rest = part[m.end():].strip()
        if k == 'MAR': out.append(('MAR', '', 2, None, False)); continue
        if k.startswith('MAR '): out.append((k.replace('MAR ', 'MAR '), '', 2, None, False)); continue
        if k in MAR: out.append((MAR[k], '', 2, None, False)); continue
        rest = re.sub(r'\(.*?\)', '', rest).strip()
        start = bool(re.match(r'^11H45', rest))
        ends = [int(a) * 60 + int(b or 0) for a, b in re.findall(r'(\d{1,2})H(\d{2})?(?![\d])', rest)]
        if start: ends = ends[1:] or [18 * 60]
        end = max(ends) if ends else None
        hor = rest
        mm = re.match(r'^(\d{1,2}H(?:\d{2})?)\s*\+\s*HS\s+\d{1,2}H(?:\d{2})?-(\d{1,2}H(?:\d{2})?)$', rest)
        if mm: hor = '%s + HS %s' % (mm.group(1), mm.group(2))
        if 'RENFORT' in rest: hor = 'renfort' + (' après-midi' if 'APRES' in rest else '')
        out.append((IADE[k], hor, 1, end, start))
    return out

def hhmm(m): return '%dH%s' % (m // 60, '%02d' % (m % 60) if m % 60 else '')

def main(src, dst):
    wb = openpyxl.load_workbook(src, data_only=True)
    # roulement de référence (horaire du jour pour « renfort (après-midi) » sans heure)
    wr = wb['Roulement Équipe 11']; roul = {}
    for r in range(5, 16):
        n = wr.cell(r, 1).value
        if not n or plain(n) not in IADE: continue
        for i in range(10):
            v = sp(wr.cell(r, 3 + i).value); mm = re.match(r'^(\d{1,2})H$', plain(v))
            if mm: roul[(IADE[plain(n)], i // 5, i % 5)] = int(mm.group(1)) * 60  # 0 = impaire, 1 = paire
    # absences longues (tableau « Congés »)
    wc = wb['Congés']; absl = []
    for r in range(20, 35):
        n, ty, d0, d1 = (wc.cell(r, c).value for c in range(1, 5))
        if not n or plain(n) not in IADE or not d0: continue
        d1 = d1 or d0; ty = plain(ty)
        cat = 'AM' if ty.startswith('ARRET') else ('RF' if 'FERIE' in ty else ('CA' if ty in ('CP', 'CA') or ty.startswith('C') else None))
        if cat: absl.append((IADE[plain(n)], cat, d0.date() if isinstance(d0, dt.datetime) else d0, d1.date() if isinstance(d1, dt.datetime) else d1))
    S = ['']; si = {'': 0}
    def sid(s):
        if s not in si: si[s] = len(S); S.append(s)
        return si[s]
    def enc(lab, st):
        if not lab and not st: return None
        p = st[0] if st else ('', '', 0)
        e = [sid(lab), sid(p[0]), sid(p[1]), p[2]]
        if len(st) > 1: e.append([[sid(a[0]), sid(a[1])] for a in st[1:]])
        return e
    D, PM, DAYS = {}, {}, {}
    nb_ws, nonlus = 0, 0
    for mi, mn in enumerate(MOIS):
        ws = wb['%s 2027' % mn]; nb_ws += 1
        for r in range(1, ws.max_row + 1):
            hdr = [sp(ws.cell(r, c).value).upper() for c in range(3, 21)]
            if sp(ws.cell(r, 2).value) in ('PAIRE', 'IMPAIRE'):
                assert hdr == HDR, ('en-têtes de salles inattendus', mn, r)
            day = ws.cell(r, 32).value
            if not isinstance(day, dt.datetime) or not re.match(r'^\d', sp(ws.cell(r, 2).value)): continue
            # depuis la v63 la date (AF) est répétée sur les 4 lignes du jour : seule la 1re ligne ouvre le jour
            if r > 1 and ws.cell(r - 1, 32).value == day: continue
            assert sp(ws.cell(r + 1, 2).value) == 'Anesth.' and sp(ws.cell(r + 3, 2).value) == 'Anesth.', (mn, r)
            d = day.date(); iso = d.isoformat(); par = 1 if d.isocalendar()[1] % 2 == 0 else 0
            am, pm, who = {}, {}, {}
            def seen(lst):
                for n, h, ty, end, st in lst:
                    if ty != 1 or n == '—': continue
                    if end is None and 'renfort' in h: end = roul.get((n, par, d.weekday()))
                    w = who.setdefault(n, [None, False])
                    if end is not None: w[0] = max(w[0] or 0, end)
                    w[1] = w[1] or st
            for i, rk in enumerate(ROOMS):
                for half, base, tgt in (('am', r, am), ('pm', r + 2, pm)):
                    st = staff(ws.cell(base + 1, 3 + i).value); seen(st)
                    if sp(ws.cell(base + 1, 3 + i).value) and not st and not re.fullmatch(r'\(.*\)', sp(ws.cell(base + 1, 3 + i).value)): nonlus += 1  # « (…) » seul = annotation
                    tgt[rk] = enc(label(ws.cell(base, 3 + i).value), st)
            for rr in (r + 1, r + 3):
                seen(staff(ws.cell(rr, 21).value))
            D[iso] = {k: v for k, v in am.items() if v}
            diff = {k: v for k, v in pm.items() if v != am.get(k)}
            if diff: PM[iso] = {k: (v or 0) for k, v in diff.items()}
            x = {}
            def addx(cat, n):
                lst = x.setdefault(cat, [])
                if n not in lst: lst.append(n)
            for n in re.split(r'\s*/\s*', plain(sp(ws.cell(r, 23).value))):
                if n in IADE: addx('OFF', plain(IADE[n]))
            for col, cat in ((24, 'RF'), (26, 'CA')):
                for n in re.split(r'\s*/\s*', plain(sp(ws.cell(r, col).value))):
                    if n in IADE: addx(cat, plain(IADE[n]))
            n, moins = plain(sp(ws.cell(r, 28).value)), ws.cell(r, 30).value
            if n in IADE and isinstance(moins, (int, float)) and moins > 0: addx('REC', '%s %sH' % (plain(IADE[n]), ('%g' % moins).replace('.', 'H')))
            for n, cat, d0, d1 in absl:
                if d0 <= d <= d1: addx(cat, plain(n))
            rec = [[i, '', 0, '%s %s' % (plain(n), '11H45' if w[1] else hhmm(w[0]))] for i, (n, w) in enumerate(sorted(who.items())) if w[0] or w[1]]
            DAYS[iso] = {'p': 12 + mi, 'r': rec}
            if x: DAYS[iso]['x'] = x
    out = {'R27': {'s': S, 'd': D, 'pm': PM}, 'REEL27': {'days': DAYS}}
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('%d onglets mois, %d jours (%s → %s), %d demi-journées d\'après-midi différentes, %d cellules non lues'
          % (nb_ws, len(D), min(D), max(D), sum(len(v) for v in PM.values()), nonlus))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
