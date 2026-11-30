# Imagem para gerar os instaladores desktop do NewFocus.
#   .deb: BASE=ubuntu:22.04, porque o .deb compilado num glibc antigo roda nas distros mais novas.
#   .exe: BASE=ubuntu:24.04, porque o instalador do Tauri precisa do NSIS ≥ 3.09
#         (Win\RestartManager.nsh); o .exe não depende do glibc de quem compila.
ARG BASE=ubuntu:22.04
FROM ${BASE}

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl xz-utils file perl build-essential pkg-config patchelf \
      libwebkit2gtk-4.1-dev librsvg2-dev libxdo-dev libssl-dev \
      nsis clang lld llvm \
    && rm -rf /var/lib/apt/lists/*

# clang-cl, lld-link e llvm-rc (compilação cruzada para Windows): a pasta muda com a versão do LLVM.
RUN ln -s "$(ls -d /usr/lib/llvm-*/bin | sort -V | tail -1)" /opt/llvm-bin
ENV PATH=/opt/llvm-bin:$PATH

ARG NODE_VERSION=22.23.2
RUN curl -fsSL https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz \
      | tar -xJ -C /usr/local --strip-components=1

ENV RUSTUP_HOME=/usr/local/rustup CARGO_HOME=/usr/local/cargo PATH=/usr/local/cargo/bin:$PATH
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain stable \
      --target x86_64-pc-windows-msvc \
    && cargo install cargo-xwin --locked \
    && chmod -R a+w $CARGO_HOME $RUSTUP_HOME

WORKDIR /work
