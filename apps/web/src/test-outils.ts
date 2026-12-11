import { vi } from 'vitest';
import type { Moi } from './api';

type Reponse = { statut: number; corps?: unknown };
type Route = (corps: unknown) => Reponse;

/** Remplace `fetch` par un faux serveur : clé « METHODE /chemin ». Renvoie la liste des appels reçus. */
export function simulerApi(routes: Record<string, Route | Reponse>) {
  const appels: { cle: string; corps: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (chemin: string, init: RequestInit = {}) => {
      const cle = `${init.method ?? 'GET'} ${chemin}`;
      const corps = init.body ? JSON.parse(String(init.body)) : undefined;
      appels.push({ cle, corps });
      const r = routes[cle];
      const rep =
        typeof r === 'function' ? r(corps) : (r ?? { statut: 404, corps: { erreur: 'Introuvable' } });
      return new Response(rep.statut === 204 ? null : JSON.stringify(rep.corps ?? {}), {
        status: rep.statut,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  return appels;
}

export const moiFictif = (champs: Partial<Moi> = {}): Moi => ({
  id: 1,
  nom: 'Sylvain',
  categorie: 'iade',
  mode: 'lecteur_iade',
  modeLibelle: 'Lecteur IADE',
  identifiant: 'sylvain',
  doitChangerMotDePasse: false,
  ...champs,
});
