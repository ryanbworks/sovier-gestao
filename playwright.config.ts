import { defineConfig, devices } from "@playwright/test";

const PORTA = 3100;
const endereco = `http://localhost:${PORTA}`;
const ambiente = {
  DADOS_DIR: "./dados-teste",
  BETTER_AUTH_SECRET: "chave-so-dos-testes-0123456789abcdef",
  BETTER_AUTH_URL: endereco,
};
// No PC usa o Edge que já vem no Windows. No GitHub, o Chromium do Playwright.
const canal = process.env.CI ? {} : { channel: "msedge" };

export default defineConfig({
  testDir: "testes/telas",
  outputDir: "test-results",
  fullyParallel: false,
  workers: 2,
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: endereco, locale: "pt-BR", trace: "retain-on-failure" },
  projects: [
    { name: "computador", testMatch: /computador/, use: { viewport: { width: 1440, height: 1000 }, ...canal } },
    { name: "celular", testMatch: /celular/, use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, ...canal } },
  ],
  webServer: {
    command: "tsx scripts/limpar-teste.ts && tsx scripts/exemplo.ts && next start -p 3100",
    url: `${endereco}/entrar`,
    env: ambiente,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
