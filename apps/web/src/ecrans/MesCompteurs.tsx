import { compteursPersonnels, fmtHours, formatDateFr } from '@planning/domain';
import type { Moi } from '../api';
import { usePaie } from '../paie';
import { usePlanning } from '../planning';

const nombre = (v: number) => String(v).replace('.', ',');

function Tuile({
  libelle,
  valeur,
  unite,
  detail,
}: {
  libelle: string;
  valeur: string;
  unite: string;
  detail: string;
}) {
  return (
    <div className="compteur">
      <span className="note">{libelle}</span>
      <strong>
        {valeur} {unite && <span className="unite">{unite}</span>}
      </strong>
      {detail && <span className="note">{detail}</span>}
    </div>
  );
}

/**
 * Bandeau « Mes compteurs » en tête de « Mon planning » (IADE) : ce qui reste à prendre aujourd'hui. Le détail
 * (écritures, majorations, ancienneté) reste dans « Mon contrat ».
 */
export function MesCompteurs({ moi, onDetail }: { moi: Moi; onDetail: () => void }) {
  const P = usePlanning();
  const { equipe, options, calc, pret, erreur } = usePaie();
  const personne = equipe.find((p) => p.name === moi.nom);
  if (!personne) return null;
  if (erreur) return <p className="note">Compteurs indisponibles pour le moment.</p>;
  // pas de chiffres provisoires : les heures dépendent des écritures chargées avec la paie
  if (!pret) return null;
  const c = compteursPersonnels(P, calc, personne, options.maintenant);
  const cp = c.conges.precedente;
  const ct = c.heures.contingent;
  const feriesDetail = [
    c.feries.report ? `dont ${nombre(c.feries.report)} reporté(s) de ${c.feries.anneeReport}` : '',
    c.feries.aVenir ? `${c.feries.aVenir} à venir cette année` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <section className="carte mes-compteurs" aria-labelledby="titre-mes-compteurs">
      <h3 id="titre-mes-compteurs">Mes compteurs</h3>
      <div className="compteurs">
        <Tuile
          libelle={`Congés à prendre avant le ${formatDateFr(cp.limite)}`}
          valeur={nombre(cp.reste)}
          unite="j ouvrés"
          detail={[
            cp.enAttente ? `${nombre(cp.enAttente)} j en attente` : '',
            `${nombre(c.conges.enCours.acquisition.acquis)} j en cours d’acquisition`,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <Tuile
          libelle={c.heures.tempsPartiel ? 'Heures complémentaires à récupérer' : 'Heures sup. à récupérer'}
          valeur={fmtHours(c.heures.aRecuperer)}
          unite=""
          detail={
            `${fmtHours(c.heures.reelles)} réelles, avant majoration` +
            (ct ? ` · contingent ${ct.annee} : ${fmtHours(ct.faites)} sur ${fmtHours(ct.contingent)}` : '')
          }
        />
        <Tuile
          libelle="Jours fériés à récupérer"
          valeur={nombre(c.feries.solde)}
          unite="j"
          detail={feriesDetail}
        />
      </div>
      <button type="button" className="secondaire petit" onClick={onDetail}>
        Détail dans Mon contrat
      </button>
    </section>
  );
}
