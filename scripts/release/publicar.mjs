// Conversa com o servidor de atualizações na publicação de uma versão (docs/desktop.md).
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const CHECK_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

async function request(url, token, { timeout = CHECK_TIMEOUT_MS, ...options } = {}) {
  try {
    return await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    throw new Error(`não consegui falar com ${url}: ${error.cause?.message ?? error.message}`);
  }
}

/** Um token recusado ou uma versão repetida apareceriam só depois de minutos de compilação. */
export async function conferirAntesDeCompilar({ baseUrl, tokenAtualizacao, tokenPublicacao, versao }) {
  const latest = await request(`${baseUrl}/latest.json`, tokenAtualizacao);
  if (latest.status === 401) throw new Error("o servidor recusou NEWFOCUS_UPDATER_TOKEN: use um token de atualização ativo, e confira o slug da aplicação em UPDATER_BASE_URL (slug errado também dá 401)");
  if (latest.status !== 200 && latest.status !== 204) throw new Error(`resposta inesperada de latest.json: ${latest.status}`);

  const published = await request(`${baseUrl}/versoes/${versao}`, tokenPublicacao);
  if (published.status === 401) throw new Error("o servidor recusou NEWFOCUS_PUBLISH_TOKEN: use um token de publicação ativo, e confira o slug da aplicação em UPDATER_BASE_URL (slug errado também dá 401)");
  if (published.status === 204) throw new Error(`a versão ${versao} já foi publicada: escolha outro número`);
  if (published.status !== 404) throw new Error(`resposta inesperada ao consultar a versão: ${published.status}`);
}

export async function enviarVersao({ baseUrl, tokenPublicacao, versao, notas, arquivos }) {
  const form = new FormData();
  for (const [field, path] of Object.entries(arquivos)) {
    form.append(field, new File([readFileSync(path)], basename(path)));
  }
  if (notas) form.append("notas", notas);

  const response = await request(`${baseUrl}/versoes`, tokenPublicacao, { method: "POST", body: form, timeout: UPLOAD_TIMEOUT_MS });
  const text = await response.text();

  if (response.status === 413) {
    throw new Error("o servidor recusou o tamanho do envio (413): aumente client_max_body_size no nginx e post_max_size/upload_max_filesize no PHP");
  }
  if (response.status === 422) {
    throw new Error(`o servidor recusou os arquivos: ${validationErrors(text)}`);
  }
  if (response.status !== 201) {
    throw new Error(`resposta inesperada do envio: ${response.status} ${text.slice(0, 200)}`);
  }

  const published = JSON.parse(text).versao;
  if (published !== versao) throw new Error(`o servidor publicou a versão ${published}, mas o build é da ${versao}`);
}

function validationErrors(text) {
  try {
    return Object.values(JSON.parse(text).errors).flat().join(" ");
  } catch {
    return text.slice(0, 200);
  }
}
