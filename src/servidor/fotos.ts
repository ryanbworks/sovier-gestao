import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { pastaDeDados } from "@/db/conexao";
import { ErroDaLoja } from "@/dominio/erro";

/** Largura das cópias. A original fica guardada como chegou. */
const LARGURAS = { p: 160, m: 480, g: 1200 } as const;
const MAXIMO = 15 * 1024 * 1024;
const FORMATOS = ["jpeg", "png", "webp"];

const pasta = (id: string) => path.join(/* turbopackIgnore: true */ pastaDeDados(), "fotos", id);

export async function guardarFoto(conteudo: Buffer) {
  if (conteudo.length > MAXIMO) throw new ErroDaLoja("Essa foto passa de 15 MB. Escolha outra.");
  if (!conteudo.length) throw new ErroDaLoja("Use uma foto em JPG, PNG ou WebP.");
  const formato = await sharp(conteudo)
    .metadata()
    .then((m) => m.format)
    .catch(() => undefined);
  if (!formato || !FORMATOS.includes(formato)) throw new ErroDaLoja("Use uma foto em JPG, PNG ou WebP.");

  const id = randomBytes(12).toString("hex");
  await fs.mkdir(pasta(id), { recursive: true });
  try {
    await Promise.all([
      fs.writeFile(path.join(pasta(id), `original.${formato}`), conteudo),
      ...Object.entries(LARGURAS).map(([nome, width]) =>
        sharp(conteudo)
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: 82 })
          .toFile(path.join(pasta(id), `${nome}.webp`)),
      ),
    ]);
  } catch {
    await apagarFoto(id);
    throw new ErroDaLoja("Não deu para ler essa foto. Tente outra.");
  }
  return id;
}

/** Só para foto que acabou de chegar e não foi usada em nenhum produto. */
export async function apagarFoto(id: string) {
  await fs.rm(pasta(id), { recursive: true, force: true });
}

export async function lerFoto(id: string, tamanho: string) {
  if (!/^[0-9a-f]{24}$/.test(id) || !(tamanho in LARGURAS)) return null;
  return fs.readFile(path.join(pasta(id), `${tamanho}.webp`)).catch(() => null);
}
