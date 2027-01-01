// O leitor de código da câmera fica no próprio sistema, sem depender de site de fora.
import fs from "node:fs";

fs.mkdirSync("public/leitor", { recursive: true });
fs.copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/leitor/zxing_reader.wasm");
