"""Load allowed login codes/emails from a survey export.

Usage:
  Local SQLite or direct DATABASE_URL:
    python import_codes.py survey_export.csv COLUMN_NAME

  Remote web app (keeps the database private, uploads over HTTPS with ADMIN_TOKEN):
    ADMIN_TOKEN=... python import_codes.py survey_export.csv COLUMN_NAME https://YOUR-APP-URL

Safe to run repeatedly; existing participants are kept.
"""
import csv
import json
import os
import sys
import time
import urllib.request
from contextlib import closing

path, col = sys.argv[1], sys.argv[2]
remote_url = sys.argv[3].rstrip("/") if len(sys.argv) > 3 else None

with open(path, encoding="utf-8-sig") as f:
    ids = sorted({r[col].strip().lower() for r in csv.DictReader(f) if r[col].strip()})

if remote_url:
    token = os.environ["ADMIN_TOKEN"]
    req = urllib.request.Request(
        f"{remote_url}/admin/participants",
        data=json.dumps({"codes": ids}).encode(),
        headers={"Content-Type": "application/json", "x-admin-token": token},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        res = json.load(r)
    print(res["processed"], "identifiers processed;", res["total"], "participants in total")
else:
    from db import db, init_db

    init_db()
    with closing(db()) as c, c:
        for i in ids:
            c.execute("INSERT OR IGNORE INTO participants(id, created_at) VALUES (?, ?)", (i, time.time()))
        total = c.execute("SELECT COUNT(*) FROM participants").fetchone()[0]
    print(len(ids), "identifiers processed;", total, "participants in total")
