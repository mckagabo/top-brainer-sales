#!/bin/bash
# Saves your Serper and Apollo API keys into .env and checks that they work.
# Run it with:  bash search-keys.sh
set -u
cd "$(dirname "$0")" || exit 1

save() { # name value
  local tmp
  tmp=$(mktemp .env.XXXXXX) || exit 1
  grep -v "^$1=" .env > "$tmp"
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  chmod 600 "$tmp" && mv "$tmp" .env
}
ask() { # label -> $key
  printf '\nPaste your %s API key and press Enter (it stays invisible). Just Enter to skip:\n> ' "$1"
  read -rs key; echo
  key=$(printf '%s' "$key" | tr -d '[:space:]')
}

ask "Serper"
if [ -n "$key" ]; then
  code=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' https://google.serper.dev/search \
    -H @<(printf 'X-API-KEY: %s\n' "$key") -H 'content-type: application/json' -d '{"q":"test"}')
  if [ "$code" = 200 ]; then save SERPER_API_KEY "$key"; echo "  Serper works. Saved."
  else echo "  Serper did not accept this key (answer: $code). Not saved."; fi
fi

ask "Apollo"
if [ -n "$key" ]; then
  out=$(curl -sS -m 20 -w ' %{http_code}' https://api.apollo.io/v1/auth/health -H @<(printf 'X-Api-Key: %s\n' "$key"))
  if [[ "$out" == *'"is_logged_in":true'*200 ]]; then save APOLLO_API_KEY "$key"; echo "  Apollo works. Saved."
  else echo "  Apollo did not accept this key (answer: ${out##* }). Not saved."; fi
fi

printf '\nFinished. Tell Claude what it said.\n'
