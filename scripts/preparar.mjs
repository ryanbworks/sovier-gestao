// Cria o .env a partir do exemplo, com uma chave aleatória.
import { randomBytes } from "node:crypto";
import fs from "node:fs";

if (fs.existsSync(".env")) {
  console.log("O .env já existe. Nada mudou.");
} else {
  const texto = fs
    .readFileSync(".env.example", "utf8")
    .replace(/^#.*\n/, "")
    .replace("BETTER_AUTH_SECRET=", `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64url")}`);
  fs.writeFileSync(".env", texto, { mode: 0o600 });
  console.log(".env criado.");
}
