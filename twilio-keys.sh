#!/usr/bin/env bash
# Asks for the Twilio Auth Token and writes it into .env. Input is hidden.
set -eu
env_file="$(cd "$(dirname "$0")" && pwd)/.env"

read -r -s -p "Paste your Auth Token and press Enter (it stays hidden): " token; echo
[[ "$token" =~ ^[0-9a-f]{32}$ ]] || { echo "That doesn't look like an Auth Token. It's 32 letters and numbers. Nothing saved."; exit 1; }

tmp="$(mktemp "$env_file.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    TWILIO_AUTH_TOKEN=*) line="TWILIO_AUTH_TOKEN=$token" ;;
  esac
  printf '%s\n' "$line"
done < "$env_file" > "$tmp"
mv "$tmp" "$env_file"
echo "Saved. Go back to Claude and say: done"
