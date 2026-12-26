import base64
import csv
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import time
import urllib.request
import uuid
from collections import defaultdict
from contextlib import asynccontextmanager, closing

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import RedirectResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from openai import OpenAI
from pydantic import BaseModel
from starlette.middleware.sessions import SessionMiddleware

from db import db, init_db

load_dotenv()

DAILY_LIMIT = int(os.getenv("DAILY_LIMIT", "100"))  # user messages per participant per 24h
ADMIN_TOKEN = os.environ["ADMIN_TOKEN"]
SESSION_SECRET = os.getenv("SESSION_SECRET") or os.environ["SECRET_KEY"]
SURVEY_SECRET = os.getenv("SURVEY_SECRET", "")
LS_RPC_URL = os.getenv("LS_RPC_URL", "")
LS_USER = os.getenv("LS_USER", "")
LS_PASSWORD = os.getenv("LS_PASSWORD", "")
LS_SURVEY_ID = os.getenv("LS_SURVEY_ID", "")
LS_PID_FIELD = os.getenv("LS_PID_FIELD", "PID")
LS_EMAIL_FIELD = os.getenv("LS_EMAIL_FIELD", "Q849318")
HTTPS_ONLY = os.getenv("HTTPS_ONLY", "1") == "1"
MODELS = json.load(open("models.json"))

poe = OpenAI(api_key=os.environ["POE_API_KEY"], base_url="https://api.poe.com/v1")

@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


# No public Swagger/OpenAPI pages: they would advertise every endpoint to anyone.
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        "font-src 'self'; "
        "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    ),
}


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    for k, v in SECURITY_HEADERS.items():
        resp.headers.setdefault(k, v)
    if HTTPS_ONLY:
        resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith(("/api/", "/admin/")):
        resp.headers.setdefault("Cache-Control", "no-store")
    return resp


app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET,
    https_only=HTTPS_ONLY,
    max_age=60 * 60 * 24 * 14,
    same_site="lax",
)


@app.get("/healthz")
def healthz():
    try:
        with closing(db()) as c:
            c.execute("SELECT 1").fetchone()
        return {"ok": True}
    except Exception:
        raise HTTPException(503, "Database unavailable")


# In-memory auth throttle keyed by client IP; behind a proxy every
# visitor shares one IP, so pass the real IP through (uvicorn --proxy-headers)
FAILS = defaultdict(list)
# X-Forwarded-For can be spoofed to dodge the per-IP limit, so also cap failures site-wide.
GLOBAL_FAILS: list[float] = []
GLOBAL_FAIL_LIMIT = int(os.getenv("GLOBAL_FAIL_LIMIT", "200"))  # per 10 minutes
MAX_PID_LEN = 64
MAX_EMAIL_LEN = 255
MAX_ID_LEN = 200
MAX_CID_LEN = 64


def _check_throttle(ip: str, now: float):
    for k in [k for k, v in FAILS.items() if not v or now - v[-1] >= 600]:
        del FAILS[k]  # keep the throttle table from growing forever
    FAILS[ip] = [t for t in FAILS[ip] if now - t < 600]
    GLOBAL_FAILS[:] = [t for t in GLOBAL_FAILS if now - t < 600]
    if len(FAILS[ip]) >= 10 or len(GLOBAL_FAILS) >= GLOBAL_FAIL_LIMIT:
        raise HTTPException(429, "Too many attempts. Try again in a few minutes.")


def check_admin(token: str | None, request: Request):
    ip = request.client.host if request.client else "?"
    now = time.time()
    _check_throttle(ip, now)
    if not token or not secrets.compare_digest(token.encode(), ADMIN_TOKEN.encode()):
        FAILS[ip].append(now)
        GLOBAL_FAILS.append(now)
        raise HTTPException(403)


def csv_safe(v):
    """Stop spreadsheet formula injection: participant text starting with = + - @ would run in Excel."""
    if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + v
    return v


def owns_or_new(c, pid: str, cid: str) -> bool:
    """False if this conversation id already belongs to a different participant."""
    other = c.execute(
        "SELECT 1 FROM messages WHERE conversation_id=? AND participant<>? LIMIT 1", (cid, pid)
    ).fetchone()
    return other is None


def me(request: Request) -> str:
    pid = request.session.get("pid")
    if not pid:
        raise HTTPException(401, "Not logged in")
    with closing(db()) as c:
        active = c.execute(
            "SELECT 1 FROM allowed_participants WHERE pid_code = ? AND is_active = TRUE",
            (pid,),
        ).fetchone()
    if not active:
        request.session.clear()
        raise HTTPException(401, "Not logged in")
    return pid


SUPPORTED_LANGS = {"en", "nl", "es"}


def _normalize_lang(val: str | None) -> str | None:
    if not val:
        return None
    code = val.strip().lower().split("-")[0].split("_")[0]
    return code if code in SUPPORTED_LANGS else None


def _sync_participant_row(c, pid: str, now: float, lang: str | None = None):
    """Keep the participants table in sync so messages.participant FK and study timestamps stay valid."""
    norm = _normalize_lang(lang)
    c.execute(
        "INSERT OR IGNORE INTO participants(id, created_at, consented_at, last_login, lang) VALUES (?,?,?,?,?)",
        (pid, now, now, now, norm or "en"),
    )
    if norm:
        c.execute(
            "UPDATE participants SET consented_at=COALESCE(consented_at, ?), last_login=?, lang=? WHERE id=?",
            (now, now, norm, pid),
        )
    else:
        c.execute(
            "UPDATE participants SET consented_at=COALESCE(consented_at, ?), last_login=? WHERE id=?",
            (now, now, pid),
        )


def log_event(pid: str | None, type_: str, cid: str | None = None, detail: str | None = None):
    """One row per interaction, so researchers can reconstruct everything a participant did."""
    with closing(db()) as c, c:
        c.execute(
            "INSERT INTO events(participant, type, conversation_id, detail, ts) VALUES (?,?,?,?,?)",
            (pid, type_, cid, detail, time.time()),
        )


def _ls_rpc(method: str, params: list):
    req = urllib.request.Request(
        LS_RPC_URL,
        data=json.dumps({"method": method, "params": params, "id": 1}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r).get("result")


def _extract_ls_rows(data) -> list[dict]:
    rows = []
    for item in (data.get("responses", []) if isinstance(data, dict) else []):
        if isinstance(item, dict):
            # LimeSurvey 3/4 wraps each row as {"12": {...}}; LimeSurvey 5/6 returns flat {...}
            if len(item) == 1 and isinstance(next(iter(item.values())), dict):
                rows.append(next(iter(item.values())))
            else:
                rows.append(item)
    return rows


def verify_limesurvey_response(rid: int, pid: str, email: str) -> tuple[bool, str | None]:
    """Verify server-to-server that LimeSurvey response #rid submitted this exact PID and email.

    Returns (is_valid, normalized_startlanguage).
    """
    if not (LS_RPC_URL and LS_USER and LS_PASSWORD and LS_SURVEY_ID):
        print("[limesurvey config error] LS_RPC_URL, LS_USER, LS_PASSWORD, or LS_SURVEY_ID not set", flush=True)
        return False, None
    try:
        key = _ls_rpc("get_session_key", [LS_USER, LS_PASSWORD])
        if not isinstance(key, str):
            print(f"[limesurvey auth error] get_session_key returned: {key}", flush=True)
            return False, None
        try:
            raw_b64 = _ls_rpc(
                "export_responses",
                [key, int(LS_SURVEY_ID), "json", None, "complete", "code", "short", rid, rid],
            )
        finally:
            _ls_rpc("release_session_key", [key])
        if not isinstance(raw_b64, str):
            print(f"[limesurvey export] rid={rid} not found or not complete: {raw_b64}", flush=True)
            return False, None
        data = json.loads(base64.b64decode(raw_b64).decode("utf-8"))
        for row in _extract_ls_rows(data):
            if str(row.get("id", "")) != str(rid):
                continue
            if LS_PID_FIELD not in row or LS_EMAIL_FIELD not in row:
                print(
                    f"[limesurvey field mismatch] expected ({LS_PID_FIELD}, {LS_EMAIL_FIELD}), "
                    f"got keys={list(row.keys())}",
                    flush=True,
                )
                return False, None
            ls_pid = str(row.get(LS_PID_FIELD) or "").strip()
            ls_email = str(row.get(LS_EMAIL_FIELD) or "").strip()
            matched = hmac.compare_digest(ls_pid, pid) and hmac.compare_digest(ls_email.lower(), email.lower())
            if matched:
                return True, _normalize_lang(row.get("startlanguage"))
            return False, None
        return False, None
    except Exception as e:
        print(f"[limesurvey error] {type(e).__name__}: {e}", flush=True)
        return False, None


def _strip_tags(val: str | None) -> str:
    """Strip accidental WYSIWYG tags (like LimeSurvey's <badge>...</badge>) from query params."""
    return re.sub(r"<[^>]+>", "", val or "").strip()


@app.get("/api/activate")
def activate(
    request: Request,
    pid: str | None = None,
    email: str | None = None,
    rid: str | None = None,
    sig: str | None = None,
    lang: str | None = None,
):
    ip = request.client.host if request.client else "?"
    now = time.time()
    _check_throttle(ip, now)
    pid = _strip_tags(pid)
    email = _strip_tags(email)
    rid = _strip_tags(rid)
    sig = _strip_tags(sig)
    requested_lang = _normalize_lang(_strip_tags(lang))
    detected_lang = None
    if not pid or not email or (not rid and not sig):
        raise HTTPException(400, "Missing required parameters: pid, email, and rid (or sig).")
    if len(pid) > MAX_PID_LEN or len(email) > MAX_EMAIL_LEN:
        raise HTTPException(400, "Invalid parameter length.")

    if rid:
        if not (LS_RPC_URL and LS_USER and LS_PASSWORD and LS_SURVEY_ID):
            raise HTTPException(503, "LimeSurvey verification is not configured.")
        try:
            rid_int = int(rid)
        except ValueError:
            raise HTTPException(400, "Invalid response id.")
        ok, detected_lang = verify_limesurvey_response(rid_int, pid, email) if rid_int > 0 else (False, None)
        if not ok:
            FAILS[ip].append(now)
            GLOBAL_FAILS.append(now)
            raise HTTPException(403, "Invalid or tampered access link.")
    else:
        if not SURVEY_SECRET:
            print("[config error] SURVEY_SECRET is not set", flush=True)
            raise HTTPException(503, "Activation is not configured.")
        expected = hashlib.sha1(f"{pid}{email}{SURVEY_SECRET}".encode("utf-8")).hexdigest().lower()
        if not hmac.compare_digest(sig.lower(), expected):
            FAILS[ip].append(now)
            GLOBAL_FAILS.append(now)
            raise HTTPException(403, "Invalid or tampered access link.")

    chosen_lang = requested_lang or detected_lang or "en"
    with closing(db()) as c, c:
        try:
            c.execute(
                "INSERT INTO allowed_participants (pid_code, email, is_active) VALUES (?, LOWER(?), TRUE) "
                "ON CONFLICT (pid_code) DO NOTHING",
                (pid, email),
            )
        except Exception as e:
            if "unique" in str(e).lower():
                raise HTTPException(409, "This email is already registered with a different access code.")
            raise
        row = c.execute(
            "SELECT pid_code, is_active FROM allowed_participants WHERE pid_code = ?",
            (pid,),
        ).fetchone()
        if not row or not row["is_active"]:
            raise HTTPException(403, "Invalid or tampered access link.")
        _sync_participant_row(c, row["pid_code"], now, lang=chosen_lang)

    request.session.clear()
    request.session["pid"] = row["pid_code"]
    log_event(row["pid_code"], "activate", detail=f"lang={chosen_lang}")
    return RedirectResponse(url="/", status_code=303)


class Login(BaseModel):
    pid: str
    email: str


@app.post("/api/login")
def login(b: Login, request: Request):
    ip = request.client.host if request.client else "?"
    now = time.time()
    _check_throttle(ip, now)
    pid = b.pid.strip()
    email = b.email.strip()
    if not pid or not email or len(pid) > MAX_PID_LEN or len(email) > MAX_EMAIL_LEN:
        FAILS[ip].append(now)
        GLOBAL_FAILS.append(now)
        raise HTTPException(403, "Invalid access code or email.")
    with closing(db()) as c, c:
        row = c.execute(
            "SELECT pid_code FROM allowed_participants WHERE pid_code = ? AND LOWER(email) = LOWER(?) AND is_active = TRUE",
            (pid, email),
        ).fetchone()
        if not row:
            FAILS[ip].append(now)
            GLOBAL_FAILS.append(now)
            raise HTTPException(403, "Invalid access code or email.")
        _sync_participant_row(c, row["pid_code"], now)
    request.session.clear()  # fresh session on login
    request.session["pid"] = row["pid_code"]
    log_event(row["pid_code"], "login")
    return {"ok": True, "pid_code": row["pid_code"]}


@app.post("/api/logout")
def logout(request: Request):
    pid = request.session.get("pid")
    if pid:
        log_event(pid, "logout")
    request.session.clear()
    return {"ok": True}


EVENT_TYPES = {"new_chat", "open_chat", "model_change", "download_chat", "page_view", "rating_modal_dismissed"}


class Event(BaseModel):
    type: str
    conversation_id: str | None = None
    detail: str | None = None


@app.post("/api/event")
def event(b: Event, pid: str = Depends(me)):
    if b.type not in EVENT_TYPES:
        raise HTTPException(400, "Unknown event type")
    if b.conversation_id and len(b.conversation_id) > MAX_CID_LEN:
        raise HTTPException(400, "Invalid conversation id")
    log_event(pid, b.type, b.conversation_id, (b.detail or "")[:200] or None)
    return {"ok": True}


class LanguageUpdate(BaseModel):
    lang: str


@app.post("/api/language")
def set_language(b: LanguageUpdate, pid: str = Depends(me)):
    lang = _normalize_lang(b.lang)
    if not lang:
        raise HTTPException(400, "Unsupported language")
    with closing(db()) as c, c:
        c.execute("UPDATE participants SET lang=? WHERE id=?", (lang, pid))
    log_event(pid, "language_change", detail=lang)
    return {"ok": True, "lang": lang}


@app.get("/api/me")
def whoami(pid: str = Depends(me)):
    with closing(db()) as c:
        prow = c.execute("SELECT lang FROM participants WHERE id=?", (pid,)).fetchone()
        rated = c.execute("SELECT 1 FROM message_ratings WHERE participant=? LIMIT 1", (pid,)).fetchone()
        dismissed = (
            rated
            or c.execute(
                "SELECT 1 FROM events WHERE participant=? AND type='rating_modal_dismissed' LIMIT 1", (pid,)
            ).fetchone()
        )
    lang = _normalize_lang(prow["lang"]) if prow and prow["lang"] else "en"
    return {
        "participant": pid,
        "pid_code": pid,
        "models": MODELS,
        "has_rated": bool(dismissed),
        "lang": lang,
    }


@app.get("/api/conversations")
def conversations(pid: str = Depends(me)):
    with closing(db()) as c:
        rows = c.execute(
            """SELECT conversation_id AS id, MIN(ts) AS t,
                      (SELECT content FROM messages m2
                        WHERE m2.conversation_id = m.conversation_id AND m2.participant = m.participant
                          AND m2.role='user'
                        ORDER BY m2.id LIMIT 1) AS title
                 FROM messages m WHERE m.participant=?
                  AND m.conversation_id NOT IN
                      (SELECT conversation_id FROM hidden_conversations WHERE participant=?)
                 GROUP BY m.conversation_id, m.participant ORDER BY t DESC""",
            (pid, pid),
        ).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/conversations/{cid}")
def conversation(cid: str, pid: str = Depends(me)):
    with closing(db()) as c:
        rows = c.execute(
            """SELECT m.id, m.role, m.content, m.model,
                      r.trust_score, r.source_trust, r.source_na
                 FROM messages m
                 LEFT JOIN message_ratings r ON r.message_id = m.id
                WHERE m.participant=? AND m.conversation_id=?
                ORDER BY m.id""",
            (pid, cid),
        ).fetchall()
    return [dict(r) for r in rows]


@app.delete("/api/conversations/{cid}")
def delete_conversation(cid: str, pid: str = Depends(me)):
    # Soft delete: hidden from the participant, kept in the DB for the researchers' export.
    with closing(db()) as c, c:
        c.execute(
            "INSERT OR IGNORE INTO hidden_conversations(participant, conversation_id, ts) VALUES (?,?,?)",
            (pid, cid, time.time()),
        )
    log_event(pid, "delete_chat", cid)
    return {"ok": True}


class Chat(BaseModel):
    conversation_id: str | None = None
    model: str
    message: str


def sse(obj) -> str:
    return f"data: {json.dumps(obj)}\n\n"


@app.post("/api/chat")
def chat(b: Chat, pid: str = Depends(me)):
    if b.model not in MODELS:
        raise HTTPException(400, "Unknown model")
    msg = b.message.strip()
    if not msg or len(msg) > 8000:
        raise HTTPException(400, "Message must be between 1 and 8000 characters")
    cid = b.conversation_id or uuid.uuid4().hex
    if len(cid) > MAX_CID_LEN:
        raise HTTPException(400, "Invalid conversation id")

    with closing(db()) as c, c:
        if not owns_or_new(c, pid, cid):
            raise HTTPException(403, "Not your conversation")
        used = c.execute(
            "SELECT COUNT(*) FROM messages WHERE participant=? AND role='user' AND ts>?",
            (pid, time.time() - 86400),
        ).fetchone()[0]
        if used >= DAILY_LIMIT:
            raise HTTPException(429, "Daily message limit reached. Please come back tomorrow.")
        history = [
            dict(r)
            for r in c.execute(
                "SELECT role, content FROM messages WHERE participant=? AND conversation_id=? ORDER BY id",
                (pid, cid),
            )
        ]
        c.execute(
            "INSERT INTO messages(participant, conversation_id, model, role, content, ts) VALUES (?,?,?,?,?,?)",
            (pid, cid, b.model, "user", msg, time.time()),
        )
    # Only the newest turns that fit the budget go to the model (the DB keeps everything).
    budget = int(os.getenv("HISTORY_CHAR_LIMIT", "40000"))
    kept = []
    for h in reversed(history):
        if h["content"].startswith("[error:"):
            continue  # failed replies are bookkeeping, not conversation
        budget -= len(h["content"])
        if budget < 0:
            break
        kept.append(h)
    kept.reverse()
    while kept and kept[0]["role"] != "user":
        kept.pop(0)  # start the context on a user turn
    messages = kept + [{"role": "user", "content": msg}]

    def gen():
        t0, parts, err, msg_id = time.time(), [], None, None
        yield sse({"cid": cid})
        try:
            stream = poe.chat.completions.create(model=b.model, messages=messages, stream=True)
            for ch in stream:
                d = ch.choices[0].delta.content if ch.choices else None
                if d:
                    parts.append(d)
                    yield sse({"t": d})
        except Exception as e:
            code = getattr(e, "status_code", None)
            err = f"{type(e).__name__}({code})" if code else type(e).__name__
            print(f"[poe error] model={b.model} {err}: {e}", flush=True)
            yield sse({"error": "The model did not respond. Try again or pick another model."})
        finally:
            # also runs when the browser disconnects mid-stream, so partial replies are kept
            text = "".join(parts)
            if text or err:
                with closing(db()) as c, c:
                    row = c.execute(
                        "INSERT INTO messages(participant, conversation_id, model, role, content, ts, latency_ms) "
                        "VALUES (?,?,?,?,?,?,?) RETURNING id",
                        (pid, cid, b.model, "assistant", text or f"[error: {err}]", time.time(), int((time.time() - t0) * 1000)),
                    ).fetchone()
                    if row and text:
                        msg_id = row[0]
        yield sse({"done": True, "message_id": msg_id})

    return StreamingResponse(
        gen(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"}
    )


class MessageRating(BaseModel):
    trust_score: int | None = None
    source_trust: int | None = None
    source_na: bool = False
    prompted_by: str = "inline"


@app.post("/api/messages/{message_id}/rating")
def rate_message(message_id: int, b: MessageRating, pid: str = Depends(me)):
    if b.prompted_by not in ("inline", "first_modal"):
        raise HTTPException(400, "Invalid prompted_by value")
    if b.trust_score is not None and not (1 <= b.trust_score <= 7):
        raise HTTPException(400, "trust_score must be between 1 and 7")
    if b.source_trust is not None and not (1 <= b.source_trust <= 7):
        raise HTTPException(400, "source_trust must be between 1 and 7")
    source_trust = None if b.source_na else b.source_trust
    if b.trust_score is None and source_trust is None and not b.source_na:
        raise HTTPException(400, "Provide at least one rating")

    now = time.time()
    with closing(db()) as c, c:
        msg = c.execute(
            "SELECT id, conversation_id, model FROM messages WHERE id=? AND participant=? AND role='assistant'",
            (message_id, pid),
        ).fetchone()
        if not msg:
            raise HTTPException(404, "Message not found")

        existing = c.execute(
            "SELECT trust_score, source_trust, source_na FROM message_ratings WHERE message_id=?",
            (message_id,),
        ).fetchone()
        final_trust = b.trust_score if b.trust_score is not None else (existing["trust_score"] if existing else None)
        if b.source_na:
            final_source, final_na = None, True
        elif b.source_trust is not None:
            final_source, final_na = b.source_trust, False
        elif existing:
            final_source, final_na = existing["source_trust"], bool(existing["source_na"])
        else:
            final_source, final_na = None, False

        c.execute(
            """INSERT INTO message_ratings
                 (message_id, participant, conversation_id, model, trust_score, source_trust, source_na, prompted_by, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT (message_id) DO UPDATE SET
                 trust_score = EXCLUDED.trust_score,
                 source_trust = EXCLUDED.source_trust,
                 source_na = EXCLUDED.source_na,
                 updated_at = EXCLUDED.updated_at""",
            (
                message_id,
                pid,
                msg["conversation_id"],
                msg["model"],
                final_trust,
                final_source,
                final_na,
                b.prompted_by,
                now,
                now,
            ),
        )
    log_event(
        pid,
        "rate_message",
        msg["conversation_id"],
        json.dumps({"mid": message_id, "trust": final_trust, "source": "na" if final_na else final_source, "via": b.prompted_by}),
    )
    return {
        "ok": True,
        "message_id": message_id,
        "trust_score": final_trust,
        "source_trust": final_source,
        "source_na": final_na,
    }


class ParticipantBatch(BaseModel):
    codes: list[str]


@app.post("/admin/participants")
def import_participants(b: ParticipantBatch, request: Request, x_admin_token: str | None = Header(None)):
    """Load participant codes over HTTPS so the database can stay on the private network."""
    check_admin(x_admin_token, request)
    cleaned = {c.strip().lower() for c in b.codes if isinstance(c, str) and 0 < len(c.strip()) <= MAX_ID_LEN}
    if not cleaned:
        raise HTTPException(400, "No valid codes provided")
    now = time.time()
    with closing(db()) as c, c:
        for pid in cleaned:
            c.execute("INSERT OR IGNORE INTO participants(id, created_at) VALUES (?, ?)", (pid, now))
        total = c.execute("SELECT COUNT(*) FROM participants").fetchone()[0]
    return {"processed": len(cleaned), "total": total}


@app.get("/admin/participants.csv")
def export_participants(request: Request, x_admin_token: str | None = Header(None)):
    check_admin(x_admin_token, request)
    cols = ["id", "lang", "created_at", "consented_at", "last_login"]
    with closing(db()) as c:
        rows = c.execute(f"SELECT {', '.join(cols)} FROM participants ORDER BY created_at").fetchall()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    w.writerows(tuple(csv_safe(v) for v in r) for r in rows)
    return Response(
        buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="participants.csv"'},
    )


@app.get("/admin/export.csv")
def export(request: Request, x_admin_token: str | None = Header(None)):
    check_admin(x_admin_token, request)
    cols = [
        "id",
        "participant",
        "conversation_id",
        "model",
        "role",
        "content",
        "ts",
        "latency_ms",
        "trust_score",
        "source_trust",
        "source_na",
        "prompted_by",
        "rated_at",
    ]
    with closing(db()) as c:
        rows = c.execute(
            """SELECT m.id, m.participant, m.conversation_id, m.model, m.role, m.content, m.ts, m.latency_ms,
                      r.trust_score, r.source_trust, r.source_na, r.prompted_by, r.updated_at AS rated_at
                 FROM messages m
                 LEFT JOIN message_ratings r ON r.message_id = m.id
                ORDER BY m.id"""
        ).fetchall()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    w.writerows(tuple(csv_safe(v) for v in r) for r in rows)
    return Response(
        buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="messages.csv"'},
    )


@app.get("/admin/ratings.csv")
def export_ratings(request: Request, x_admin_token: str | None = Header(None)):
    check_admin(x_admin_token, request)
    cols = [
        "id",
        "message_id",
        "participant",
        "conversation_id",
        "model",
        "trust_score",
        "source_trust",
        "source_na",
        "prompted_by",
        "created_at",
        "updated_at",
    ]
    with closing(db()) as c:
        rows = c.execute(f"SELECT {', '.join(cols)} FROM message_ratings ORDER BY id").fetchall()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    w.writerows(tuple(csv_safe(v) for v in r) for r in rows)
    return Response(
        buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="ratings.csv"'},
    )


@app.get("/admin/events.csv")
def export_events(request: Request, x_admin_token: str | None = Header(None)):
    check_admin(x_admin_token, request)
    cols = ["id", "participant", "type", "conversation_id", "detail", "ts"]
    with closing(db()) as c:
        rows = c.execute(f"SELECT {', '.join(cols)} FROM events ORDER BY id").fetchall()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(cols)
    w.writerows(tuple(csv_safe(v) for v in r) for r in rows)
    return Response(
        buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="events.csv"'},
    )


app.mount("/", StaticFiles(directory="static", html=True), name="static")
