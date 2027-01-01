// O leitor de código da câmera fica no próprio sistema, sem depender de site de fora.
import fs from "node:fs";

fs.mkdirSync("public/leitor", { recursive: true });
fs.copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/leitor/zxing_reader.wasm");
// O mesmo pacote desenha o código do aplicativo de duas etapas.
fs.copyFileSync("node_modules/zxing-wasm/dist/writer/zxing_writer.wasm", "public/leitor/zxing_writer.wasm");
