// Apaga só a pasta dos testes de tela.
import fs from "node:fs";

fs.rmSync("dados-teste", { recursive: true, force: true });
