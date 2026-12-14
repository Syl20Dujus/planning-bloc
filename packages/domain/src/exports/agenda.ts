/**
 * Export du planning personnel vers l'agenda du téléphone (js/11-exports.js, `buildExportEvents`, `buildIcs`,
 * `buildCsv`) : évènements sur plusieurs semaines, fichier iCalendar (.ics) ou CSV au format Google / Outlook.
 */
import { parseIsoDate, toIso, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { ferieStatusIade, mpAssignments } from '../ecrans/mon-planning.js';
import { codeTimes } from '../planning/algorithmes.js';
import type { Planning } from '../planning/moteur.js';
import { IADE_TEAM, MAR_TEAM, type Iade } from '../referentiels/equipes.js';
import { JOURS, JOURS_7, type Jour } from '../referentiels/gabarit.js';
import { MAR_VACATIONS } from '../referentiels/mar.js';

export interface EvenementAgenda {
  readonly iso: IsoDate;
  readonly allDay: boolean;
  /** Heures décimales (7.75 = 7 h 45), évènements à horaire seulement. */
  readonly start?: number;
  readonly end?: number;
  readonly title: string;
  readonly desc: string;
}

export interface PersonneAgenda {
  readonly name: string;
  readonly roleType: 'iade' | 'mar';
}

const creneau = (demis: readonly string[]) =>
  demis.length === 2 ? 'journée' : demis[0] === 'matin' ? 'matin' : 'après-midi';

/** Évènements de `semaines` semaines à partir du lundi `lundi`. Personne inconnue de l'équipe : aucun évènement. */
export function evenementsAgenda(
  P: Planning,
  user: PersonneAgenda,
  lundi: IsoDate,
  semaines: number,
): EvenementAgenda[] {
  const ev: EvenementAgenda[] = [];
  const iades: readonly Iade[] = P.etat.iadeTeam ?? IADE_TEAM;
  const mars = P.etat.marTeam ?? MAR_TEAM;
  const start = parseIsoDate(lundi);
  for (let i = 0; i < semaines * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const iso = toIso(d);
    const key = JOURS_7[(d.getDay() + 6) % 7]!;
    const w = { key, iso };
    const fN = ferieName(iso);
    if (user.roleType === 'iade') {
      const person = iades.find((p) => p.name === user.name);
      if (!person) continue;
      const leave = P.getOnLeaveAtDate(person.name, iso);
      if (fN) {
        const st = ferieStatusIade(person, iso);
        ev.push({
          iso,
          allDay: true,
          title: `Férié — ${fN}`,
          desc:
            st.type === 'recup' ? '+1 récupération de jour férié (jour de repos habituel)' : 'Repos férié',
        });
      } else if (leave) ev.push({ iso, allDay: true, title: leave, desc: '' });
      else if ((JOURS as readonly Jour[]).includes(key) && !person.repos.includes(key) && !person.flexRepos) {
        const code = P.iadeCode(person.name, iso, key);
        const t = codeTimes(code);
        if (t) {
          const lines = mpAssignments(P, person.name, w).map(
            (a) =>
              `${a.specialite ? a.specialite.label + ' — ' : ''}${a.room.label} (${creneau(a.demis)}) — ${a.chirTxt}`,
          );
          ev.push({
            iso,
            allDay: false,
            start: t.start!,
            end: t.end!,
            title: `Bloc — ${code}`,
            desc: lines.join('\n') || 'Salle non encore attribuée',
          });
        }
      }
    } else {
      const person = mars.find((p) => p.name === user.name);
      if (!person) continue;
      const leave = P.getOnLeaveAtDate(person.name, iso);
      if (fN)
        ev.push({
          iso,
          allDay: true,
          title: `Férié — ${fN}`,
          desc: 'Bloc fermé : médecins de garde uniquement',
        });
      if (leave) ev.push({ iso, allDay: true, title: leave, desc: '' });
      const ex = P.etat.marExtra[iso];
      if (ex)
        MAR_VACATIONS.forEach((v) => {
          if (ex[v.key] === person.name) ev.push({ iso, allDay: true, title: v.label, desc: v.detail });
        });
      mpAssignments(P, person.name, w).forEach((a) =>
        ev.push({
          iso,
          allDay: true,
          title: `${a.room.label} — ${a.specialite ? a.specialite.label : ''}`,
          desc: `${a.chirTxt} (${creneau(a.demis)})`,
        }),
      );
    }
  }
  return ev;
}

export function icsEsc(t: unknown): string {
  return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Lignes de 73 caractères au plus, la suite commençant par une espace. */
export function icsFold(line: string): string {
  const out: string[] = [];
  let s = line;
  while (s.length > 73) {
    out.push(s.slice(0, 73));
    s = ' ' + s.slice(73);
  }
  out.push(s);
  return out.join('\r\n');
}

function hhmmIcs(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return String(hh).padStart(2, '0') + String(mm).padStart(2, '0') + '00';
}

/** Fichier iCalendar ; `maintenant` donne l'horodatage DTSTAMP des évènements. */
export function construireIcs(nom: string, events: readonly EvenementAgenda[], maintenant: Date): string {
  const stamp = maintenant.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Planning Bloc Operatoire//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEsc('Planning bloc — ' + nom),
  ];
  events.forEach((e, i) => {
    const d = e.iso.replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:${nom.replace(/\s+/g, '')}-${d}-${i}@planning-bloc`, 'DTSTAMP:' + stamp);
    if (e.allDay) {
      const nx = parseIsoDate(e.iso);
      nx.setDate(nx.getDate() + 1);
      L.push('DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + toIso(nx).replace(/-/g, ''));
    } else L.push(`DTSTART:${d}T${hhmmIcs(e.start!)}`, `DTEND:${d}T${hhmmIcs(e.end!)}`);
    L.push('SUMMARY:' + icsEsc(e.title));
    if (e.desc) L.push('DESCRIPTION:' + icsEsc(e.desc));
    L.push('END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

const csvEsc = (t: unknown) => '"' + String(t).replace(/"/g, '""') + '"';

function timeCsv(h: number): string {
  let hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const ap = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return `${hh}:${String(mm).padStart(2, '0')} ${ap}`;
}

/** CSV d'import Google Agenda / Outlook (dates américaines, BOM UTF-8). */
export function construireCsv(events: readonly EvenementAgenda[]): string {
  const us = (iso: IsoDate) => {
    const [y, m, d] = iso.split('-');
    return `${m}/${d}/${y}`;
  };
  const rows = ['Subject,Start Date,Start Time,End Date,End Time,All Day Event,Description'];
  events.forEach((e) =>
    rows.push(
      [
        csvEsc(e.title),
        us(e.iso),
        e.allDay ? '' : timeCsv(e.start!),
        us(e.iso),
        e.allDay ? '' : timeCsv(e.end!),
        e.allDay ? 'True' : 'False',
        csvEsc(e.desc || ''),
      ].join(','),
    ),
  );
  return '﻿' + rows.join('\r\n');
}

/** « Jean Yves » → « jean-yves » (nom des fichiers exportés). */
export function slugNom(nom: string): string {
  return nom.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}
