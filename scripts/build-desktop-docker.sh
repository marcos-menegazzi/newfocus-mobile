#!/usr/bin/env bash
# Gera os instaladores desktop em containers: Linux (.deb) e Windows (.exe, NSIS x64).
# Uso: scripts/build-desktop-docker.sh [todos|linux|windows] [--config <arquivo>]
# Sem argumento, gera ambos. Os arquivos são salvos em dist-desktop/.
# --config (usado pelo npm run desktop:release) repassa a configuração do updater ao tauri build;
# com ela saem também as assinaturas (.sig), feitas com TAURI_SIGNING_PRIVATE_KEY do ambiente.
set -euo pipefail

alvo="${1:-todos}"
if [[ "$alvo" != "todos" && "$alvo" != "linux" && "$alvo" != "windows" ]]; then
  echo "Uso: $0 [todos|linux|windows] [--config <arquivo>]" >&2
  exit 2
fi
config=""
if [[ $# -ge 2 ]]; then
  if [[ "$2" != "--config" || -z "${3:-}" ]]; then
    echo "Uso: $0 [todos|linux|windows] [--config <arquivo>]" >&2
    exit 2
  fi
  config="--config $3"
fi

# Chave de assinatura e token do updater só entram no container se definidos (nome sem valor:
# o docker lê do ambiente, e o segredo não aparece na linha de comando). Definida e vazia também
# entra: senha vazia é "chave sem senha"; sem a variável, o tauri pediria a senha num terminal
# que o container não tem, e a assinatura falharia depois de toda a compilação.
segredos=()
for var in TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD NEWFOCUS_UPDATER_TOKEN; do
  if [[ -n "${!var+x}" ]]; then segredos+=(-e "$var"); fi
done

raiz="$(cd "$(dirname "$0")/.." && pwd)"
saida="$raiz/dist-desktop"
mkdir -p "$saida"

# Cópia do código sem artefatos do host (node_modules, target, projetos Android/iOS).
copiar='tar -C /src --exclude=./node_modules --exclude=./src-tauri/target --exclude=./dist --exclude=./dist-desktop --exclude=./android --exclude=./ios --exclude=./.git -cf - . | tar -xf -
npm ci --no-audit --no-fund'

# $1 = nome (linux|windows), $2 = imagem base, $3 = comandos de build
construir() {
  local nome=$1 base=$2 comandos=$3 imagem="newfocus-desktop-$1"
  docker build -t "$imagem" --build-arg BASE="$base" -f "$raiz/docker/desktop.Dockerfile" "$raiz/docker"
  # Caches em volumes: dependências do Rust/npm e o SDK do Windows (baixado pelo cargo-xwin
  # na primeira vez) não são baixados de novo a cada build.
  docker run --rm \
    -v "$raiz":/src:ro \
    -v "$saida":/out \
    -v newfocus-cargo-registry:/usr/local/cargo/registry \
    -v "newfocus-target-$nome":/target \
    -v newfocus-xwin:/xwin \
    -v newfocus-npm:/root/.npm \
    -e CARGO_TARGET_DIR=/target \
    -e XWIN_CACHE_DIR=/xwin \
    -e UID_HOST="$(id -u)" -e GID_HOST="$(id -g)" \
    "${segredos[@]}" \
    "$imagem" bash -euo pipefail -c "$copiar
      $comandos
      chown \"\$UID_HOST:\$GID_HOST\" /out/*"
}

if [[ "$alvo" == "todos" || "$alvo" == "linux" ]]; then
  # O target fica num volume entre builds: sem limpar, o .deb de uma versão anterior
  # seria copiado junto. Em dist-desktop/ também fica só o .deb desta versão.
  construir linux ubuntu:22.04 '
    rm -rf /target/release/bundle/deb
    npx tauri build --bundles deb '"$config"'
    rm -f /out/*.deb /out/*.deb.sig
    cp /target/release/bundle/deb/*.deb* /out/'
fi

if [[ "$alvo" == "todos" || "$alvo" == "windows" ]]; then
  construir windows ubuntu:24.04 '
    # O cargo-xwin guarda um link clang-cl no cache; se ele apontar para um clang que não
    # existe mais (imagem trocada), o cargo-xwin não consegue recriá-lo.
    rm -f /xwin/clang-cl
    # Como no .deb: só o instalador desta versão, sem o de builds anteriores.
    rm -rf /target/x86_64-pc-windows-msvc/release/bundle/nsis
    npx tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis '"$config"'
    rm -f /out/*.exe /out/*.exe.sig
    cp /target/x86_64-pc-windows-msvc/release/bundle/nsis/*.exe* /out/'
fi

ls -la "$saida"
