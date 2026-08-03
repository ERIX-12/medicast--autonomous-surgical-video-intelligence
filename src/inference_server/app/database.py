"""Database layer for the MediCast inference server.

Uses asyncpg for connection pooling when PostgreSQL (DATABASE_URL) is set,
and provides a persistent file-backed JSON store fallback when PostgreSQL is not configured.
"""

from __future__ import annotations

import datetime
import json
import os
from typing import Any, Optional

import importlib

try:
    asyncpg: Any = importlib.import_module("asyncpg")
except ImportError:
    asyncpg = None


# ─── Connection Pool & Fallback Storage ──────────────────────────────────────

_pool: Optional[asyncpg.Pool] = None

# Disk-backed JSON storage path for local/edge operation when Postgres is absent
_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
_HISTORY_FILE = os.path.join(_DATA_DIR, "medicast_history.json")

_local_data: dict[str, Any] = {
    "users": {},
    "sessions": {},
    "frame_analyses": {},
    "black_boxes": {},
    "clinical_reports": {},
}


def _ensure_local_loaded() -> None:
    """Load persistent history from JSON file if available."""
    global _local_data
    os.makedirs(_DATA_DIR, exist_ok=True)
    if os.path.exists(_HISTORY_FILE):
        try:
            with open(_HISTORY_FILE, "r", encoding="utf-8") as f:
                _local_data = json.load(f)
        except Exception:
            pass


def _save_local_data() -> None:
    """Save persistent history to JSON file."""
    os.makedirs(_DATA_DIR, exist_ok=True)
    try:
        with open(_HISTORY_FILE, "w", encoding="utf-8") as f:
            json.dump(_local_data, f, indent=2)
    except Exception as e:
        print(f"[DB Local Store] Failed to save history: {e}")


# Initialize local data on module import
_ensure_local_loaded()


async def get_db_pool() -> Optional[asyncpg.Pool]:
    """Get or create the asyncpg connection pool.

    Returns None if asyncpg is not available or DATABASE_URL is not set.
    """
    global _pool

    if _pool is not None:
        return _pool

    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        return None

    if asyncpg is None:
        return None

    try:
        _pool = await asyncpg.create_pool(
            dsn=database_url,
            min_size=2,
            max_size=10,
            command_timeout=30,
        )
        return _pool
    except Exception:
        return None


async def close_db_pool() -> None:
    """Close the database connection pool."""
    global _pool
    if _pool is not None:
        try:
            await _pool.close()
        except Exception:
            pass
        _pool = None


# ─── Schema Setup ────────────────────────────────────────────────────────────

CREATE_TABLES_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY,
    procedure_type TEXT NOT NULL,
    video_url TEXT,
    status TEXT NOT NULL DEFAULT 'created',
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS frame_analyses (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    frame_index INTEGER NOT NULL,
    timestamp_sec DOUBLE PRECISION NOT NULL,
    agent_results JSONB NOT NULL,
    arbiter_verdict JSONB NOT NULL,
    escalation_level TEXT NOT NULL DEFAULT 'NONE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clinical_reports (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    report_data JSONB NOT NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS black_boxes (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    frame_index INTEGER NOT NULL,
    hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_frame_analyses_session ON frame_analyses(session_id);
CREATE INDEX IF NOT EXISTS idx_frame_analyses_escalation ON frame_analyses(escalation_level);
CREATE INDEX IF NOT EXISTS idx_black_boxes_session ON black_boxes(session_id);
"""


async def initialize_database() -> None:
    """Create database tables if PostgreSQL is used."""
    pool = await get_db_pool()
    if pool is None:
        _ensure_local_loaded()
        return

    try:
        async with pool.acquire() as conn:
            await conn.execute(CREATE_TABLES_SQL)
    except Exception:
        pass


# ─── User Operations ─────────────────────────────────────────────────────────

async def create_user(user_id: str, email: str, password_hash: str) -> bool:
    """Create a new user account."""
    pool = await get_db_pool()
    if pool is None:
        _local_data["users"][user_id] = {
            "id": user_id,
            "email": email,
            "password_hash": password_hash,
            "created_at": datetime.datetime.utcnow().isoformat(),
        }
        _save_local_data()
        return True

    async with pool.acquire() as conn:
        try:
            await conn.execute(
                "INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)",
                user_id, email, password_hash,
            )
            return True
        except Exception:
            return False


async def get_user_by_email(email: str) -> Optional[dict[str, Any]]:
    """Get a user by email address."""
    pool = await get_db_pool()
    if pool is None:
        for u in _local_data["users"].values():
            if u["email"] == email:
                return {
                    "id": u["id"],
                    "email": u["email"],
                    "password_hash": u["password_hash"],
                }
        return None

    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, email, password_hash FROM users WHERE email = $1",
            email,
        )
        if row is None:
            return None

        return {
            "id": str(row["id"]),
            "email": row["email"],
            "password_hash": row["password_hash"],
        }


async def get_user_by_id(user_id: str) -> Optional[dict[str, Any]]:
    """Get a user by ID."""
    pool = await get_db_pool()
    if pool is None:
        u = _local_data["users"].get(user_id)
        if u:
            return {"id": u["id"], "email": u["email"]}
        return None

    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, email FROM users WHERE id = $1",
            user_id,
        )
        if row is None:
            return None

        return {
            "id": str(row["id"]),
            "email": row["email"],
        }


# ─── Session Operations ─────────────────────────────────────────────────────

async def create_session(
    session_id: str,
    procedure_type: str,
    video_url: Optional[str] = None,
    user_id: Optional[str] = None,
) -> dict[str, Any]:
    """Create a new analysis session."""
    now_iso = datetime.datetime.utcnow().isoformat()
    pool = await get_db_pool()

    if pool is None:
        session_obj = {
            "id": session_id,
            "procedure_type": procedure_type,
            "video_url": video_url,
            "status": "created",
            "user_id": user_id,
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        _local_data["sessions"][session_id] = session_obj
        if session_id not in _local_data["frame_analyses"]:
            _local_data["frame_analyses"][session_id] = []
        _save_local_data()

        return {
            "id": session_id,
            "procedureType": procedure_type,
            "videoUrl": video_url,
            "status": "created",
            "createdAt": now_iso,
        }

    async with pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO sessions (id, procedure_type, video_url, status, user_id) VALUES ($1, $2, $3, 'created', $4) ON CONFLICT (id) DO NOTHING",
            session_id, procedure_type, video_url, user_id,
        )

    return {
        "id": session_id,
        "procedureType": procedure_type,
        "videoUrl": video_url,
        "status": "created",
        "createdAt": now_iso,
    }


async def get_session(session_id: str) -> Optional[dict[str, Any]]:
    """Get session details by ID."""
    pool = await get_db_pool()
    if pool is None:
        s = _local_data["sessions"].get(session_id)
        if not s:
            return None
        return {
            "id": s["id"],
            "procedureType": s["procedure_type"],
            "videoUrl": s.get("video_url"),
            "status": s["status"],
            "createdAt": s["created_at"],
        }

    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, procedure_type, video_url, status, created_at FROM sessions WHERE id = $1",
            session_id,
        )
        if row is None:
            return None

        return {
            "id": str(row["id"]),
            "procedureType": row["procedure_type"],
            "videoUrl": row.get("video_url"),
            "status": row["status"],
            "createdAt": row["created_at"].isoformat(),
        }


async def update_session_status(session_id: str, status: str) -> bool:
    """Update session status (created, analyzing, completed, failed)."""
    now_iso = datetime.datetime.utcnow().isoformat()
    pool = await get_db_pool()

    if pool is None:
        s = _local_data["sessions"].get(session_id)
        if not s:
            return False
        s["status"] = status
        s["updated_at"] = now_iso
        _save_local_data()
        return True

    async with pool.acquire() as conn:
        result = await conn.execute(
            "UPDATE sessions SET status = $1, updated_at = NOW() WHERE id = $2",
            status, session_id,
        )
        return result != "UPDATE 0"


async def list_sessions(
    user_id: Optional[str] = None,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """List sessions, optionally filtered by user_id. Ordered by created_at DESC."""
    pool = await get_db_pool()
    if pool is None:
        all_sessions = list(_local_data["sessions"].values())
        if user_id:
            all_sessions = [s for s in all_sessions if s.get("user_id") == user_id]

        all_sessions.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        all_sessions = all_sessions[:limit]

        results = []
        for s in all_sessions:
            s_id = s["id"]
            analyses = _local_data["frame_analyses"].get(s_id, [])
            frame_count = len(analyses)
            escalation_count = sum(1 for a in analyses if a.get("escalation_level") and a["escalation_level"] != "NONE")
            quality_scores = [
                a["arbiter_verdict"]["qualityScore"]
                for a in analyses
                if "arbiter_verdict" in a and a["arbiter_verdict"].get("qualityScore") is not None
            ]
            avg_quality = round(sum(quality_scores) / len(quality_scores), 1) if quality_scores else 0

            results.append({
                "id": s_id,
                "procedureType": s.get("procedure_type", "General Surgery"),
                "status": s.get("status", "completed"),
                "videoUrl": s.get("video_url"),
                "createdAt": s.get("created_at", datetime.datetime.utcnow().isoformat()),
                "frameCount": frame_count,
                "escalationCount": escalation_count,
                "avgQuality": avg_quality,
            })
        return results

    async with pool.acquire() as conn:
        if user_id:
            rows = await conn.fetch(
                """SELECT s.id, s.procedure_type, s.status, s.video_url, s.created_at,
                          COUNT(fa.id) AS frame_count,
                          COUNT(fa.id) FILTER (WHERE fa.escalation_level != 'NONE') AS escalation_count
                   FROM sessions s
                   LEFT JOIN frame_analyses fa ON fa.session_id = s.id
                   WHERE s.user_id = $1
                   GROUP BY s.id
                   ORDER BY s.created_at DESC
                   LIMIT $2""",
                user_id, limit,
            )
        else:
            rows = await conn.fetch(
                """SELECT s.id, s.procedure_type, s.status, s.video_url, s.created_at,
                          COUNT(fa.id) AS frame_count,
                          COUNT(fa.id) FILTER (WHERE fa.escalation_level != 'NONE') AS escalation_count
                   FROM sessions s
                   LEFT JOIN frame_analyses fa ON fa.session_id = s.id
                   GROUP BY s.id
                   ORDER BY s.created_at DESC
                   LIMIT $1""",
                limit,
            )

        results = []
        for row in rows:
            quality_scores = []
            if row["frame_count"] and row["frame_count"] > 0:
                fa_rows = await conn.fetch(
                    "SELECT arbiter_verdict FROM frame_analyses WHERE session_id = $1",
                    row["id"],
                )
                for fa in fa_rows:
                    verdict = json.loads(fa["arbiter_verdict"])
                    if verdict.get("qualityScore") is not None:
                        quality_scores.append(verdict["qualityScore"])

            avg_quality = round(sum(quality_scores) / len(quality_scores), 1) if quality_scores else 0

            results.append({
                "id": str(row["id"]),
                "procedureType": row["procedure_type"],
                "status": row["status"],
                "videoUrl": row.get("video_url"),
                "createdAt": row["created_at"].isoformat(),
                "frameCount": row["frame_count"] or 0,
                "escalationCount": row["escalation_count"] or 0,
                "avgQuality": avg_quality,
            })

        return results


async def delete_session(session_id: str) -> bool:
    """Delete a session and all associated data."""
    pool = await get_db_pool()
    if pool is None:
        if session_id in _local_data["sessions"]:
            del _local_data["sessions"][session_id]
            _local_data["frame_analyses"].pop(session_id, None)
            _local_data["black_boxes"].pop(session_id, None)
            _local_data["clinical_reports"].pop(session_id, None)
            _save_local_data()
            return True
        return False

    async with pool.acquire() as conn:
        result = await conn.execute(
            "DELETE FROM sessions WHERE id = $1",
            session_id,
        )
        return result != "DELETE 0"


# ─── Frame Analysis Operations ──────────────────────────────────────────────

async def insert_frame_analysis(
    analysis_id: str,
    session_id: str,
    frame_index: int,
    timestamp_sec: float,
    agent_results: list[dict[str, Any]],
    arbiter_verdict: dict[str, Any],
    escalation_level: str,
) -> bool:
    """Insert a frame analysis record."""
    pool = await get_db_pool()
    now_iso = datetime.datetime.utcnow().isoformat()

    if pool is None:
        if session_id not in _local_data["sessions"]:
            _local_data["sessions"][session_id] = {
                "id": session_id,
                "procedure_type": "General Surgery",
                "video_url": None,
                "status": "analyzing",
                "created_at": now_iso,
                "updated_at": now_iso,
            }

        if session_id not in _local_data["frame_analyses"]:
            _local_data["frame_analyses"][session_id] = []

        _local_data["frame_analyses"][session_id].append({
            "id": analysis_id,
            "session_id": session_id,
            "frame_index": frame_index,
            "timestamp_sec": timestamp_sec,
            "agent_results": agent_results,
            "arbiter_verdict": arbiter_verdict,
            "escalation_level": escalation_level,
            "created_at": now_iso,
        })
        _save_local_data()
        return True

    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO frame_analyses
                (id, session_id, frame_index, timestamp_sec, agent_results, arbiter_verdict, escalation_level)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
            """,
            analysis_id,
            session_id,
            frame_index,
            timestamp_sec,
            json.dumps(agent_results),
            json.dumps(arbiter_verdict),
            escalation_level,
        )
        return True


async def get_frame_analyses(session_id: str) -> list[dict[str, Any]]:
    """Get all frame analyses for a session."""
    pool = await get_db_pool()
    if pool is None:
        analyses = _local_data["frame_analyses"].get(session_id, [])
        analyses_sorted = sorted(analyses, key=lambda x: x.get("frame_index", 0))
        return [
            {
                "id": a["id"],
                "sessionId": a["session_id"],
                "frameIndex": a["frame_index"],
                "timestampSec": a["timestamp_sec"],
                "agentResults": a["agent_results"],
                "arbiterVerdict": a["arbiter_verdict"],
                "escalationLevel": a["escalation_level"],
                "createdAt": a.get("created_at", datetime.datetime.utcnow().isoformat()),
            }
            for a in analyses_sorted
        ]

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT * FROM frame_analyses WHERE session_id = $1 ORDER BY frame_index ASC",
            session_id,
        )
        return [
            {
                "id": str(row["id"]),
                "sessionId": str(row["session_id"]),
                "frameIndex": row["frame_index"],
                "timestampSec": row["timestamp_sec"],
                "agentResults": json.loads(row["agent_results"]),
                "arbiterVerdict": json.loads(row["arbiter_verdict"]),
                "escalationLevel": row["escalation_level"],
                "createdAt": row["created_at"].isoformat(),
            }
            for row in rows
        ]


# ─── Black Box Operations ───────────────────────────────────────────────────

async def insert_black_box_entry(
    entry_id: str,
    session_id: str,
    frame_index: int,
    hash_value: str,
) -> bool:
    """Insert a black-box integrity hash entry."""
    pool = await get_db_pool()
    now_iso = datetime.datetime.utcnow().isoformat()

    if pool is None:
        if session_id not in _local_data["black_boxes"]:
            _local_data["black_boxes"][session_id] = []
        _local_data["black_boxes"][session_id].append({
            "id": entry_id,
            "session_id": session_id,
            "frame_index": frame_index,
            "hash": hash_value,
            "created_at": now_iso,
        })
        _save_local_data()
        return True

    async with pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO black_boxes (id, session_id, frame_index, hash) VALUES ($1, $2, $3, $4)",
            entry_id, session_id, frame_index, hash_value,
        )
        return True


async def get_black_box_entries(session_id: str) -> list[dict[str, Any]]:
    """Get all black-box entries for a session."""
    pool = await get_db_pool()
    if pool is None:
        entries = _local_data["black_boxes"].get(session_id, [])
        return [
            {
                "id": e["id"],
                "sessionId": e["session_id"],
                "frameIndex": e["frame_index"],
                "hash": e["hash"],
                "createdAt": e.get("created_at", datetime.datetime.utcnow().isoformat()),
            }
            for e in sorted(entries, key=lambda x: x.get("frame_index", 0))
        ]

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT id, session_id, frame_index, hash, created_at FROM black_boxes WHERE session_id = $1 ORDER BY frame_index ASC",
            session_id,
        )
        return [
            {
                "id": str(row["id"]),
                "sessionId": str(row["session_id"]),
                "frameIndex": row["frame_index"],
                "hash": row["hash"],
                "createdAt": row["created_at"].isoformat(),
            }
            for row in rows
        ]


# ─── Report Operations ──────────────────────────────────────────────────────

async def save_clinical_report(
    report_id: str,
    session_id: str,
    report_data: dict[str, Any],
) -> bool:
    """Save a compiled clinical report."""
    pool = await get_db_pool()
    now_iso = datetime.datetime.utcnow().isoformat()

    if pool is None:
        _local_data["clinical_reports"][session_id] = {
            "id": report_id,
            "session_id": session_id,
            "report_data": report_data,
            "generated_at": now_iso,
        }
        _save_local_data()
        return True

    async with pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO clinical_reports (id, session_id, report_data) VALUES ($1, $2, $3::jsonb)",
            report_id, session_id, json.dumps(report_data),
        )
        return True


async def get_clinical_report(session_id: str) -> Optional[dict[str, Any]]:
    """Get the clinical report for a session."""
    pool = await get_db_pool()
    if pool is None:
        r = _local_data["clinical_reports"].get(session_id)
        if not r:
            return None
        return {
            "id": r["id"],
            "sessionId": r["session_id"],
            "reportData": r["report_data"],
            "generatedAt": r.get("generated_at", datetime.datetime.utcnow().isoformat()),
        }

    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, session_id, report_data, generated_at FROM clinical_reports WHERE session_id = $1 ORDER BY generated_at DESC LIMIT 1",
            session_id,
        )
        if row is None:
            return None

        return {
            "id": str(row["id"]),
            "sessionId": str(row["session_id"]),
            "reportData": json.loads(row["report_data"]),
            "generatedAt": row["generated_at"].isoformat(),
        }