import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { EDITEUR, LECTEUR } from './comptes';

/** Aucun problème d'accessibilité détecté par axe (WCAG 2.1 A et AA) sur la page courante. */
async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function connecter(page: Page, identifiant: string, motDePasse: string) {
  await page.goto('/');
  await page.getByLabel('Identifiant').fill(identifiant);
  await page.getByLabel('Mot de passe').fill(motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

test.describe.configure({ mode: 'serial' });

/** Visites de bienvenue déjà vues (sauf dans le parcours qui les teste) : elles s'ouvrent sinon à chaque connexion. */
const AIDE_VUE = JSON.stringify({
  done: [
    'welcome_lecteur_iade',
    'welcome_lecteur_mar',
    'welcome_editeur_iade',
    'welcome_editeur_mar',
    'welcome_editeur_bloc',
  ],
  tips: [],
});
test.beforeEach(async ({ page }, info) => {
  if (info.title.includes('visite de bienvenue')) return;
  await page.addInitScript((v) => {
    for (let id = 1; id <= 100; id++) localStorage.setItem('planning-bloc:aide:' + id, v);
  }, AIDE_VUE);
});

test('éditeur : mot de passe temporaire, onglets d’édition, écrans de planning', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Planning Bloc Opératoire' })).toBeVisible();
  await accessible(page);

  await connecter(page, EDITEUR.identifiant, 'pas-le-bon');
  await expect(page.getByRole('alert')).toHaveText('Identifiant ou mot de passe incorrect');

  await page.getByLabel('Mot de passe').fill(EDITEUR.temporaire);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('heading', { name: 'Nouveau mot de passe' })).toBeVisible();
  await accessible(page);
  await page.getByLabel('Mot de passe temporaire').fill(EDITEUR.temporaire);
  await page.getByRole('textbox', { name: 'Nouveau mot de passe', exact: true }).fill(EDITEUR.nouveau);
  await page.getByLabel('Confirmation du nouveau mot de passe').fill(EDITEUR.nouveau);
  await page.getByRole('button', { name: 'Enregistrer' }).click();

  const nav = page.getByRole('navigation', { name: 'Écrans' });
  await expect(nav).toBeVisible();
  await expect(page.getByText('Sylvain · Éditeur Cadre IADE 1')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Programme opératoire' })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Comptes et droits' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bloc général', exact: true })).toBeVisible();
  await accessible(page);

  await nav.getByRole('button', { name: 'Planning global' }).click();
  await page.getByRole('button', { name: 'Semaine', exact: true }).click();
  await expect(page.getByRole('table', { name: /Créneaux du matin/ })).toBeVisible();
  await expect(page.getByRole('table', { name: /Vacations MAR/ })).toBeVisible();
  await accessible(page);

  await nav.getByRole('button', { name: 'Planning du mois' }).click();
  // La répartition automatique (et sa ligne d'alerte) commence le 4 janvier 2027.
  if (new Date() < new Date(2027, 0, 1)) await page.getByRole('button', { name: /Mois suivant/ }).click();
  await expect(page.getByRole('rowheader', { name: 'Postes sans IADE' })).toBeVisible();
  await accessible(page);

  await nav.getByRole('button', { name: 'Mon planning' }).click();
  await expect(page.getByRole('heading', { name: 'Ma semaine' })).toBeVisible();
  await accessible(page);

  // La session survit au rechargement (cookie httpOnly), puis la déconnexion la ferme.
  await page.reload();
  await expect(nav).toBeVisible();
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();

  // Le nouveau mot de passe est désormais le seul valable.
  await connecter(page, EDITEUR.identifiant, EDITEUR.nouveau);
  await expect(nav).toBeVisible();
});

test('éditeur : modification d’une case enregistrée par l’API, programmation, gabarit, suivi', async ({
  page,
}) => {
  await connecter(page, EDITEUR.identifiant, EDITEUR.nouveau);
  const nav = page.getByRole('navigation', { name: 'Écrans' });
  const lundi = '2026-12-07';
  const chirSalle1 = page.getByRole('combobox', { name: 'Chirurgien — Salle 1', exact: true });

  await page.getByLabel('Date', { exact: true }).fill(lundi);
  await expect(chirSalle1).toBeEnabled();
  await chirSalle1.selectOption('Bassil');
  await expect(chirSalle1).toHaveValue('Bassil');
  await accessible(page);

  // Enregistré côté serveur : la modification survit au rechargement.
  await page.reload();
  await page.getByLabel('Date', { exact: true }).fill(lundi);
  await expect(chirSalle1).toHaveValue('Bassil');

  await nav.getByRole('button', { name: 'Programme opératoire' }).click();
  await expect(page.getByRole('heading', { name: /^Salle 1 · Lundi matin$/ })).toBeVisible();
  await accessible(page);
  await page.getByRole('button', { name: 'Supprimer cette modification' }).click();
  await expect(page.getByText('Aucune modification active pour le moment.')).toBeVisible();

  await nav.getByRole('button', { name: 'Roulements' }).click();
  await expect(page.getByRole('combobox', { name: 'Chirurgien — Salle 1', exact: true })).toHaveValue(
    'Tourné',
  );
  await accessible(page);

  for (const [onglet, titre] of [
    ['Conformité', /^Conformité — /],
    ['Tableau de bord', 'Tableau de bord'],
    ['Équipe IADE', 'Équipe IADE'],
    ['Compétences IADE', 'Compétences IADE'],
    ['Compétences MAR', 'Compétences MAR'],
    ['Mon contrat', 'Mon contrat'],
    ['Paie du mois', 'Paie du mois'],
    // la pastille ajoute « (N en attente) » au nom du bouton
    [/^À traiter/, 'À traiter'],
    ['Équipe MAR', 'Équipe MAR'],
  ] as const) {
    await nav.getByRole('button', { name: onglet, exact: true }).click();
    await expect(page.getByRole('heading', { name: titre, level: 2 })).toBeVisible();
    await accessible(page);
  }

  // Conformité : bilan de l'année et besoin de volant, calculés à la demande.
  await nav.getByRole('button', { name: 'Conformité', exact: true }).click();
  await page.getByRole('button', { name: /^Calculer le bilan \d{4} et le besoin de volant$/ }).click();
  await expect(page.getByRole('table', { name: /^Bilan \d{4}$/ })).toBeVisible();
  await accessible(page);

  // Historique : la modification et sa suppression sont journalisées par le serveur.
  await nav.getByRole('button', { name: 'Journal des modifications', exact: true }).click();
  await expect(page.getByText(/Salle 1 .* chirurgien : .* → Bassil/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Télécharger une sauvegarde (.json)' })).toBeVisible();
  await accessible(page);

  // Comptes et droits : les trois équipes, fiche d'une personne.
  await nav.getByRole('button', { name: 'Comptes et droits', exact: true }).click();
  await expect(page.getByRole('table', { name: /^Équipe IADE \(\d+\)$/ })).toBeVisible();
  await page
    .getByRole('button', { name: /^Fiche de / })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Enregistrer la fiche' })).toBeVisible();
  await accessible(page);
  // Réalisé : tableur 2026 en lecture seule (base de test sans planning réel).
  await nav.getByRole('button', { name: 'Réalisé', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Réalisé 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await accessible(page);

  // Équipe chirurgicale : congé posé puis rouvert (créneaux fermés puis rouverts).
  await nav.getByRole('button', { name: 'Équipe chirurgicale', exact: true }).click();
  await page.getByLabel('Chirurgien').selectOption('Bassil');
  await page.getByRole('button', { name: 'Fermer ses créneaux' }).click();
  await expect(page.getByRole('list', { name: 'Congés des chirurgiens' })).toContainText('Dr Bassil');
  await accessible(page);
  await page.getByRole('button', { name: 'Réouvrir ses créneaux (Dr Bassil)' }).click();
  await expect(page.getByText('Aucun congé de chirurgien enregistré.')).toBeVisible();
  await nav.getByRole('button', { name: 'Journal des modifications', exact: true }).click();

  // Sauvegarde puis restauration du même fichier (aperçu, remplacement, annulation).
  const [telechargement] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Télécharger une sauvegarde (.json)' }).click(),
  ]);
  await page.getByLabel('Fichier de sauvegarde (.json)').setInputFiles((await telechargement.path())!);
  await expect(page.getByLabel('Aperçu de la sauvegarde')).toContainText(/Planning : \d+ modification/);
  await accessible(page);
  await page.getByRole('button', { name: 'Restaurer', exact: true }).click();
  await expect(page.getByText(/^Sauvegarde du .* restaurée \(planning et paie\)\.$/)).toBeVisible();
  await page.getByRole('button', { name: 'Annuler la dernière restauration' }).click();
  await expect(page.getByText('Restauration annulée : planning et paie remis comme avant.')).toBeVisible();
  await accessible(page);
});

test('lecteur : visite de bienvenue, export agenda, onglets de lecture seulement', async ({ page }) => {
  await connecter(page, LECTEUR.identifiant, LECTEUR.motDePasse);
  const visite = page.getByRole('dialog', { name: 'Bienvenue dans le planning du bloc' });
  await expect(visite).toBeVisible();
  await expect(visite.getByText('Étape 1 sur 5')).toBeVisible();
  await accessible(page);
  await visite.getByRole('button', { name: 'Passer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Ma semaine' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Mes compteurs' })).toBeVisible();
  const telechargement = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Agenda du téléphone (.ics)' }).click();
  expect((await telechargement).suggestedFilename()).toBe('planning-nadia.ics');
  await accessible(page);
  const nav = page.getByRole('navigation', { name: 'Écrans' });
  await expect(nav).toBeVisible();
  await expect(page.getByText('(lecture seule)')).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Programme opératoire' })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Planning du mois' }).click();
  await expect(page.getByRole('rowheader', { name: 'IADE présents' })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Postes sans IADE' })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Coro' }).click();
  await expect(page.getByRole('heading', { name: 'Coronarographie', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await accessible(page);
  await nav.getByRole('button', { name: 'Légende' }).click();
  await expect(page.getByRole('heading', { name: 'Codes horaires' })).toBeVisible();
  await accessible(page);
});

test('lecteur sur téléphone : ouvre sa semaine, barre basse, menu « Plus »', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await connecter(page, LECTEUR.identifiant, LECTEUR.motDePasse);
  const barre = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(barre).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ma semaine' })).toBeVisible();
  await expect(page.locator('[aria-current="date"]')).toContainText('Aujourd’hui');
  await expect(page.getByRole('navigation', { name: 'Écrans' })).toHaveCount(0);
  await accessible(page);

  await barre.getByRole('button', { name: 'Plus' }).click();
  const menu = page.getByRole('navigation', { name: 'Écrans' });
  await expect(menu.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  await accessible(page);
  await menu.getByRole('button', { name: 'Planning du mois' }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('rowheader', { name: 'IADE présents' })).toBeVisible();
});
