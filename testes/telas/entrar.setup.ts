import { test } from "@playwright/test";
import { entrarComSenha, SESSAO } from "./comum";

// Uma entrada serve para os outros percursos, que rodam ao mesmo tempo.
test("entrar", async ({ page }) => {
  await entrarComSenha(page);
  await page.context().storageState({ path: SESSAO });
});
