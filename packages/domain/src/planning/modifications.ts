/**
 * Modifications de cases par les éditeurs. Porté de upsertOverride (js/03) et setIadeOnce (js/04).
 * Au lieu de modifier OVERRIDES et d'écrire dans le journal, ces fonctions renvoient la nouvelle liste
 * de modifications et les lignes du journal à enregistrer.
 */
import { formatDateFr, type IsoDate, type Parite } from '../calendrier/dates.js';
import { IADE_TEAM } from '../referentiels/equipes.js';
import { JOUR_LABELS_FULL, type Demi, type Jour } from '../referentiels/gabarit.js';
import { ROOMS } from '../referentiels/salles.js';
import { AUTO_IADE_START } from './algorithmes.js';
import { isIadeGeneric, staffTypeOfCell } from './cellules.js';
import { DEMIS, SECTEURS, creerPlanning } from './moteur.js';
import type { Cellule, EtatPlanning, Modification } from './types.js';

export interface LigneJournal {
  /** iade, mar ou chir. */
  readonly cat: string;
  readonly text: string;
}

export interface ResultatModification {
  readonly overrides: Modification[];
  readonly journal: LigneJournal[];
}

export type NouvelId = () => number | string;

const libelleSalle = (roomId: string) => ROOMS.find((r) => r.id === roomId)?.label ?? roomId;

/**
 * Correction manuelle d'un IADE pour un jour précis ; toutes les salles du même poste automatique suivent.
 * `newStaff` vide ou égal au personnel d'origine : la correction est retirée.
 */
export function setIadeOnce(
  etat: EtatPlanning,
  c: {
    iso: IsoDate;
    weekday: Jour;
    parity: Parite;
    roomId: string;
    demi: Demi;
    seed: Cellule;
    newStaff: string | null | undefined;
  },
  nextId: NouvelId,
): ResultatModification {
  const { iso, weekday, parity, roomId, demi, seed, newStaff } = c;
  const targets: { roomId: string; demi: Demi; cell: Cellule }[] = [{ roomId, demi, cell: seed }];
  if (seed.auto || seed.once) {
    const planning = creerPlanning(etat);
    const who = (x: Cellule) => x.exchangedFrom || x.staff;
    SECTEURS.forEach((sec) =>
      DEMIS.forEach((dm) => {
        const data = planning.getRoomDataForDate(iso, weekday, dm, sec);
        Object.keys(data).forEach((rid) => {
          const x = data[rid];
          if (!x || (rid === roomId && dm === demi)) return;
          const same = seed.auto
            ? x.auto && x.autoLabel === seed.autoLabel && (!seed.autoShare || dm === demi)
            : x.once && !x.auto && who(x) === who(seed) && x.baseStaff === seed.baseStaff;
          if (same) targets.push({ roomId: rid, demi: dm, cell: x });
        });
      }),
    );
  }
  let overrides = etat.overrides.slice();
  targets.forEach((t) => {
    const under = t.cell.baseStaff !== undefined ? t.cell.baseStaff : t.cell.staff;
    overrides = overrides.filter(
      (o) => !(o.once && o.roomId === t.roomId && o.demi === t.demi && o.effectiveFrom === iso),
    );
    if (newStaff && newStaff !== under)
      overrides.push({
        id: nextId(),
        once: true,
        manual: true,
        sector: null,
        roomId: t.roomId,
        weekday,
        demi: t.demi,
        parity,
        effectiveFrom: iso,
        chir: t.cell.chir || '',
        staff: newStaff,
        staffType: 'iade',
      });
  });
  const old = seed.staff && seed.staff !== '—' ? seed.staff : 'non attribué';
  const text = `${libelleSalle(roomId)} · ${JOUR_LABELS_FULL[weekday]} ${formatDateFr(iso)} uniquement${
    targets.length > 1 ? ' (poste de la journée)' : ''
  } — IADE : ${old} → ${isIadeGeneric(newStaff) ? 'répartition automatique' : newStaff}`;
  return { overrides, journal: [{ cat: 'iade', text }] };
}

/**
 * Crée ou met à jour une modification récurrente : elle s'applique chaque semaine de même parité, sur le jour,
 * le créneau et la salle choisis, à partir de la date d'édition. Un IADE modifié à partir du début de la
 * répartition automatique ne vaut que pour ce jour (voir `setIadeOnce`).
 */
export function upsertOverride(
  etat: EtatPlanning,
  c: {
    roomId: string;
    weekday: Jour;
    demi: Demi;
    parity: Parite;
    effectiveFrom: IsoDate;
    seed: Cellule;
    patch: { chir?: string; staff?: string };
  },
  nextId: NouvelId,
): ResultatModification {
  const { roomId, weekday, demi, parity, effectiveFrom, seed, patch } = c;
  const iadeTeam = etat.iadeTeam ?? IADE_TEAM;
  if (
    patch.staff !== undefined &&
    effectiveFrom >= AUTO_IADE_START &&
    staffTypeOfCell(seed, iadeTeam) === 'iade'
  )
    return setIadeOnce(
      etat,
      { iso: effectiveFrom, weekday, parity, roomId, demi, seed, newStaff: patch.staff },
      nextId,
    );
  const overrides = etat.overrides.slice();
  let i = overrides.findIndex(
    (o) =>
      !o.once &&
      o.roomId === roomId &&
      o.weekday === weekday &&
      o.demi === demi &&
      o.parity === parity &&
      o.effectiveFrom === effectiveFrom,
  );
  if (i < 0) {
    overrides.push({
      id: nextId(),
      sector: null,
      roomId,
      weekday,
      demi,
      parity,
      effectiveFrom,
      chir: seed.chir || '',
      staff: (seed.baseStaff !== undefined ? seed.baseStaff : seed.staff) || '—',
      staffType: staffTypeOfCell(seed, iadeTeam),
    });
    i = overrides.length - 1;
  }
  const before = overrides[i]!;
  const existing: Modification = { ...before, ...patch, manual: true };
  overrides[i] = existing;
  const journal: LigneJournal[] = [];
  const where = `${libelleSalle(roomId)} · ${JOUR_LABELS_FULL[weekday]} ${demi === 'matin' ? 'matin' : 'après-midi'} (sem. ${parity}, dès le ${formatDateFr(effectiveFrom)})`;
  const nom = (s: string) => (s && s !== '—' ? s : 'non attribué');
  if (patch.staff !== undefined && before.staff !== existing.staff) {
    const t =
      staffTypeOfCell(
        {
          staff: existing.staff && existing.staff !== '—' ? existing.staff : before.staff,
          staffType: existing.staffType,
        },
        iadeTeam,
      ) || 'iade';
    journal.push({
      cat: t,
      text: `${where} — ${t === 'mar' ? 'MAR' : 'IADE'} : ${nom(before.staff)} → ${nom(existing.staff)}`,
    });
  }
  if (patch.chir !== undefined && before.chir !== existing.chir)
    journal.push({
      cat: 'chir',
      text: `${where} — chirurgien : ${before.chir || 'non attribué'} → ${existing.chir || 'non attribué'}`,
    });
  return { overrides, journal };
}
