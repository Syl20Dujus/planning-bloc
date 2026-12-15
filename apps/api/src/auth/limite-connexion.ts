/**
 * Limite des tentatives de connexion, en mémoire (une seule instance d'API, ADR 0002) : après 5 échecs pour un
 * identifiant, ou 50 depuis une même adresse (tout le bloc peut sortir
 * par une seule adresse publique), les tentatives sont refusées pendant 15 minutes. Une connexion réussie
 * efface les échecs de l'identifiant. Un redémarrage de l'API remet tout à zéro.
 */
export interface OptionsLimite {
  maxParIdentifiant?: number;
  maxParAdresse?: number;
  dureeMs?: number;
  maintenant?: () => number;
}

export interface LimiteConnexion {
  /** Minutes restantes avant de pouvoir réessayer, ou 0 si la tentative est permise. */
  attente(identifiant: string, adresse: string): number;
  echec(identifiant: string, adresse: string): void;
  succes(identifiant: string): void;
}

export function creerLimiteConnexion(o: OptionsLimite = {}): LimiteConnexion {
  const maxId = o.maxParIdentifiant ?? 5;
  const maxIp = o.maxParAdresse ?? 50;
  const duree = o.dureeMs ?? 15 * 60_000;
  const maintenant = o.maintenant ?? Date.now;
  /** Échecs encore comptés (horodatages), par clé `id:<identifiant>` ou `ip:<adresse>`. */
  const echecs = new Map<string, number[]>();
  const recents = (cle: string) => {
    const t = maintenant();
    const l = (echecs.get(cle) ?? []).filter((x) => t - x < duree);
    if (l.length) echecs.set(cle, l);
    else echecs.delete(cle);
    return l;
  };
  const restant = (cle: string, max: number) => {
    const l = recents(cle);
    return l.length < max ? 0 : Math.ceil((l[l.length - max]! + duree - maintenant()) / 60_000);
  };
  const cleId = (identifiant: string) => `id:${identifiant.trim().toLowerCase()}`;
  return {
    attente: (identifiant, adresse) =>
      Math.max(restant(cleId(identifiant), maxId), restant(`ip:${adresse}`, maxIp)),
    echec(identifiant, adresse) {
      for (const cle of [cleId(identifiant), `ip:${adresse}`])
        echecs.set(cle, [...recents(cle), maintenant()]);
    },
    succes(identifiant) {
      echecs.delete(cleId(identifiant));
    },
  };
}
