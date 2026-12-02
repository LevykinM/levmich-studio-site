"""Persistent anonymous case reactions, behind the studio HTTPS reverse proxy."""
import hashlib
import json
import os
import re
import sqlite3
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

SLUGS = ('limo', 'chess', 'three', 'wedding', 'front', 'lyutik', 'azim')
ORIGINS = {'https://levmich.studio', 'https://www.levmich.studio'}
DATABASE = Path(os.environ.get('STATE_DIRECTORY', '.')) / 'case-likes.sqlite3'


@contextmanager
def connect():
    db = sqlite3.connect(DATABASE, timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    try:
        yield db
    finally:
        db.close()


def initialize():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.execute('PRAGMA journal_mode=WAL')
        db.execute('CREATE TABLE IF NOT EXISTS cases (slug TEXT PRIMARY KEY, baseline INTEGER NOT NULL DEFAULT 0 CHECK (baseline >= 0))')
        db.execute('CREATE TABLE IF NOT EXISTS votes (slug TEXT NOT NULL REFERENCES cases(slug), visitor TEXT NOT NULL, PRIMARY KEY(slug, visitor))')
        seed = json.loads(Path(__file__).with_name('initial-counts.json').read_text())
        db.executemany('INSERT OR IGNORE INTO cases(slug, baseline) VALUES (?, ?)', [(s, seed[s]) for s in SLUGS])


def visitor_key(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9_-]{8,128}', value):
        raise ValueError('invalid_visitor')
    return hashlib.sha256(value.encode()).hexdigest()


def counts(db, visitor=None):
    return [dict(row) for row in db.execute('''
        SELECT c.slug AS case_slug,
               c.baseline + (SELECT COUNT(*) FROM votes v WHERE v.slug = c.slug) AS likes_count,
               EXISTS(SELECT 1 FROM votes v WHERE v.slug = c.slug AND v.visitor = ?) AS did_like
        FROM cases c ORDER BY c.slug
    ''', (visitor,))]


def set_like(slug, visitor, liked):
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        try:
            if liked:
                db.execute('INSERT OR IGNORE INTO votes(slug, visitor) VALUES (?, ?)', (slug, visitor))
            else:
                db.execute('DELETE FROM votes WHERE slug = ? AND visitor = ?', (slug, visitor))
            row = next(row for row in counts(db, visitor) if row['case_slug'] == slug)
            db.commit()
        except Exception:
            db.rollback()
            raise
    row['did_like'] = bool(row['did_like'])
    return row


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, format, *args):
        # Avoid persisting anonymous visitor identifiers from query strings.
        pass

    def reply(self, status, payload=None):
        body = json.dumps(payload).encode() if payload is not None else b''
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Vary', 'Origin')
        self.send_header('Content-Length', str(len(body)))
        origin = self.headers.get('Origin')
        if origin in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Max-Age', '86400')
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        if urlsplit(self.path).path != '/case-likes':
            self.reply(404, {'error': 'not_found'})
            return False
        if self.headers.get('Origin') not in ORIGINS:
            self.reply(403, {'error': 'origin_not_allowed'})
            return False
        return True

    def do_OPTIONS(self):
        if self.allowed():
            self.reply(204)

    def do_GET(self):
        if not self.allowed():
            return
        try:
            value = parse_qs(urlsplit(self.path).query).get('visitor_hash', [None])[0]
            visitor = visitor_key(value) if value else None
            with connect() as db:
                rows = counts(db, visitor)
            for row in rows:
                row['did_like'] = bool(row['did_like'])
            self.reply(200, rows)
        except ValueError:
            self.reply(400, {'error': 'invalid_visitor'})
        except sqlite3.Error:
            self.reply(503, {'error': 'storage_unavailable'})

    def do_POST(self):
        self.connection.settimeout(10)
        if not self.allowed():
            self.close_connection = True
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 2048:
                self.close_connection = True
                self.reply(413, {'error': 'invalid_body_size'})
                return
            if self.headers.get_content_type() != 'application/json':
                self.close_connection = True
                self.reply(415, {'error': 'invalid_content_type'})
                return
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError()
            slug, liked = payload.get('case_slug'), payload.get('liked')
            if slug not in SLUGS or not isinstance(liked, bool):
                raise ValueError()
            visitor = visitor_key(payload.get('visitor_hash'))
            self.reply(200, set_like(slug, visitor, liked))
        except (ValueError, TypeError):
            self.reply(400, {'error': 'invalid_request'})
        except sqlite3.Error:
            self.reply(503, {'error': 'storage_unavailable'})


if __name__ == '__main__':
    initialize()
    ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('LIKES_HTTP_PORT', '4182'))), Handler).serve_forever()
