import { useEffect, useState } from 'react';
import {
  GROUPES_ONGLETS,
  ONGLETS,
  libelleOnglet,
  VISITES,
  astuceAAfficher,
  etapesVisibles,
  visiteAccueil,
  visiteAuto,
  visitesDuMode,
  type EtapeVisite,
  estEditeur,
  estEditeurIade,
  estEditeurMar,
  ongletInitial,
  ongletsPrincipaux,
  ongletsVisibles,
  secteurDeOnglet,
  toIso,
  type GroupeOnglets,
  type IsoDate,
  type Onglet,
} from '@planning/domain';
import type { Moi } from '../api';
import { Astuce, CentreAide, VisiteGuidee, useProgressionAide } from '../composants/aide';
import { Icone, LIBELLES_COURTS, useTelephone } from '../composants/navigation';
import { FournisseurPaie } from '../paie';
import { FournisseurPlanning } from '../planning';
import { ATraiter, PastilleATraiter } from './ATraiter';
import { Compta } from './Compta';
import { MesCompteurs } from './MesCompteurs';
import { Conformite } from './Conformite';
import { Chirurgiens } from './Chirurgiens';
import { ComptesDroits } from './ComptesDroits';
import { Demandes } from './Demandes';
import { Echanges } from './Echanges';
import { EquiteHeures } from './EquiteHeures';
import { Historique } from './Historique';
import { Legende } from './Legende';
import { Competences, EquipeIade, EquipeMar } from './Equipes';
import { MonContrat } from './MonContrat';
import { MonPlanning } from './MonPlanning';
import { PlanningMois } from './PlanningMois';
import { PlanningTypes } from './PlanningTypes';
import { Programmation } from './Programmation';
import { Salles } from './Salles';
import { Souhaits } from './Souhaits';
import { VacationsMar } from './VacationsMar';
import { VueEnsemble } from './VueEnsemble';
import { VueGlobale } from './VueGlobale';

/** Onglets dont l'écran est porté dans cette version ; les autres annoncent leur étape. */
const PORTES: readonly Onglet[] = [
  'bloc',
  'crori',
  'endo',
  'vueglobale',
  'planningmois',
  'monplanning',
  'planningtypes',
  'dashboard',
  'conformite',
  'equipe',
  'competences',
  'competencesmar',
  'programmation',
  'conges',
  'echanges',
  'souhaits',
  'perso',
  'compta',
  'alertes',
  'marextra',
  'equipemar',
  'historique',
  'droits',
  'chirurgiens',
  'legende',
];

/**
 * Application connectée : en-tête, onglets autorisés par le mode de la personne, écran courant.
 * Sur téléphone, les onglets passent dans une barre basse (trois écrans principaux + « Plus », qui ouvre la liste
 * complète et les actions du compte).
 */
export function Coquille({
  moi,
  aujourdhui,
  onDeconnexion,
  onChangerMotDePasse,
}: {
  moi: Moi;
  aujourdhui: Date;
  onDeconnexion: () => void;
  onChangerMotDePasse: () => void;
}) {
  const visibles = ongletsVisibles(moi.mode);
  const [onglet, setOnglet] = useState<Onglet>(() => ongletInitial(moi.mode));
  const [date, setDate] = useState<IsoDate>(toIso(aujourdhui));
  const [menuOuvert, setMenuOuvert] = useState(false);
  const telephone = useTelephone();
  const editeur = estEditeur(moi.mode);
  // vacations MAR et règles MAR : MAR référent et cadres IADE (comme l’ancienne appli)
  const editionMar = estEditeurMar(moi.mode) || estEditeurIade(moi.mode);
  const actif = visibles.includes(onglet) ? onglet : ongletInitial(moi.mode);
  const libelle = libelleOnglet(actif, moi.mode);
  const groupes = Object.keys(GROUPES_ONGLETS) as GroupeOnglets[];
  const secteur = secteurDeOnglet(actif);
  const principaux = ongletsPrincipaux(moi.mode);

  useEffect(() => {
    if (!menuOuvert) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOuvert(false);
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [menuOuvert]);

  const ouvrir = (o: Onglet) => {
    setOnglet(o);
    setMenuOuvert(false);
    if (telephone) window.scrollTo(0, 0);
  };

  // Aide : visite de bienvenue à la première connexion, mini-guides depuis « ? », astuce de première ouverture.
  const aide = useProgressionAide(moi.id);
  const [centreOuvert, setCentreOuvert] = useState(false);
  const [visite, setVisite] = useState<{ id: string; etapes: EtapeVisite[]; i: number } | null>(null);
  const lancer = (id: string) => {
    const v = VISITES.find((x) => x.id === id);
    const etapes = v ? etapesVisibles(v, visibles) : [];
    setCentreOuvert(false);
    if (!etapes.length) return;
    setVisite({ id, etapes, i: 0 });
    if (etapes[0]!.tab) ouvrir(etapes[0]!.tab);
  };
  const allerA = (i: number) => {
    if (!visite) return;
    setVisite({ ...visite, i });
    const tab = visite.etapes[i]!.tab;
    if (tab) ouvrir(tab);
  };
  const finirVisite = () => {
    if (visite) aide.terminer(visite.id);
    setVisite(null);
  };
  const [accueil] = useState(() => visiteAuto(aide.progression, moi.mode));
  useEffect(() => {
    if (accueil) lancer(accueil);
    // une seule fois, à l'ouverture de la session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const astuce = astuceAAfficher(aide.progression, actif, visite !== null || centreOuvert);

  const actionsCompte = (
    <div className="actions">
      <button type="button" className="secondaire" onClick={onChangerMotDePasse}>
        Changer le mot de passe
      </button>
      <button type="button" className="secondaire" onClick={onDeconnexion}>
        Se déconnecter
      </button>
    </div>
  );

  return (
    <FournisseurPlanning>
      <header className="entete">
        <div>
          <p className="titre-appli">Planning Bloc Opératoire</p>
          <p className="note">
            {moi.nom} · {moi.modeLibelle}
            {editeur ? '' : ' (lecture seule)'}
          </p>
        </div>
        <div className="actions">
          <button
            type="button"
            className="secondaire icone-seule"
            aria-label="Aide"
            aria-haspopup="dialog"
            onClick={() => setCentreOuvert(true)}
          >
            ?
          </button>
          {!telephone && actionsCompte}
        </div>
      </header>
      {centreOuvert && (
        <CentreAide
          visites={visitesDuMode(moi.mode)}
          progression={aide.progression}
          onLancer={lancer}
          onRevoir={() => {
            aide.reinitialiser();
            const w = visiteAccueil(moi.mode);
            if (w) lancer(w);
            else setCentreOuvert(false);
          }}
          onFermer={() => setCentreOuvert(false)}
        />
      )}
      {visite && (
        <VisiteGuidee
          etapes={visite.etapes}
          index={visite.i}
          onPrecedent={() => allerA(visite.i - 1)}
          onSuivant={() => (visite.i < visite.etapes.length - 1 ? allerA(visite.i + 1) : finirVisite())}
          onPasser={finirVisite}
        />
      )}
      {(!telephone || menuOuvert) && (
        <nav className={telephone ? 'onglets panneau-plus' : 'onglets'} id="menu-ecrans" aria-label="Écrans">
          {groupes.map((g) => {
            const liste = ONGLETS.filter((o) => o.groupe === g && visibles.includes(o.id));
            if (!liste.length) return null;
            return (
              <div key={g} className="groupe-onglets" role="group" aria-label={GROUPES_ONGLETS[g]}>
                <span className="libelle-groupe" aria-hidden="true">
                  {GROUPES_ONGLETS[g]}
                </span>
                {liste.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-current={o.id === actif ? 'page' : undefined}
                    className={o.id === actif ? 'onglet actif' : 'onglet'}
                    onClick={() => ouvrir(o.id)}
                  >
                    {libelleOnglet(o.id, moi.mode)}
                    {o.id === 'alertes' && <PastilleATraiter moi={moi} aujourdhui={toIso(aujourdhui)} />}
                  </button>
                ))}
              </div>
            );
          })}
          {telephone && (
            <div className="groupe-onglets" role="group" aria-label="Compte">
              <span className="libelle-groupe" aria-hidden="true">
                Compte
              </span>
              {actionsCompte}
            </div>
          )}
        </nav>
      )}
      <main className="contenu">
        <h1 className="visuellement-cache">Planning Bloc Opératoire — {libelle}</h1>
        {astuce && <Astuce texte={astuce} onCompris={() => aide.lireAstuce(actif)} />}
        {secteur && <Salles key={secteur} secteur={secteur} date={date} onDate={setDate} editeur={editeur} />}
        {actif === 'vueglobale' && <VueGlobale date={date} onDate={setDate} editionMar={editionMar} />}
        {actif === 'marextra' && <VacationsMar moi={moi} date={date} onDate={setDate} />}
        {actif === 'planningmois' && (
          <PlanningMois
            date={date}
            equipeParDefaut={moi.categorie === 'mar' ? 'mar' : 'iade'}
            editeur={editeur}
            aujourdhui={toIso(aujourdhui)}
            onOuvrirJour={(iso) => {
              setDate(iso);
              ouvrir('bloc');
            }}
          />
        )}
        {actif === 'monplanning' && (
          <MonPlanning
            moi={moi}
            date={date}
            aujourdhui={toIso(aujourdhui)}
            entete={
              moi.categorie === 'iade' && visibles.includes('perso') ? (
                <FournisseurPaie maintenant={aujourdhui}>
                  <MesCompteurs moi={moi} onDetail={() => ouvrir('perso')} />
                </FournisseurPaie>
              ) : undefined
            }
          />
        )}
        {actif === 'planningtypes' && <PlanningTypes />}
        {actif === 'programmation' && <Programmation date={date} />}
        {actif === 'conformite' && (
          <Conformite
            date={date}
            onDate={setDate}
            reglesMar={editionMar}
            repartition={estEditeurIade(moi.mode)}
          />
        )}
        {actif === 'dashboard' && (
          <>
            <VueEnsemble date={date} onDate={setDate} />
            {estEditeurIade(moi.mode) && (
              <FournisseurPaie maintenant={aujourdhui}>
                <EquiteHeures aujourdhui={toIso(aujourdhui)} />
              </FournisseurPaie>
            )}
          </>
        )}
        {actif === 'equipe' && <EquipeIade />}
        {actif === 'equipemar' && <EquipeMar />}
        {actif === 'droits' && <ComptesDroits moi={moi} />}
        {actif === 'chirurgiens' && <Chirurgiens aujourdhui={toIso(aujourdhui)} />}
        {actif === 'legende' && <Legende />}
        {actif === 'competences' && <Competences type="iade" />}
        {actif === 'competencesmar' && <Competences type="mar" />}
        {actif === 'conges' && (
          <Demandes moi={moi} date={date} onDate={setDate} aujourdhui={toIso(aujourdhui)} />
        )}
        {actif === 'echanges' && <Echanges moi={moi} />}
        {actif === 'historique' && <Historique moi={moi} />}
        {actif === 'souhaits' && <Souhaits moi={moi} aujourdhui={toIso(aujourdhui)} />}
        {(actif === 'perso' || actif === 'compta' || actif === 'alertes') && (
          <FournisseurPaie maintenant={aujourdhui}>
            {actif === 'perso' && <MonContrat moi={moi} date={date} />}
            {actif === 'compta' && <Compta aujourdhui={aujourdhui} />}
            {actif === 'alertes' && <ATraiter moi={moi} aujourdhui={toIso(aujourdhui)} onOuvrir={ouvrir} />}
          </FournisseurPaie>
        )}
        {!PORTES.includes(actif) && (
          <section aria-labelledby="titre-a-venir">
            <h2 id="titre-a-venir">{libelle}</h2>
            <p className="note">Cet écran de l’ancienne application sera repris à une prochaine étape.</p>
          </section>
        )}
      </main>
      {telephone && (
        <nav className="barre-basse" aria-label="Navigation principale">
          {principaux.map((o) => (
            <button
              key={o}
              type="button"
              className={o === actif && !menuOuvert ? 'actif' : undefined}
              aria-current={o === actif ? 'page' : undefined}
              onClick={() => ouvrir(o)}
            >
              <Icone nom={o} />
              {LIBELLES_COURTS[o] ?? libelleOnglet(o, moi.mode)}
            </button>
          ))}
          <button
            type="button"
            className={menuOuvert || !principaux.includes(actif) ? 'actif' : undefined}
            aria-expanded={menuOuvert}
            aria-controls="menu-ecrans"
            onClick={() => setMenuOuvert(!menuOuvert)}
          >
            <Icone nom="plus" />
            Plus
          </button>
        </nav>
      )}
    </FournisseurPlanning>
  );
}
