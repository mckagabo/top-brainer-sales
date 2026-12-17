# Put TopBrainer Sales online

The server needs Docker, about 2 GB of free memory for the first build, and an address such as `sales.topbrainer.com` pointing to it.

## 1. On your Mac: save your data to a file

```bash
docker exec coldcall-db-1 pg_dump -U coldcall coldcall | gzip > production-data.sql.gz
```

## 2. On the server: get the code from GitHub

```bash
git clone git@github.com:YOUR-NAME/YOUR-REPO.git topbrainer-sales
```

`.env` and your data are **not** on GitHub, on purpose. Send those two from your Mac, straight to the server:

```bash
scp .env production-data.sql.gz USER@SERVER:topbrainer-sales/
```

Then, on the server, go into the folder. Run all the next steps from there:

```bash
cd topbrainer-sales
```

## 3. On the server: change two lines in `.env`

Use your real address, with no `/` at the end. Add the lines if they are not there.

```
PUBLIC_URL=https://sales.topbrainer.com
APP_URL=https://sales.topbrainer.com
```

Keep everything else as it is, especially `EMAIL_SECRET`: without it the saved email passwords cannot be read.

If port 3100 or 8065 is already used on the server, also add `WEB_PORT=3200` or `DIRECTUS_PORT=8075` (any free number).

## 4. On the server: put your data in (first time only)

```bash
docker compose -f docker-compose.prod.yml up -d --wait db
```

```bash
gunzip -c production-data.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U coldcall coldcall
```

## 5. On the server: start everything

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

The app is now on `127.0.0.1:3100`. The `setup` container showing "Exited (0)" is normal: it prepares the tables and stops.

## 6. Give it the address and https

Point your proxy (Nginx, Caddy, Traefik...) for `sales.topbrainer.com` to `127.0.0.1:3100`. With Caddy it is:

```
sales.topbrainer.com {
    reverse_proxy 127.0.0.1:3100
}
```

Calls need https: browsers don't allow the microphone without it.

## 7. Tell Twilio the new address

In Twilio, set the Voice URL of the TwiML App **and** of each phone number to:

```
https://sales.topbrainer.com/api/twilio/voice
```

## 8. Stop the copy on your Mac

Only one copy should run. Otherwise both read the same mailboxes and you end up with two different lists of schools.

## Later

Update the app after you push new code to GitHub:

```bash
git pull
```

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Back up the data:

```bash
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U coldcall coldcall | gzip > backup-$(date +%F).sql.gz
```

Never run `down -v`: the `-v` deletes the database.
