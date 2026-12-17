# TopBrainer Sales Dialer

A web app where sales agents sign in, see their prospects, call them from the browser and log what happened.

## Start it (on this Mac)

Docker Desktop must be running.

```bash
docker compose up -d
```

```bash
npm --prefix web run dev
```

| What | Where | Sign in with (values are in `.env`) |
|---|---|---|
| Agent app | http://localhost:3100 | `AGENT_EMAIL` / `AGENT_PASSWORD` (Radhika, sees their own prospects) |
| Agent app, as founder | http://localhost:3100 | `ADMIN_EMAIL` / `ADMIN_PASSWORD` (sees everything) |
| Admin panel (Directus) | http://localhost:8065 | `ADMIN_EMAIL` / `ADMIN_PASSWORD` |

## Everyday tasks

Sign in to the agent app as the admin. You don't need the Directus panel for these.

- **Add an agent:** Team > Add agent. Copy the invite link and send it to them; they choose their own password. The link works once, for 3 days.
- **Remove an agent:** Team > Remove. You choose who gets their prospects, open tasks and phone numbers. Their call history is kept, and you can restore them later.
- **Forgotten password:** Team > Password reset link.
- **Give prospects to someone:** Prospects > tick them > choose the person > Assign. Their open tasks move with them.
- **Give a phone number to someone:** Phone numbers > Assigned to > Save.
- **Buy a phone number:** Phone numbers > Get a new number. This charges your Twilio account.
- **Add a prospect's phone number:** open the prospect > Add contact, or Add phone.
- **Stop calls to a prospect:** log the outcome "Do not call".

Invite links point to `http://localhost:3100` unless you set `APP_URL` in `.env`. Set it to the real address when the app goes online.

## Turn on real calls

1. Create an account at https://console.twilio.com (a trial account can only call numbers you verify with Twilio).
2. Buy a Canadian or US phone number with **Voice**. Put it in `.env` as `TWILIO_CALLER_ID`, like `+14165550100`.
3. Copy the **Account SID** and **Auth Token** into `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN`.
4. Create a **Standard API key** and copy it into `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET`.
5. Twilio must be able to reach the app. To test from this Mac, run `ngrok http 3100` and put the https address it prints in `PUBLIC_URL` (no trailing slash). While the tunnel is open the app is reachable from the internet, so run the production build (`npm --prefix web run build`, then `npm --prefix web start`) and close the tunnel when done.
6. Create a **TwiML App** in Twilio with Voice Request URL `<PUBLIC_URL>/api/twilio/voice` (POST). Copy its SID into `TWILIO_TWIML_APP_SID`.
7. On your Twilio phone number, set "A call comes in" to the same URL (POST). This is what makes incoming calls work.
8. Restart the app. The yellow "Calling is off" message disappears and Call buttons become active.

## Connect the assistant (n8n + OpenClaw)

Each prospect has an **Assistant** box that writes call scripts and email drafts. The app sends the prospect's details to an n8n webhook, n8n asks your OpenClaw sales agent, and the answer comes back on the same request. Phone numbers and contact email addresses are not included.

1. In OpenClaw, create the agent `topbrainer-sales` with no tools that can send, run or change anything.
2. Enable the gateway's chat endpoint: `gateway.http.endpoints.chatCompletions.enabled: true`. See https://docs.openclaw.ai/gateway/openai-http-api. **The gateway token is full owner access to that gateway.** Use a gateway that only runs this sales agent, and don't open it to the whole internet.
3. In n8n, import `n8n/topbrainer-sales-workflow.json`.
4. On the first node, create a Header Auth credential: name `x-topbrainer-secret`, value = `N8N_WEBHOOK_SECRET` from `.env`.
5. On the second node, set your OpenClaw address, and create a Header Auth credential: name `Authorization`, value `Bearer <gateway token>`. If you already call OpenClaw from n8n another way, replace this node with yours; the last node must return `{ "text": "<the agent's reply>" }`.
6. Activate the workflow, copy the Webhook node's **Production URL**, and run `bash n8n-connect.sh`.
7. Restart the app.

## How calls behave

- Outbound: the server looks up the number in the database. An agent can only call prospects they own, never one marked opted out, and only numbers starting with `ALLOWED_PREFIXES` (default `+1`).
- An agent calls out from the number assigned to them, or from `TWILIO_CALLER_ID` if they have none.
- Inbound: a known prospect rings the agent who owns them. An unknown caller rings whoever has the number they dialed, otherwise the founder. They need the app open.
- Missed: the caller hears a message, and a history entry plus a "Call back" task are created.
- Calls are **not recorded** yet. Recording is phase 2.

## Layout

- `docker-compose.yml` Directus + Postgres
- `web/` Next.js agent app
- `web/scripts/setup.mjs` creates tables, roles and permissions (`npm --prefix web run setup`)
- `web/scripts/import.mjs` imports the Excel CRM into an empty database (`npm --prefix web run import -- "/path/to/file.xlsx"`)

## Before agents use it from other countries

This setup is for your Mac. It still needs a server with a domain and https, real agent emails and passwords, and database backups. Also check the Directus license (BSL 1.1) for your company.
