#!/usr/bin/env node
// Compila e publica a versão do package.json: `npm run desktop:release -- ["notas"]` (docs/desktop.md).
// Gera o .deb e o instalador NSIS assinados (Docker) em dist-desktop/ e os envia ao servidor de
// atualizações. Os apps instalados recebem a versão assim que o envio termina. Não muda a versão
// nem faz commit: para publicar outra versão, aumente antes o "version" do package.json.
//
// Configuração em .env.release.local (fora do git) ou no ambiente, que tem prioridade:
//   NEWFOCUS_UPDATER_TOKEN              token de atualização, vai embutido no app (obrigatório)
//   NEWFOCUS_PUBLISH_TOKEN              token de publicação, nunca sai desta máquina (obrigatório)
//   UPDATER_BASE_URL                    padrão https://pix.voltplus.com.br/api/apps/newfocus
//   UPDATER_KEY_FILE                    chave privada; padrão ~/.tauri/newfocus.key
//   TAURI_SIGNING_PRIVATE_KEY_PASSWORD  senha da chave; se faltar, é perguntada
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { conferirAntesDeCompilar, enviarVersao } from "./publicar.mjs";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const saida = join(raiz, "dist-desktop");
const configRelease = "src-tauri/release.conf.json";
const baseUrlPadrao = "https://pix.voltplus.com.br/api/apps/newfocus";

function morrer(mensagem) {
  console.error(`\nrelease: ${mensagem}`);
  process.exit(1);
}

function rodar(comando, args, env = {}) {
  const { status, error } = spawnSync(comando, args, { cwd: raiz, stdio: "inherit", env: { ...process.env, ...env } });
  if (status !== 0) morrer(`falhou: ${comando} ${args.join(" ")}${error ? ` (${error.message})` : ""}`);
}

function carregarConfig() {
  const arquivo = join(raiz, ".env.release.local");
  const valores = {};
  if (existsSync(arquivo)) {
    for (const linha of readFileSync(arquivo, "utf8").split("\n")) {
      const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m) valores[m[1]] = m[2];
    }
  }
  return { ...valores, ...process.env };
}

function perguntarSenha() {
  if (!process.stdin.isTTY) return "";
  const script = 'read -rsp "Senha da chave de assinatura (Enter se não tiver): " p; echo >&2; printf %s "$p"';
  const { status, stdout } = spawnSync("bash", ["-c", script], { stdio: ["inherit", "pipe", "inherit"], encoding: "utf8" });
  if (status !== 0) morrer("não consegui ler a senha");
  return stdout;
}

/** Confere que o pacote e a assinatura saíram do build. */
function conferirPacote(nome) {
  const caminho = join(saida, nome);
  if (!existsSync(caminho)) morrer(`pacote não gerado: ${caminho}`);
  if (!existsSync(`${caminho}.sig`)) morrer(`assinatura não gerada: ${caminho}.sig`);
  return caminho;
}

const notas = process.argv[2];
const versao = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8")).version;
if (!/^\d+\.\d+\.\d+$/.test(versao ?? "")) morrer(`versão inválida no package.json: ${versao}`);

const config = carregarConfig();
const baseUrl = (config.UPDATER_BASE_URL || baseUrlPadrao).replace(/\/+$/, "");
if (!baseUrl.startsWith("https://")) morrer("UPDATER_BASE_URL precisa ser https: o updater recusa outros endereços");

const tokenAtualizacao = config.NEWFOCUS_UPDATER_TOKEN;
if (!tokenAtualizacao) morrer("defina NEWFOCUS_UPDATER_TOKEN em .env.release.local (token de atualização da aplicação no servidor)");

const tokenPublicacao = config.NEWFOCUS_PUBLISH_TOKEN;
if (!tokenPublicacao) morrer("defina NEWFOCUS_PUBLISH_TOKEN em .env.release.local (token de publicação da aplicação no servidor)");

const arquivoChave = config.UPDATER_KEY_FILE || join(homedir(), ".tauri/newfocus.key");
if (!existsSync(arquivoChave) || !existsSync(`${arquivoChave}.pub`)) {
  morrer(`chaves não encontradas em ${arquivoChave} e ${arquivoChave}.pub; gere com: npx tauri signer generate -w ${arquivoChave}`);
}

const envBuild = {
  NEWFOCUS_UPDATER_TOKEN: tokenAtualizacao,
  TAURI_SIGNING_PRIVATE_KEY: readFileSync(arquivoChave, "utf8").trim(),
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: config.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? perguntarSenha(),
};

// Senha errada só apareceria ao fim da compilação: confere antes.
const pastaTeste = mkdtempSync(join(tmpdir(), "newfocus-release-"));
try {
  const teste = join(pastaTeste, "teste");
  writeFileSync(teste, "teste");
  rodar("npx", ["tauri", "signer", "sign", teste], envBuild);
} finally {
  rmSync(pastaTeste, { recursive: true, force: true });
}

await conferirAntesDeCompilar({ baseUrl, tokenAtualizacao, tokenPublicacao, versao }).catch((e) => morrer(e.message));

// É este arquivo (fora do git) que liga o updater no build.
writeFileSync(
  join(raiz, configRelease),
  `${JSON.stringify(
    {
      bundle: { createUpdaterArtifacts: true },
      plugins: { updater: { pubkey: readFileSync(`${arquivoChave}.pub`, "utf8").trim(), endpoints: [`${baseUrl}/latest.json`] } },
    },
    null,
    2,
  )}\n`,
);

console.log(`\nCompilando a versão ${versao}...`);
rodar("bash", ["scripts/build-desktop-docker.sh", "todos", "--config", configRelease], envBuild);

const deb = conferirPacote(`NewFocus_${versao}_amd64.deb`);
const exe = conferirPacote(`NewFocus_${versao}_x64-setup.exe`);

console.log(`\nEnviando a versão ${versao} para ${baseUrl}...`);
await enviarVersao({
  baseUrl,
  tokenPublicacao,
  versao,
  notas,
  arquivos: { pacote_deb: deb, assinatura_deb: `${deb}.sig`, pacote_exe: exe, assinatura_exe: `${exe}.sig` },
}).catch((e) =>
  morrer(
    `${e.message}\nA publicação não foi confirmada; confira a aplicação no servidor. ` +
      `Se a versão não estiver lá, rode o comando de novo ou envie pela tela os arquivos de ${saida}.`,
  ),
);

console.log(`\nVersão ${versao} publicada: os apps instalados já podem recebê-la.`);
