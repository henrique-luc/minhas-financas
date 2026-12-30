#!/bin/bash
# Abre o app no simulador do iPhone: a primeira vez e, depois, com dados que só existem no arquivo do
# app (como quando o iPhone apaga a memória do navegador). As fotos ficam em celular/testes/fotos.
#   bash celular/testes/iphone.sh <App.app>
set -euo pipefail
cd "$(dirname "$0")"
APP=app.coffree.celular
mkdir -p fotos
foto() { xcrun simctl io booted screenshot "fotos/iphone-$1.png"; }

APARELHO=$(xcrun simctl list devices available -j | node -e '
  const d = JSON.parse(require("fs").readFileSync(0, "utf8")).devices;
  const l = Object.entries(d).filter(([k]) => /iOS/.test(k)).sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })).pop()[1];
  console.log((l.find((x) => /^iPhone \d+$/.test(x.name)) || l.find((x) => /iPhone/.test(x.name))).udid);')
xcrun simctl boot "$APARELHO"
xcrun simctl bootstatus "$APARELHO" -b
xcrun simctl install booted "$1"

xcrun simctl launch booted $APP
sleep 12
foto 1-comecar
xcrun simctl terminate booted $APP

PASTA=$(xcrun simctl get_app_container booted $APP data)
echo "O que o app gravou:"; find "$PASTA/Library/dados" "$PASTA/Library/copias" -type f || true
mkdir -p "$PASTA/Library/dados"
node --input-type=module -e "import { dadosDeMentira } from './dados.mjs'; process.stdout.write('500000\n' + JSON.stringify({ ...dadosDeMentira(), tema: 'sistema' }))" > "$PASTA/Library/dados/atual-a.txt"
xcrun simctl launch booted $APP
sleep 10
foto 2-mes
xcrun simctl ui booted appearance dark
sleep 2
foto 3-escuro
# Ao abrir, o app leu o arquivo e guardou a cópia do dia
ls "$PASTA/Library/copias" | grep -q '^dia-' || { echo "o app não leu o arquivo dele"; exit 1; }
ABERTOS=$(xcrun simctl spawn booted launchctl list) # inteiro antes de procurar: o grep -q corta a lista no meio
grep -q $APP <<< "$ABERTOS" || { echo "o app fechou sozinho"; exit 1; }
echo "iPhone: tudo certo."
