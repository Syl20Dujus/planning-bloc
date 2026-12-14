import { useState } from 'react';
import {
  CHIRURGIENS,
  JOURS,
  JOUR_LABELS_FULL,
  ROOMS,
  caseGabarit,
  estPosteIade,
  gabaritEffectif,
  isClosedLabel,
  menuChirurgien,
  menuPersonnelGabarit,
  specialtyById,
  specialtyOfCell,
  type ActionGabarit,
  type Demi,
  type JourOuvre,
  type Parite,
  type PositionGabarit,
  type Secteur,
} from '@planning/domain';
import { modifierGabarit } from '../api';
import { Choix, EtiquetteSpecialite } from '../composants/communs';
import { ErreurEdition, MenuDeroulant } from '../composants/edition';
import { useEdition, usePlanning } from '../planning';

/** Planning types (éditeurs) : gabarit des semaines paires et impaires utilisé par tous les plannings. */
export function PlanningTypes() {
  const P = usePlanning();
  const { donnees, executer, pret, envoi } = useEdition();
  const [parity, setParity] = useState<Parite>('impaire');
  const [day, setDay] = useState<JourOuvre>('lundi');
  const [demi, setDemi] = useState<Demi>('matin');
  const [secteur, setSecteur] = useState<Secteur>('bloc');
  const gabarit = gabaritEffectif(donnees.casesGabarit);
  const chirurgiens = P.etat.chirurgiens ?? CHIRURGIENS;
  const envoyer = (p: PositionGabarit, action: ActionGabarit) =>
    void executer(() => modifierGabarit(p, action));

  return (
    <section aria-labelledby="titre-planning-types">
      <h2 id="titre-planning-types">Planning types</h2>
      <p className="note">
        Ceci modifie directement le gabarit type (semaines paires/impaires) utilisé par tous les plannings —
        les numéros IADE/MAR par défaut, les noms des chirurgiens par défaut.
      </p>
      <div className="barre">
        <Choix
          libelle="Semaine"
          valeur={parity}
          options={[
            ['impaire', 'Semaine impaire'],
            ['paire', 'Semaine paire'],
          ]}
          onChange={setParity}
        />
        <Choix
          libelle="Jour"
          valeur={day}
          options={JOURS.map((j) => [j, JOUR_LABELS_FULL[j]] as const)}
          onChange={setDay}
        />
        <Choix
          libelle="Demi-journée"
          valeur={demi}
          options={[
            ['matin', 'Matin'],
            ['apresmidi', 'Après-midi'],
          ]}
          onChange={setDemi}
        />
        <Choix
          libelle="Secteur"
          valeur={secteur}
          options={[
            ['bloc', 'Bloc général'],
            ['crori', 'Coro'],
            ['endo', 'Endoscopie'],
          ]}
          onChange={setSecteur}
        />
      </div>
      <ErreurEdition />
      <ul className="cartes">
        {ROOMS.filter((r) => r.sector === secteur).map((r) => {
          const pos: PositionGabarit = { parity, day, demi, roomId: r.id };
          const cell = caseGabarit(gabarit, pos);
          const isIade = estPosteIade(cell);
          const specId =
            secteur === 'bloc' && cell.chir ? specialtyOfCell(r.id, cell.chir, chirurgiens) : null;
          const spec = specId ? specialtyById(specId) : undefined;
          return (
            <li key={r.id} className="carte salle" style={spec ? { borderLeftColor: spec.color } : undefined}>
              <h3>{r.label}</h3>
              <MenuDeroulant
                libelle={`Chirurgien — ${r.label}`}
                menu={menuChirurgien(cell.chir || '', true, chirurgiens)}
                onChange={(v) => envoyer(pos, { type: 'chir', valeur: v })}
                className="menu-affectation chirurgien"
              />
              {spec && <EtiquetteSpecialite spec={spec} />}
              <MenuDeroulant
                libelle={`${isIade ? 'IADE' : 'MAR'} — ${r.label}`}
                menu={menuPersonnelGabarit(cell.staff || '', isIade, isClosedLabel(cell.chir))}
                onChange={(v) => envoyer(pos, { type: 'personnel', valeur: v })}
                className={`menu-affectation ${isIade ? 'iade' : 'mar'}`}
              />
              <button
                type="button"
                className="secondaire petit"
                disabled={!pret || envoi}
                onClick={() => envoyer(pos, { type: 'basculer' })}
              >
                {isIade ? 'Basculer en MAR' : 'Basculer en IADE'}
                <span className="visuellement-cache"> — {r.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
