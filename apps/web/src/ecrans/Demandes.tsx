import { useMemo, useState, type FormEvent } from 'react';
import {
  FAMILIAL_DURATIONS,
  IADE_TEAM,
  soldeCp,
  MAR_NAMES,
  aideTypeDemande,
  apercuCongeAnnuel,
  calendrierAbsences,
  demandeHeures,
  etatComplet,
  formatDateFr,
  leaveImpact,
  parseIsoDate,
  peutDecider,
  professionDuMode,
  reqSign,
  typesDemande,
  type DemandeAbsence,
  type IsoDate,
  type TypePersonnel,
  libelleOnglet,
} from '@planning/domain';
import { deciderDemandeApi, deposerDemandeApi, retirerDemandeApi, type Moi } from '../api';
import { ErreurEdition } from '../composants/edition';
import { useEdition, usePlanning } from '../planning';

/** Équipe d'une profession, triée (sans le remplaçant MAR générique). */
export function equipeDe(role: TypePersonnel): string[] {
  const noms =
    role === 'iade' ? IADE_TEAM.map((p) => p.name) : MAR_NAMES.filter((n) => n !== 'MAR Remplaçant');
  return [...noms].sort((a, b) => a.localeCompare(b, 'fr'));
}

const CLASSE_STATUT = { validé: 'valide', 'en attente': 'attente', refusé: 'refuse' } as const;

export function Statut({ statut }: { statut: string }) {
  const c =
    statut === 'accepté' ? 'valide' : (CLASSE_STATUT[statut as keyof typeof CLASSE_STATUT] ?? 'attente');
  return <span className={`statut ${c}`}>{statut}</span>;
}

const nbJours = (r: DemandeAbsence) =>
  Math.round((parseIsoDate(r.fin).getTime() - parseIsoDate(r.debut).getTime()) / 86400000) + 1;

/** Personne pour qui le compte dépose : lui-même (lecteur), ou un membre de son équipe (éditeur). */
function ChoixPersonne({
  moi,
  role,
  valeur,
  onChange,
}: {
  moi: Moi;
  role: TypePersonnel;
  valeur: string;
  onChange: (n: string) => void;
}) {
  if (!peutDecider(moi.mode, role))
    return (
      <p className="note">
        Pour : <strong>{moi.nom}</strong>
      </p>
    );
  return (
    <label>
      Personne
      <select value={valeur} onChange={(e) => onChange(e.target.value)}>
        {equipeDe(role).map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </label>
  );
}

function FormulaireDemande({
  moi,
  role,
  aujourdhui,
}: {
  moi: Moi;
  role: TypePersonnel;
  aujourdhui: IsoDate;
}) {
  const { donnees, executer, pret, envoi } = useEdition();
  const P = usePlanning();
  const types = typesDemande(role).filter((t) => t !== 'Échange');
  const editeur = peutDecider(moi.mode, role);
  const [name, setName] = useState(editeur ? equipeDe(role)[0]! : moi.nom);
  const [type, setType] = useState(types[0]!);
  const [debut, setDebut] = useState('');
  const [fin, setFin] = useState('');
  const [heures, setHeures] = useState('');
  const avecHeures = demandeHeures(role, type);
  const aide = type === 'Congé événement familial' ? FAMILIAL_DURATIONS : aideTypeDemande(type);
  const person = IADE_TEAM.find((p) => p.name === name);
  const conge = role === 'iade' && type === 'Congé annuel' && !!person;
  // deux soldes de congés payés : calculés seulement pour un congé annuel IADE (parcours de la fiche horaire)
  const soldes = useMemo(() => {
    if (!conge || !person) return undefined;
    const s = soldeCp(P, donnees.leaveRequests, person, parseIsoDate(aujourdhui));
    return { reste: s.precedente.reste, limite: s.precedente.limite, enCours: s.enCours.acquisition.acquis };
  }, [conge, person, P, donnees.leaveRequests, aujourdhui]);
  const apercu = apercuCongeAnnuel(
    P,
    donnees.leaveRequests,
    { role, type, person, debut, fin },
    parseIsoDate(aujourdhui),
    soldes,
  );

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await executer(() =>
      deposerDemandeApi({ role, name, type, debut, fin, ...(avecHeures ? { heures: Number(heures) } : {}) }),
    );
    if (ok) {
      setDebut('');
      setFin('');
      setHeures('');
    }
  };

  return (
    <form className="formulaire grille-formulaire" onSubmit={(e) => void soumettre(e)}>
      <ChoixPersonne moi={moi} role={role} valeur={name} onChange={setName} />
      <label>
        Type de demande
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {types.map((t) => (
            <option key={t} value={t}>
              {reqSign(t)} {t}
            </option>
          ))}
        </select>
      </label>
      <label>
        Du
        <input type="date" required value={debut} onChange={(e) => setDebut(e.target.value)} />
      </label>
      <label>
        Au
        <input
          type="date"
          required
          min={debut || undefined}
          value={fin}
          onChange={(e) => setFin(e.target.value)}
        />
      </label>
      {avecHeures && (
        <label>
          {type === 'Capitalisation heures en plus'
            ? 'Heures faites en plus (heures réelles)'
            : 'Heures à récupérer (heures majorées)'}
          <input
            type="number"
            required
            min="0.25"
            step="0.25"
            value={heures}
            onChange={(e) => setHeures(e.target.value)}
          />
        </label>
      )}
      {aide && <p className="note pleine-largeur">{aide}</p>}
      {apercu && (
        <p className="note pleine-largeur" role="status">
          {apercu}
        </p>
      )}
      <p className="note pleine-largeur">
        Un échange se fait un jour contre un autre : il se dépose dans l’onglet Échanges.
      </p>
      <button type="submit" disabled={!pret || envoi}>
        Envoyer la demande
      </button>
    </form>
  );
}

/** Carte d'une demande ; boutons de décision pour l'éditeur de la profession, retrait pour la personne. */
function CarteDemande({
  req,
  moi,
  impact,
}: {
  req: DemandeAbsence;
  moi: Moi;
  impact: ReturnType<typeof leaveImpact>;
}) {
  const { executer, pret, envoi } = useEdition();
  const decide = req.status === 'en attente' && peutDecider(moi.mode, req.role);
  const retire =
    req.status === 'en attente' && !decide && req.name === moi.nom && professionDuMode(moi.mode) === req.role;
  const nVide = impact && 'list' in impact ? impact.list.length : 0;
  return (
    <li className={`carte demande bord-${req.role}`}>
      <div className="carte-tete">
        <h4>
          {req.name} <span className="note">· {req.role.toUpperCase()}</span>
        </h4>
        <Statut statut={req.status ?? 'en attente'} />
      </div>
      <p className="type-demande">
        <span aria-hidden="true">{reqSign(req.type)}</span> {req.type}
      </p>
      <p className="note">
        {formatDateFr(req.debut)} → {formatDateFr(req.fin)}
        {req.role === 'mar' ? ` · ${nbJours(req)} jour(s)` : ''}
        {req.heures ? ` · ${req.heures} h` : ''}
      </p>
      {decide && impact && (
        <p className={nVide ? 'impact alerte' : 'impact'}>
          {impact.before
            ? 'Contrôle des postes sans IADE : à partir du début de la répartition automatique.'
            : nVide
              ? `Cette absence laisserait ${nVide} poste${nVide > 1 ? 's' : ''} sans IADE : ${impact.list
                  .slice(0, 8)
                  .map((x) => x.text)
                  .join(' ; ')}${nVide > 8 ? ' …' : ''}`
              : 'Tous les postes restent pourvus pendant cette absence.'}
          {impact.truncated ? ' Contrôle limité aux 30 premières semaines.' : ''}
        </p>
      )}
      {decide && (
        <div className="actions">
          <button
            type="button"
            className={nVide ? 'danger-plein' : undefined}
            disabled={!pret || envoi}
            onClick={() => void executer(() => deciderDemandeApi(req.id!, 'validé', nVide > 0))}
          >
            {nVide ? `Valider malgré ${nVide} poste${nVide > 1 ? 's' : ''} sans IADE` : 'Valider'}
          </button>
          <button
            type="button"
            className="danger"
            disabled={!pret || envoi}
            onClick={() => void executer(() => deciderDemandeApi(req.id!, 'refusé'))}
          >
            Refuser
          </button>
        </div>
      )}
      {retire && (
        <button
          type="button"
          className="secondaire"
          disabled={!pret || envoi}
          onClick={() => void executer(() => retirerDemandeApi(req.id!))}
        >
          Retirer ma demande
        </button>
      )}
    </li>
  );
}

function CalendrierAbsences({ date, onDate }: { date: IsoDate; onDate: (iso: IsoDate) => void }) {
  const { donnees } = useEdition();
  const d = parseIsoDate(date);
  const c = calendrierAbsences(donnees.leaveRequests, d.getFullYear(), d.getMonth());
  const titre = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return (
    <div className="calendrier-absences">
      <h3>Absences validées — {titre}</h3>
      <div className="cal-grille" role="presentation">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, i) => (
          <span key={i} className="cal-dow" aria-hidden="true">
            {j}
          </span>
        ))}
        {Array.from({ length: c.decalage }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {c.jours.map((j) => (
          <button
            key={j.iso}
            type="button"
            className={['cal-jour', j.iso === date ? 'choisi' : '', j.ferie ? 'ferie' : ''].join(' ').trim()}
            aria-pressed={j.iso === date}
            aria-label={`${formatDateFr(j.iso)}${j.ferie ? ` — ${j.ferie}` : ''}${j.absents ? ` — ${j.absents} absence(s)` : ''}`}
            onClick={() => onDate(j.iso)}
          >
            <span className="cal-num">{j.jour}</span>
            {j.ferie && <span className="cal-info">Férié</span>}
            {j.absents > 0 && <span className="cal-info abs">{j.absents} abs.</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Onglet « Absences » (« Mes absences » pour un lecteur) : dépôt (pour soi, ou pour son équipe côté éditeur), calendrier des absences validées,
 * demandes en attente à valider et historique, IADE puis MAR.
 */
export function Demandes({
  moi,
  date,
  onDate,
  aujourdhui,
}: {
  moi: Moi;
  date: IsoDate;
  onDate: (iso: IsoDate) => void;
  aujourdhui: IsoDate;
}) {
  const { donnees, reel } = useEdition();
  const role = professionDuMode(moi.mode);
  const etat = useMemo(() => etatComplet(donnees, reel), [donnees, reel]);
  const impacts = useMemo(() => {
    const m = new Map<DemandeAbsence, ReturnType<typeof leaveImpact>>();
    if (peutDecider(moi.mode, 'iade'))
      etat.leaveRequests
        .filter((r) => r.status === 'en attente' && r.role === 'iade')
        .forEach((r) => m.set(r, leaveImpact(etat, r)));
    return m;
  }, [etat, moi.mode]);

  const bloc = (r: TypePersonnel) => {
    const enAttente = donnees.leaveRequests.filter((x) => x.status === 'en attente' && x.role === r);
    const historique = donnees.leaveRequests
      .filter((x) => x.status !== 'en attente' && x.role === r)
      .sort((a, b) => Number(b.id) - Number(a.id));
    const titre = r === 'iade' ? 'IADE' : 'MAR';
    return (
      <section key={r} aria-labelledby={`titre-dem-${r}`}>
        <h3 id={`titre-dem-${r}`}>Demandes {titre} en attente</h3>
        {!peutDecider(moi.mode, r) && (
          <p className="note">
            {r === 'iade'
              ? 'Seuls les éditeurs Cadre IADE 1/2 peuvent valider les demandes IADE.'
              : 'Seul le MAR référent peut valider les demandes MAR.'}
          </p>
        )}
        {enAttente.length === 0 ? (
          <p className="note">Aucune demande en attente.</p>
        ) : (
          <ul className="cartes">
            {enAttente.map((x) => (
              <CarteDemande key={String(x.id)} req={x} moi={moi} impact={impacts.get(x) ?? null} />
            ))}
          </ul>
        )}
        {historique.length > 0 && (
          <details>
            <summary>
              Historique {titre} ({historique.length})
            </summary>
            <ul className="cartes">
              {historique.map((x) => (
                <CarteDemande key={String(x.id)} req={x} moi={moi} impact={null} />
              ))}
            </ul>
          </details>
        )}
      </section>
    );
  };

  return (
    <section aria-labelledby="titre-demandes">
      <h2 id="titre-demandes">{libelleOnglet('conges', moi.mode)}</h2>
      {role ? (
        <>
          <h3>Nouvelle demande {role === 'iade' ? 'IADE' : 'MAR'}</h3>
          <FormulaireDemande moi={moi} role={role} aujourdhui={aujourdhui} />
        </>
      ) : (
        <p className="note">
          Les cadres de bloc consultent les demandes ; elles sont déposées par les IADE et les MAR.
        </p>
      )}
      <ErreurEdition />
      <CalendrierAbsences date={date} onDate={onDate} />
      {bloc('iade')}
      {bloc('mar')}
    </section>
  );
}
