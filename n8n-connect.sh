#!/usr/bin/env bash
# Saves your n8n webhook URL into .env.
set -eu
env_file="$(cd "$(dirname "$0")" && pwd)/.env"
read -r -p "Paste the Production URL from the n8n Webhook node and press Enter: " url
[[ "$url" =~ ^https://[A-Za-z0-9._-]+/webhook/[A-Za-z0-9._/-]+$ ]] || { echo "That doesn't look right. It starts with https:// and contains /webhook/ (not /webhook-test/). Nothing saved."; exit 1; }
tmp="$(mktemp "$env_file.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in N8N_WEBHOOK_URL=*) line="N8N_WEBHOOK_URL=$url" ;; esac
  printf '%s\n' "$line"
done < "$env_file" > "$tmp"
mv "$tmp" "$env_file"
echo "Saved. Go back to Claude and say: done"
