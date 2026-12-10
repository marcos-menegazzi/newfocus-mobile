// Rodar com: node --test scripts/release/*.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { conferirAntesDeCompilar, enviarVersao } from "./publicar.mjs";

let server;
let baseUrl;
let dir;
let requests;
let answer;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "newfocus-publicar-test-"));
  for (const name of ["a.deb", "a.deb.sig", "a.exe", "a.exe.sig"]) writeFileSync(join(dir, name), `conteudo ${name}`);

  server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const request = { method: req.method, url: req.url, auth: req.headers.authorization, accept: req.headers.accept, body: Buffer.concat(chunks).toString() };
      requests.push(request);
      const [status, body = ""] = answer(request);
      res.writeHead(status, { "Content-Type": "application/json" }).end(body);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/apps/newfocus`;
});

after(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
  requests = [];
});

const tokens = { tokenAtualizacao: "tok_atualizacao", tokenPublicacao: "tok_publicacao" };
const check = () => conferirAntesDeCompilar({ baseUrl, ...tokens, versao: "3.0.0" });
const upload = (notas) =>
  enviarVersao({
    baseUrl,
    tokenPublicacao: tokens.tokenPublicacao,
    versao: "3.0.0",
    notas,
    arquivos: {
      pacote_deb: join(dir, "a.deb"),
      assinatura_deb: join(dir, "a.deb.sig"),
      pacote_exe: join(dir, "a.exe"),
      assinatura_exe: join(dir, "a.exe.sig"),
    },
  });

function serverAnswers({ latest = 204, version = 404 }) {
  answer = ({ url }) => [url.endsWith("/latest.json") ? latest : version];
}

test("a check passes when both tokens work and the version is new", async () => {
  serverAnswers({});
  await check();

  const [latest, version] = requests;
  assert.equal(latest.url, "/api/apps/newfocus/latest.json");
  assert.equal(latest.auth, "Bearer tok_atualizacao");
  assert.equal(version.url, "/api/apps/newfocus/versoes/3.0.0");
  assert.equal(version.auth, "Bearer tok_publicacao");
});

test("a check also passes when a previous version is being served", async () => {
  serverAnswers({ latest: 200 });
  await check();
});

test("a check names the embedded token when the server refuses it", async () => {
  serverAnswers({ latest: 401 });
  await assert.rejects(check, /NEWFOCUS_UPDATER_TOKEN.*slug/s);
});

test("a check names the publishing token when the server refuses it", async () => {
  serverAnswers({ version: 401 });
  await assert.rejects(check, /NEWFOCUS_PUBLISH_TOKEN.*slug/s);
});

test("a check refuses a version that was already published", async () => {
  serverAnswers({ version: 204 });
  await assert.rejects(check, /3\.0\.0 já foi publicada/);
});

test("a check reports an unexpected answer instead of going on to compile", async () => {
  serverAnswers({ latest: 500 });
  await assert.rejects(check, /500/);
});

test("a check reports an unreachable server", async () => {
  await assert.rejects(conferirAntesDeCompilar({ baseUrl: "http://127.0.0.1:1/x", ...tokens, versao: "3.0.0" }), /não consegui falar com/);
});

test("an upload sends the four files, the notes and the publishing token", async () => {
  answer = () => [201, '{"versao":"3.0.0"}'];
  await upload("Correções");

  const [request] = requests;
  assert.equal(request.method, "POST");
  assert.equal(request.url, "/api/apps/newfocus/versoes");
  assert.equal(request.auth, "Bearer tok_publicacao");
  assert.equal(request.accept, "application/json");
  for (const field of ["pacote_deb", "assinatura_deb", "pacote_exe", "assinatura_exe"]) {
    assert.match(request.body, new RegExp(`name="${field}"`));
  }
  assert.match(request.body, /filename="a\.deb"/);
  assert.match(request.body, /conteudo a\.exe\.sig/);
  assert.match(request.body, /name="notas"\r\n\r\nCorreções/);
});

test("an upload without notes does not send an empty field", async () => {
  answer = () => [201, '{"versao":"3.0.0"}'];
  await upload();
  assert.doesNotMatch(requests[0].body, /name="notas"/);
});

test("an upload shows why the server refused the files", async () => {
  answer = () => [422, JSON.stringify({ message: "x", errors: { assinatura_deb: ["A versão 3.0.0 já foi enviada."] } })];
  await assert.rejects(upload(), /A versão 3\.0\.0 já foi enviada\./);
});

test("an upload explains the size limit of the server", async () => {
  answer = () => [413];
  await assert.rejects(upload(), /client_max_body_size/);
});

test("an upload that publishes another version is an error", async () => {
  answer = () => [201, '{"versao":"3.0.1"}'];
  await assert.rejects(upload(), /3\.0\.1/);
});

test("an upload answered with something else is an error", async () => {
  answer = () => [200, "<html>login</html>"];
  await assert.rejects(upload(), /200/);
});
