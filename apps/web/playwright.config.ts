import { defineConfig, devices } from '@playwright/test';
import { EDITEUR, LECTEUR, PORT_API } from './e2e/comptes';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:4173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // API sur base en mémoire, avec deux comptes de test
      command: 'pnpm --filter @planning/api e2e',
      url: `http://localhost:${PORT_API}/health`,
      reuseExistingServer: false,
      env: {
        API_PORT: String(PORT_API),
        E2E_EDITEUR: EDITEUR.identifiant,
        E2E_MDP_TEMPORAIRE: EDITEUR.temporaire,
        E2E_LECTEUR: LECTEUR.identifiant,
        E2E_MDP_LECTEUR: LECTEUR.motDePasse,
      },
    },
    {
      command: 'pnpm build && pnpm preview --port 4173',
      port: 4173,
      reuseExistingServer: !process.env.CI,
      env: { API_URL: `http://localhost:${PORT_API}` },
    },
  ],
});
