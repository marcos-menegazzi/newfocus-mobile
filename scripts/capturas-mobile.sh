#!/usr/bin/env bash
# Capturas de tela do emulador Android para provar que o layout do celular não mudou.
#
#   ANDROID_SERIAL=emulator-5554 scripts/capturas-mobile.sh capturar <pasta> <nome>
#     Captura a tela atual em <pasta>/<nome>.png (para ver) e <pasta>/<nome>.raw (para comparar).
#     Liga o modo demo do Android (relógio fixo, bateria cheia, sem notificações) para a barra
#     de status não mudar entre as capturas.
#
#   scripts/capturas-mobile.sh comparar <pasta-antes> <pasta-depois>
#     Compara os pixels de cada .raw das duas pastas, sem as primeiras IGNORAR_TOPO linhas
#     (padrão 110: a barra de status do Android, que varia sozinha mesmo no modo demo).
#     O PNG do Android não serve para comparar: a mesma tela gera arquivos diferentes.
set -euo pipefail

comparar() {
  local antes=$1 depois=$2 falhou=0
  for a in "$antes"/*.raw; do
    local nome; nome=$(basename "$a" .raw)
    if [ ! -f "$depois/$nome.raw" ]; then echo "FALTA     $nome"; falhou=1; continue; fi
    python3 - "$a" "$depois/$nome.raw" "$nome" "${IGNORAR_TOPO:-110}" <<'PY' || falhou=1
import struct, sys
def carregar(p):
    x = open(p, 'rb').read()
    w, h, _ = struct.unpack('<III', x[:12])
    return w, h, x[16:]
wa, ha, a = carregar(sys.argv[1]); wb, hb, b = carregar(sys.argv[2]); nome = sys.argv[3]
if (wa, ha) != (wb, hb):
    print(f'DIFERENTE {nome}: tamanho {wa}x{ha} contra {wb}x{hb}'); sys.exit(1)
linhas = [y for y in range(int(sys.argv[4]), ha) if a[y*wa*4:(y+1)*wa*4] != b[y*wa*4:(y+1)*wa*4]]
if linhas:
    print(f'DIFERENTE {nome}: {len(linhas)} linhas, de y={linhas[0]} a y={linhas[-1]}'); sys.exit(1)
print(f'igual     {nome}')
PY
  done
  return $falhou
}

capturar() {
  local pasta=$1 nome=$2 adb=${ADB:-adb}
  command -v "$adb" >/dev/null || adb="$HOME/Android/Sdk/platform-tools/adb"
  demo() { "$adb" shell am broadcast -a com.android.systemui.demo -e command "$@" >/dev/null; }
  "$adb" shell settings put global sysui_demo_allowed 1
  demo enter
  demo clock -e hhmm 1200
  demo battery -e level 100 -e plugged false
  demo network -e wifi hide -e mobile hide -e airplane hide
  demo status -e volume hide -e bluetooth hide -e location hide -e alarm hide -e sync hide
  demo notifications -e visible false
  sleep 1
  mkdir -p "$pasta"
  "$adb" exec-out screencap > "$pasta/$nome.raw"
  "$adb" exec-out screencap -p > "$pasta/$nome.png"
  echo "$pasta/$nome.png"
}

case "${1:-}" in
  capturar) capturar "${2:?pasta}" "${3:?nome}" ;;
  comparar) comparar "${2:?pasta antes}" "${3:?pasta depois}" ;;
  *) echo "uso: $0 capturar <pasta> <nome> | comparar <antes> <depois>" >&2; exit 2 ;;
esac
