import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PROGRESSION_VIDE,
  astuceLue,
  lireProgression,
  visiteTerminee,
  type EtapeVisite,
  type Onglet,
  type ProgressionAide,
  type Visite,
} from '@planning/domain';

/**
 * Aide (js/14) : visites guidées, centre d'aide « ? » et astuces de première ouverture. La progression (visites vues,
 * astuces lues) est gardée sur l'appareil, par compte, comme dans l'ancienne appli.
 */
const cle = (id: number) => `planning-bloc:aide:${id}`;

function lire(id: number): ProgressionAide {
  try {
    return lireProgression(JSON.parse(localStorage.getItem(cle(id)) ?? 'null'));
  } catch {
    return PROGRESSION_VIDE;
  }
}

export function useProgressionAide(id: number) {
  const [p, setP] = useState<ProgressionAide>(() => lire(id));
  const enregistrer = useCallback(
    (suivante: ProgressionAide) => {
      setP(suivante);
      try {
        localStorage.setItem(cle(id), JSON.stringify(suivante));
      } catch {
        // stockage indisponible (navigation privée) : la progression vaut pour la session
      }
    },
    [id],
  );
  return {
    progression: p,
    terminer: (visite: string) => enregistrer(visiteTerminee(p, visite)),
    lireAstuce: (onglet: Onglet) => enregistrer(astuceLue(p, onglet)),
    reinitialiser: () => enregistrer(PROGRESSION_VIDE),
  };
}

/** Fenêtre modale simple : titre, focus à l'ouverture, Échap pour fermer. */
function Modale({
  titre,
  onFermer,
  children,
}: {
  titre: string;
  onFermer: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer();
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [onFermer]);
  return (
    <div className="voile">
      <div ref={ref} className="modale" role="dialog" aria-modal="true" aria-label={titre} tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}

/** Centre d'aide : visite de bienvenue et mini-guides du mode, reprise de la visite. */
export function CentreAide({
  visites,
  progression,
  onLancer,
  onRevoir,
  onFermer,
}: {
  visites: readonly Visite[];
  progression: ProgressionAide;
  onLancer: (id: string) => void;
  onRevoir: () => void;
  onFermer: () => void;
}) {
  return (
    <Modale titre="Aide" onFermer={onFermer}>
      <h2>Aide</h2>
      <p className="note">Des visites courtes, à relancer quand vous voulez.</p>
      <ul className="liste-guides">
        {visites.map((v) => (
          <li key={v.id}>
            <button type="button" className="guide" onClick={() => onLancer(v.id)}>
              <strong>{v.welcomeFor ? '▶ Visite de bienvenue' : v.title}</strong>
              <span className="note">
                {v.steps.length} étapes{progression.done.includes(v.id) ? ' · déjà vu ✓' : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button type="button" className="secondaire" onClick={onRevoir}>
          Revoir les astuces et la visite de bienvenue
        </button>
        <button type="button" onClick={onFermer}>
          Fermer
        </button>
      </div>
    </Modale>
  );
}

/** Étape d'une visite guidée, avec sa progression. */
export function VisiteGuidee({
  etapes,
  index,
  onPrecedent,
  onSuivant,
  onPasser,
}: {
  etapes: readonly EtapeVisite[];
  index: number;
  onPrecedent: () => void;
  onSuivant: () => void;
  onPasser: () => void;
}) {
  const e = etapes[index]!;
  const derniere = index === etapes.length - 1;
  return (
    <Modale titre={e.title} onFermer={onPasser}>
      <p className="note">
        Étape {index + 1} sur {etapes.length}
      </p>
      <div
        className="progression"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={etapes.length}
        aria-valuenow={index + 1}
        aria-label="Progression de la visite"
      >
        <span style={{ width: `${Math.round(((index + 1) / etapes.length) * 100)}%` }} />
      </div>
      <h2>{e.title}</h2>
      <p>{e.text}</p>
      <div className="actions">
        <button type="button" className="secondaire" onClick={onPasser}>
          Passer
        </button>
        {index > 0 && (
          <button type="button" className="secondaire" onClick={onPrecedent}>
            ← Précédent
          </button>
        )}
        <button type="button" onClick={onSuivant}>
          {derniere ? 'Terminer' : 'Suivant →'}
        </button>
      </div>
    </Modale>
  );
}

/** Astuce de première ouverture d'un écran. */
export function Astuce({ texte, onCompris }: { texte: string; onCompris: () => void }) {
  return (
    <div className="astuce" role="note">
      <span aria-hidden="true">💡</span>
      <span>{texte}</span>
      <button type="button" className="petit" onClick={onCompris}>
        Compris
      </button>
    </div>
  );
}
