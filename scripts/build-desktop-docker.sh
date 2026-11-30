#!/usr/bin/env bash
# Gera os instaladores desktop em containers: Linux (.deb) e Windows (.exe, NSIS x64).
# Uso: scripts/build-desktop-docker.sh   → arquivos em dist-desktop/
set -euo pipefail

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
    "$imagem" bash -euo pipefail -c "$copiar
      $comandos
      chown \"\$UID_HOST:\$GID_HOST\" /out/*"
}

construir linux ubuntu:22.04 '
  npx tauri build --bundles deb
  cp /target/release/bundle/deb/*.deb /out/'

construir windows ubuntu:24.04 '
  # O cargo-xwin guarda um link clang-cl no cache; se ele apontar para um clang que não
  # existe mais (imagem trocada), o cargo-xwin não consegue recriá-lo.
  rm -f /xwin/clang-cl
  npx tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
  cp /target/x86_64-pc-windows-msvc/release/bundle/nsis/*.exe /out/'

ls -la "$saida"
