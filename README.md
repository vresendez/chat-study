# Newsroom Chat Lab

A study app from the Public Tech Media Lab. Participants log in with a code, chat with
a few AI models through [Poe](https://poe.com), and the interaction is stored for researchers.

- **Back end:** FastAPI (`app.py`) with a SQLite database. It is the only part that knows the Poe API key.
- **Front end:** React + Vite (`frontend/`). It builds into `static/`, which FastAPI serves.

```
Browser (React)  ->  /api/*  ->  FastAPI  ->  Poe API
                                    |
                                 study.db  (SQLite)
```

## Run it locally

You need Python 3.10+ and Node 18+.

```bash
# 1. secrets
cp .env.example .env
# edit .env: paste your Poe key (poe.com/api_key), then generate the other two:
python3 -c "import secrets; print(secrets.token_hex(32))"   # SECRET_KEY
python3 -c "import secrets; print(secrets.token_hex(16))"   # ADMIN_TOKEN

# 2. back end
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --reload --port 8001

# 3. front end (second terminal)
cd frontend
npm install
npm run dev            # http://localhost:3000
```

Add a test participant (login only accepts codes already in the database):

```bash
python3 -c "
import sqlite3
db = sqlite3.connect('study.db')
db.executescript(open('schema.sql').read())
db.execute(\"INSERT OR IGNORE INTO participants(id, created_at) VALUES ('test123', strftime('%s','now'))\")
db.commit()
"
```

Real participants come from a survey export:
`python import_codes.py survey_export.csv COLUMN_NAME` (safe to run repeatedly).

## Configuration

| Variable | Purpose |
|---|---|
| `POE_API_KEY` | Poe API key. Server only. |
| `SECRET_KEY` | Signs login cookies. |
| `ADMIN_TOKEN` | Password for the data exports. |
| `DAILY_LIMIT` | Max messages per participant per 24 h (default 100). |
| `HTTPS_ONLY` | Set to `1` in production. |
| `DB_PATH` | Database file location (default `study.db`). |

Models are listed in `models.json`. Use the **lowercase IDs the Poe API accepts**
(e.g. `gpt-5.4`, `claude-sonnet-5.5`). Restart the server after editing.

## Data collected

- `messages`: every user message and model reply, with model name and response time.
- `events`: `login`, `logout`, `page_view`, `new_chat`, `open_chat`, `model_change`,
  `download_chat`, `delete_chat`.
- When a participant deletes a chat it is only hidden from them; the data stays for the research team.

Export (needs the admin token; files are Excel-safe CSVs):

```bash
curl -H "x-admin-token: $ADMIN_TOKEN" https://YOUR-SITE/admin/export.csv       -o messages.csv
curl -H "x-admin-token: $ADMIN_TOKEN" https://YOUR-SITE/admin/events.csv       -o events.csv
curl -H "x-admin-token: $ADMIN_TOKEN" https://YOUR-SITE/admin/participants.csv -o participants.csv
```

## Deploy (DanubeData — EU / Germany)

1. Push this repo to a **private** GitHub repository (`.env`, `*.db`, and `*.csv` are git-ignored).
2. In [DanubeData](https://console.danubedata.ro), create a **Managed Database → PostgreSQL** in **Falkenstein, Germany (FSN1)** (`DD Puiu`, Single server, Standard private network). Leave public access **off**.
3. Copy the database's **private** PostgreSQL connection string (`postgresql://...`).
4. In the same DanubeData project, create a **Rapids** container linked to your private GitHub repo (it builds automatically from `Dockerfile`, port `8000`, health check `/healthz`).
5. Add these environment variables in Rapids (never commit them to git):
   - `DATABASE_URL` — private PostgreSQL connection string from step 3
   - `POE_API_KEY` — your Poe API key
   - `SECRET_KEY` — 64-char random hex (`python3 -c "import secrets; print(secrets.token_hex(32))"`)
   - `ADMIN_TOKEN` — 32-char random hex (`python3 -c "import secrets; print(secrets.token_hex(16))"`)
   - `HTTPS_ONLY` — `1`
   - `DAILY_LIMIT` — `100`
   - *(Optional)* `LS_RPC_URL`, `LS_USER`, `LS_PASSWORD`, `LS_SURVEY_ID` for automatic LimeSurvey token validation
6. Load participant codes over HTTPS (keeps Postgres private—no public DB IP needed):
   ```bash
   ADMIN_TOKEN="your_admin_token" python3 import_codes.py codes.csv code https://YOUR-APP.danubedata.run
   ```
7. Visit your `https://...` URL and test login + a full streaming reply.

## Security & EU privacy checklist

- Keep the GitHub repo **private**; never commit `.env`, `*.db`, or `*.csv`.
- Keep PostgreSQL on DanubeData's **private network** (no public IP).
- Keep `HTTPS_ONLY=1` in production and store all secrets only in DanubeData environment variables.
- Use **pseudonymous participant codes** (never real names or emails) and remind participants not to enter personal information in chat prompts (prompts are sent to `api.poe.com`).
- No third-party browser fonts or trackers are loaded (`Content-Security-Policy` allows `'self'` only).

## Redirect from LimeSurvey

In LimeSurvey go to **Settings > Text elements > End URL** and use:

```
https://YOUR-SITE/?pid={TOKEN}
```

- `{TOKEN}` works for closed surveys with participant tokens. For open surveys use
  `{SAVEDID}` or a hidden question with `{INSERTANS:SID_GID_QID}`.
- Add `&consent=1` only if the survey already collected consent; the participant then goes
  straight into the chat. Otherwise they tick the consent box once.
- The ID is removed from the address bar after the page loads.
- The ID must already be in the database. Export the same values from LimeSurvey
  (tokens or IDs) and load them with `python import_codes.py file.csv COLUMN`.

