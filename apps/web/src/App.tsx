import { ferieName, formatDateFr, parityFromDate, toIso } from '@planning/domain';

/** Écran d'accueil provisoire (étape 1) : prouve que le front utilise le paquet métier. */
export function App({ today = new Date() }: { today?: Date }) {
  const iso = toIso(today);
  const ferie = ferieName(iso);
  return (
    <main>
      <h1>Planning Bloc Opératoire</h1>
      <p>
        Aujourd’hui : <strong>{formatDateFr(iso)}</strong> — semaine {parityFromDate(today)}
      </p>
      {ferie && <p role="status">Jour férié : {ferie}</p>}
    </main>
  );
}
