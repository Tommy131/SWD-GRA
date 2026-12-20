#!/usr/bin/env bash
# GRA-Präsentation mit einem Befehl öffentlich machen (Linux, macOS):
#   ./tools/tunnel.sh
# Startet den Server nur lokal (127.0.0.1) und öffnet einen Cloudflare Quick Tunnel.
# Ergebnis: eine zufällige Adresse https://….trycloudflare.com, gültig bis Strg+C.
# Kein Cloudflare-Konto nötig. Der Rechner muss laufen, solange die Seite erreichbar sein soll.
#
# Optional:  PORT=8090 ./tools/tunnel.sh            anderer lokaler Port
#            ADMIN_TOKEN=… ./tools/tunnel.sh        Folien speichern / moderieren erlauben
# Ohne ADMIN_TOKEN ist die öffentliche Seite nur zum Ansehen da (empfohlen).
set -euo pipefail

cd "$(dirname "$0")/.."
PORT="${PORT:-8080}"
WERKZEUG=".tools"
LOG="$WERKZEUG/cloudflared.log"
mkdir -p "$WERKZEUG"

fehler() { echo "Fehler: $*" >&2; exit 1; }

# 1. Node.js ≥ 20
command -v node >/dev/null || fehler "Node.js fehlt. Bitte Node.js 20 oder neuer installieren: https://nodejs.org"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || fehler "Node.js $(node -v) ist zu alt, nötig ist 20 oder neuer."

# 2. Abhängigkeiten und Build (three.js, Anforderungen, PDF)
if [ ! -d node_modules ]; then
  echo "» Abhängigkeiten installieren …"
  npm ci --no-audit --no-fund
fi
echo "» Build …"
npm run --silent build

# 3. cloudflared: vorhandenes Programm oder einmalig von GitHub (offizielle Cloudflare-Releases) laden
CF="$(command -v cloudflared || true)"
if [ -z "$CF" ]; then
  CF="$WERKZEUG/cloudflared"
  if [ ! -x "$CF" ]; then
    case "$(uname -s)-$(uname -m)" in
      Linux-x86_64)  DATEI=cloudflared-linux-amd64 ;;
      Linux-aarch64|Linux-arm64) DATEI=cloudflared-linux-arm64 ;;
      Linux-armv7l)  DATEI=cloudflared-linux-arm ;;
      Darwin-x86_64) DATEI=cloudflared-darwin-amd64.tgz ;;
      Darwin-arm64)  DATEI=cloudflared-darwin-arm64.tgz ;;
      *) fehler "Unbekannte Plattform $(uname -sm). cloudflared bitte selbst installieren." ;;
    esac
    URL="https://github.com/cloudflare/cloudflared/releases/latest/download/$DATEI"
    echo "» cloudflared laden: $URL"
    if [[ "$DATEI" == *.tgz ]]; then
      curl -fsSL "$URL" | tar -xz -C "$WERKZEUG" cloudflared
    else
      curl -fsSL -o "$CF.part" "$URL" && mv "$CF.part" "$CF"
    fi
    chmod +x "$CF"
  fi
fi
echo "» $("$CF" --version 2>&1 | head -n1)"

# Port frei?
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  fehler "Port $PORT ist belegt. Anderen Port wählen, z. B.: PORT=8090 ./tools/tunnel.sh"
fi

# Beim Beenden beide Prozesse stoppen
SERVER_PID=""; TUNNEL_PID=""
aufraeumen() {
  trap - EXIT INT TERM
  echo; echo "» Beende …"
  [ -n "$TUNNEL_PID" ] && kill "$TUNNEL_PID" 2>/dev/null || true
  [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap aufraeumen EXIT INT TERM

# 4. Tunnel zuerst: Die Adresse braucht der Server für den QR-Code (PUBLIC_URL)
: > "$LOG"
"$CF" tunnel --no-autoupdate --url "http://127.0.0.1:$PORT" >"$LOG" 2>&1 &
TUNNEL_PID=$!
echo "» Tunnel wird aufgebaut …"
ADRESSE=""
for _ in $(seq 1 60); do
  ADRESSE="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | head -n1 || true)"
  [ -n "$ADRESSE" ] && break
  kill -0 "$TUNNEL_PID" 2>/dev/null || { cat "$LOG" >&2; fehler "cloudflared wurde beendet (siehe oben)."; }
  sleep 1
done
[ -n "$ADRESSE" ] || { tail -n 20 "$LOG" >&2; fehler "Keine Tunnel-Adresse erhalten (Log: $LOG)."; }

# 5. Server nur lokal; von außen ausschließlich über den Tunnel erreichbar
HOST=127.0.0.1 PORT="$PORT" PUBLIC_URL="$ADRESSE" ADMIN_TOKEN="${ADMIN_TOKEN:-}" node server.js &
SERVER_PID=$!
for _ in $(seq 1 30); do
  curl -fs "http://127.0.0.1:$PORT/api/config" >/dev/null 2>&1 && break
  kill -0 "$SERVER_PID" 2>/dev/null || fehler "Server ist nicht gestartet."
  sleep 0.5
done

# 6. Warten, bis die Adresse auch von außen antwortet (DNS braucht einige Sekunden)
echo "» Warte auf $ADRESSE …"
for _ in $(seq 1 45); do
  curl -fs -o /dev/null "$ADRESSE/api/config" && break
  sleep 2
done

echo
echo "══════════════════════════════════════════════════════════"
echo "  Öffentlich erreichbar:  $ADRESSE"
echo "  Folien direkt:          $ADRESSE/#folien"
if [ -n "${ADMIN_TOKEN:-}" ]; then echo "  Bearbeiten/Moderation:  mit ADMIN_TOKEN möglich"; else echo "  Nur Ansehen (kein ADMIN_TOKEN gesetzt)"; fi
echo "  Beenden mit Strg+C"
echo "══════════════════════════════════════════════════════════"
echo

while kill -0 "$SERVER_PID" 2>/dev/null && kill -0 "$TUNNEL_PID" 2>/dev/null; do sleep 2; done
echo "Server oder Tunnel wurde beendet." >&2
