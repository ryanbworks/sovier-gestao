import { defineConfig, devices } from "@playwright/test";
import { SESSAO } from "./testes/telas/comum";

const PORTA = 3100;
const endereco = `http://localhost:${PORTA}`;
const ambiente = {
  DADOS_DIR: "./dados-teste",
  ATUALIZACAO_DIR: "./dados-teste/atualizacao",
  BETTER_AUTH_SECRET: "chave-so-dos-testes-0123456789abcdef",
  BETTER_AUTH_URL: endereco,
};
// No PC usa o Edge que já vem no Windows. No GitHub, o Chromium do Playwright.
const canal = process.env.CI ? {} : { channel: "msedge" };

export default defineConfig({
  testDir: "testes/telas",
  outputDir: "test-results",
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: endereco, actionTimeout: 5_000, locale: "pt-BR", trace: "retain-on-failure" },
  projects: [
    { name: "entrar", testMatch: /entrar\.setup/, use: { viewport: { width: 1440, height: 1000 }, ...canal } },
    { name: "computador", testMatch: /computador/, dependencies: ["entrar"], use: { viewport: { width: 1440, height: 1000 }, storageState: SESSAO, ...canal } },
    { name: "celular", testMatch: /celular/, dependencies: ["entrar"], use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, storageState: SESSAO, ...canal, launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } } },
    // O caixa é um só para todos: fecha por último, com as vendas dos outros percursos dentro.
    { name: "fechar", testMatch: /fechar/, dependencies: ["computador", "celular"], use: { viewport: { width: 1440, height: 1000 }, storageState: SESSAO, ...canal } },
  ],
  webServer: {
    command: "tsx scripts/limpar-teste.ts && tsx scripts/exemplo.ts && next start -p 3100",
    url: `${endereco}/entrar`,
    env: ambiente,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
