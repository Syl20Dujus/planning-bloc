---
name: Planning Bloc Opératoire
description: Le planning du bloc, lisible d'un coup d'œil comme le tableau de service de la salle de pause.
colors:
  vert-bloc: '#0b5d53'
  vert-bloc-voile: '#e3f1ee'
  bleu-iade: '#1f4e8c'
  violet-mar: '#5e2f78'
  violet-mar-voile: '#f1e8f7'
  rouge-alerte: '#a3202a'
  rouge-alerte-voile: '#fbe4e4'
  ambre-conge: '#7a4a00'
  ambre-conge-voile: '#fdf0d5'
  encre: '#1c2422'
  encre-attenuee: '#4f5c58'
  fond-salle: '#f5f7f6'
  surface: '#ffffff'
  bordure: '#d3dbd8'
  gris-repos: '#eceeed'
  gris-pied: '#f0f3f2'
  anneau-focus: '#f0a000'
typography:
  titre-appli:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: '1.15rem'
    fontWeight: 800
    lineHeight: 1.4
  titre-carte:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: '1rem'
    fontWeight: 700
    lineHeight: 1.4
  corps:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.4
  libelle:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: '0.9rem'
    fontWeight: 600
    lineHeight: 1.4
  etiquette:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: '0.75rem'
    fontWeight: 800
    lineHeight: 1.4
  chiffre-cle:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: '1.4rem'
    fontWeight: 700
    lineHeight: 1.2
  tableau-dense:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: '0.78rem'
    fontWeight: 400
    lineHeight: 1.4
rounded:
  pastille: '4px'
  puce: '6px'
  controle: '8px'
  bandeau: '10px'
  carte: '12px'
spacing:
  xs: '0.25rem'
  sm: '0.5rem'
  md: '0.75rem'
  lg: '1rem'
  xl: '1.25rem'
components:
  bouton-principal:
    backgroundColor: '{colors.vert-bloc}'
    textColor: '{colors.surface}'
    rounded: '{rounded.controle}'
    padding: '0.4rem 0.8rem'
  bouton-secondaire:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.vert-bloc}'
    rounded: '{rounded.controle}'
    padding: '0.4rem 0.8rem'
  bouton-danger:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.rouge-alerte}'
    rounded: '{rounded.controle}'
    padding: '0.4rem 0.8rem'
  onglet-actif:
    backgroundColor: '{colors.vert-bloc-voile}'
    textColor: '{colors.vert-bloc}'
    rounded: '{rounded.controle}'
    padding: '0.4rem 0.8rem'
  champ:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.encre}'
    rounded: '{rounded.controle}'
    padding: '0.4rem 0.6rem'
  carte:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.encre}'
    rounded: '{rounded.carte}'
    padding: '0.9rem 1rem'
  bandeau-ferie:
    backgroundColor: '{colors.rouge-alerte-voile}'
    textColor: '{colors.rouge-alerte}'
    rounded: '{rounded.bandeau}'
    padding: '0.6rem 0.9rem'
  bandeau-vacances:
    backgroundColor: '{colors.ambre-conge-voile}'
    textColor: '{colors.ambre-conge}'
    rounded: '{rounded.bandeau}'
    padding: '0.6rem 0.9rem'
  badge:
    backgroundColor: '{colors.gris-repos}'
    textColor: '{colors.encre}'
    rounded: '{rounded.puce}'
    padding: '0.15rem 0.5rem'
  puce-horaire:
    backgroundColor: '{colors.vert-bloc-voile}'
    textColor: '{colors.vert-bloc}'
    rounded: '5px'
    padding: '0 0.3rem'
---

# Design System: Planning Bloc Opératoire

## Overview

**Creative North Star: "Le tableau de service"**

L'interface est la version numérique du tableau affiché en salle de pause du bloc : on doit y lire en un coup d'œil où
l'on travaille, avec qui et jusqu'à quelle heure. Chaque case a un sens, et la couleur porte l'information plutôt que
de décorer : vert bloc pour le poste et l'action, bleu pour les IADE, violet pour les MAR, ambre pour congés et
vacances, rouge pour fériés et manques. Ce qui n'est pas une information (repos, week-end, case vide) s'efface en gris.

Le fond gris-vert très clair évoque la salle, les cartes blanches à filet fin sont les cases du tableau. Pas d'ombre,
pas de dégradé, pas d'illustration : la profondeur vient des aplats et des bordures. Les éditeurs y trouvent la
densité d'une grille mensuelle sur PC ; les lecteurs, sur téléphone, une carte par jour qui va à l'essentiel.

**Key Characteristics:**

- La couleur code un rôle ou un état, jamais un ornement.
- Plat : aplats, filets de 1px et liserés latéraux, aucune ombre portée.
- Police système, graisses fortes (700–800) pour les noms, postes et horaires.
- Grilles fluides `auto-fill`, sans point de rupture.
- Contrastes AA vérifiés par axe ; anneau de focus ambre bien visible.

## Colors

Une palette fonctionnelle : un vert bloc dominant, deux couleurs de métier et deux couleurs d'état, chacune doublée
d'un voile clair pour les fonds.

### Primary

- **Vert bloc** (#0b5d53) : boutons principaux, onglet actif, horaire du jour, jour courant dans la grille.
- **Voile vert bloc** (#e3f1ee) : fond de l'onglet actif, des puces horaires, des badges d'échange et du bandeau « ok ».

### Secondary

- **Bleu IADE** (#1f4e8c) : tout ce qui désigne un IADE (menu d'affectation, liseré, manque d'IADE).
- **Violet MAR** (#5e2f78) et son voile (#f1e8f7) : tout ce qui désigne un MAR.

### Tertiary

- **Rouge alerte** (#a3202a) et son voile (#fbe4e4) : jours fériés, salle à pourvoir, conflits, erreurs.
- **Ambre congé** (#7a4a00) et son voile (#fdf0d5) : vacances scolaires, absences, souhaits, repères d'avertissement.

### Neutral

- **Encre** (#1c2422) : texte courant. **Encre atténuée** (#4f5c58) : notes, libellés de groupe, cases vides.
- **Fond salle** (#f5f7f6) : arrière-plan de page. **Surface** (#ffffff) : cartes, champs, en-tête.
- **Bordure** (#d3dbd8) : filets de cartes, champs et tableaux.
- **Gris repos** (#eceeed) : week-ends, repos, badges neutres. **Gris pied** (#f0f3f2) : totaux et affectations.

### Named Rules

**The One Role, One Color Rule.** Bleu = IADE, violet = MAR, partout : un nouvel écran n'emploie jamais ces deux
couleurs pour autre chose.

**The Voile Rule.** Un état coloré s'affiche en texte foncé sur son propre voile clair (rouge sur voile rouge, ambre
sur voile ambre), jamais en texte blanc sur aplat saturé, sauf pour le bouton principal.

## Typography

**Police :** pile système (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`), sans police web : rapide sur
les postes de l'hôpital et familière sur téléphone. Le caractère vient des graisses, pas de la fonte.

### Hierarchy

- **Titre appli** (800, 1.15rem) : nom de l'application dans l'en-tête.
- **Titre de carte** (700, 1rem, capitalisé pour les jours) : jour ou salle en tête de carte.
- **Chiffre clé** (700, 1.4rem ; 1.5rem pour les compteurs) : horaire du jour, compteurs de conformité.
- **Corps** (400, 1rem, interligne 1.4) : texte courant.
- **Libellé** (600, 0.9rem) : étiquettes de champs, notes (en encre atténuée).
- **Étiquette** (800, 0.75rem, capitales pour les groupes d'onglets) : spécialités, en-têtes d'affectation.
- **Tableau dense** (400, 0.78rem) : grille du planning du mois, cellules centrées sans retour à la ligne.

## Layout

- En-tête et barre d'onglets pleine largeur (padding 0.75rem 1.25rem), contenu en padding 1rem 1.25rem 2rem.
- Cartes en grille `repeat(auto-fill, minmax(15rem, 1fr))` (salles), 13rem (jours de « Mon planning »), 14rem
  (formulaires) ; écarts de 0.75rem.
- Barres d'outils en flex qui passent à la ligne (`flex-wrap`), alignées en bas pour les sélecteurs.
- Tableaux larges dans un conteneur à défilement horizontal (`.defilement`), largeur minimale 40rem.
- Aucune media query : la mise en page s'adapte uniquement par grilles fluides et retours à la ligne.
- Rythme d'espacement en rem : 0.25, 0.5, 0.75, 1, 1.25.

## Elevation & Depth

Interface plate. Aucune ombre portée : les plans se distinguent par la couleur de fond (fond salle → surface blanche)
et par des filets de 1px. La seule ombre est fonctionnelle : un liseré intérieur de 2px vert bloc
(`box-shadow: inset 0 0 0 2px`) qui marque aujourd'hui dans la grille du mois.

**The Flat Board Rule.** Pas de `box-shadow` décoratif ni de dégradé : si un élément doit ressortir, il change de
fond, de bordure ou de liseré.

## Shapes

Coins doucement arrondis, plus grands à mesure que l'objet grandit : pastilles de légende 4px, puces et badges 6px,
contrôles et champs 8px, bandeaux 10px, cartes 12px. Les pastilles de personne sont des cercles. Les liserés latéraux
(4–5px) identifient un secteur, un métier ou une affectation. Le tireté signale un manque : contour rouge tireté pour
une salle à pourvoir, bordure tiretée pour un jour atténué, tireté couleur métier pour un IADE ou MAR manquant.

## Components

### Buttons

Francs et compacts. Principal : aplat vert bloc, texte blanc, 600, coins 8px, padding 0.4rem 0.8rem. Secondaire :
fond blanc, texte et bordure vert bloc. Danger : fond blanc, texte et bordure rouge alerte. Petit (`.petit`,
suggestions) : padding 0.2rem 0.5rem, 0.85rem. Désactivé : opacité 0.6, curseur d'attente. Focus : anneau ambre de 3px
décalé de 2px.

### Navigation (onglets)

Onglets regroupés sous des libellés de groupe en capitales atténuées. Onglet au repos : transparent, encre. Actif :
voile vert bloc, texte et bordure vert bloc.

### Inputs

Champ et liste déroulante : fond blanc, filet bordure, coins 8px, padding 0.4rem 0.6rem. Libellé au-dessus, en
colonne, 600 / 0.9rem. Menus d'affectation : pleine largeur, bordure et texte à la couleur du métier (bleu IADE,
violet MAR).

### Cards

Carte : surface blanche, filet bordure, coins 12px, padding 0.9rem 1rem. Variantes : salle (liseré gauche 5px couleur
du secteur), à pourvoir (contour rouge tireté), alerte (bordure rouge), jour atténué (bordure tiretée).

### Chips, badges et bandeaux

Badge : gris repos, 600 / 0.85rem, coins 6px, décliné en férié (rouge), absence et souhait (ambre), échange (vert),
MAR (violet). Spécialité : étiquette 800 / 0.75rem à liseré gauche 4px coloré par spécialité (couleurs du domaine).
Puce horaire : voile vert, texte vert, 700 / 0.75rem. Bandeau : pleine largeur, coins 10px, 600, en férié, vacances
ou ok.

### Signature : l'affectation du jour

Dans « Mon planning », chaque carte jour montre l'horaire en chiffre clé vert bloc, puis un bloc d'affectation sur
gris pied, liseré gauche 4px, avec en-tête en étiquette atténuée (salle, secteur) et les coéquipiers avec leur
pastille de couleur personnelle.

### Tableaux

Filets bordure de 1px sur toutes les cellules, padding 0.35rem 0.5rem, alignement à gauche. Grille du mois : 0.78rem,
centrée, sans retour à la ligne, lundis marqués d'un filet gauche de 2px, week-ends en gris repos, fériés en voile
rouge, ligne de totaux sur gris pied en gras.

## Do's and Don'ts

### Do:

- **Do** réserver le bleu IADE (#1f4e8c) aux IADE et le violet MAR (#5e2f78) aux MAR, sur tous les écrans.
- **Do** afficher un état en texte foncé sur son voile (#a3202a sur #fbe4e4, #7a4a00 sur #fdf0d5).
- **Do** mettre en avant le poste et l'horaire (700, 1.4rem, vert bloc) : c'est ce qu'on cherche sur le tableau.
- **Do** signaler un manque par un tireté plutôt qu'une icône.
- **Do** garder l'anneau de focus ambre de 3px (#f0a000) sur tout élément interactif.
- **Do** vérifier les contrastes AA avec axe pour toute nouvelle couleur.

### Don't:

- **Don't** ajouter d'ombre portée, de dégradé ou d'illustration décorative.
- **Don't** introduire une police web ou une deuxième famille de caractères.
- **Don't** employer une couleur sans signification métier ou d'état.
- **Don't** colorer les repos, week-ends ou cases vides autrement qu'en gris repos (#eceeed) et encre atténuée.
- **Don't** afficher de coordonnées personnelles dans les maquettes ou exemples.
