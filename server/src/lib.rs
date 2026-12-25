//! Serves the app, the topic packs and one shared progress log.
//!
//! Progress is an append-only list of answers. Every client keeps its own copy, sends what is
//! new and receives what it lacks. The client-made id makes a retry harmless.
use std::{collections::BTreeMap, path::{Path, PathBuf}, sync::{Arc, Mutex}, time::{SystemTime, UNIX_EPOCH}};

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, State},
    http::{HeaderValue, StatusCode, header},
    middleware::map_response,
    response::{Redirect, Response},
    routing::{get, post},
};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use tower_http::{
    compression::CompressionLayer,
    services::{ServeDir, ServeFile},
    set_header::SetResponseHeaderLayer,
};

const MAX_SEND: usize = 500;
const PAGE: i64 = 2000;

type Db = Arc<Mutex<Connection>>;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Answer {
    /// Made by the client.
    pub id: String,
    /// Milliseconds since 1970, client clock.
    pub at: i64,
    /// What was practised, `topic:concept`.
    pub c: String,
    /// Exercise kind.
    pub k: String,
    pub ok: bool,
}

#[derive(Deserialize)]
pub struct SyncIn {
    #[serde(default)]
    since: i64,
    #[serde(default)]
    events: Vec<Answer>,
}

#[derive(Serialize, Deserialize)]
pub struct SyncOut {
    pub last: i64,
    pub more: bool,
    pub events: Vec<Answer>,
}

fn word(s: &str, max: usize) -> bool {
    !s.is_empty() && s.len() <= max && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_:.".contains(&b))
}

fn valid(a: &Answer, now: i64) -> bool {
    const DAY: i64 = 86_400_000;
    word(&a.id, 40) && word(&a.c, 60) && word(&a.k, 20) && a.at > 1_600_000_000_000 && a.at < now + 2 * DAY
}

fn open(path: &Path) -> rusqlite::Result<Connection> {
    let db = Connection::open(path)?;
    db.pragma_update(None, "journal_mode", "WAL")?;
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS answers(
            n INTEGER PRIMARY KEY AUTOINCREMENT,
            id TEXT NOT NULL UNIQUE,
            at INTEGER NOT NULL,
            c TEXT NOT NULL,
            k TEXT NOT NULL,
            ok INTEGER NOT NULL) STRICT;",
    )?;
    Ok(db)
}

fn exchange(db: &mut Connection, req: &SyncIn) -> rusqlite::Result<SyncOut> {
    let tx = db.transaction()?;
    {
        let mut put = tx.prepare_cached("INSERT OR IGNORE INTO answers(id, at, c, k, ok) VALUES(?1, ?2, ?3, ?4, ?5)")?;
        for a in &req.events {
            put.execute(params![a.id, a.at, a.c, a.k, a.ok])?;
        }
    }
    let mut last = req.since.max(0);
    let mut events = Vec::new();
    {
        let mut q = tx.prepare_cached("SELECT n, id, at, c, k, ok FROM answers WHERE n > ?1 ORDER BY n LIMIT ?2")?;
        let mut rows = q.query(params![last, PAGE])?;
        while let Some(r) = rows.next()? {
            last = r.get(0)?;
            events.push(Answer { id: r.get(1)?, at: r.get(2)?, c: r.get(3)?, k: r.get(4)?, ok: r.get(5)? });
        }
    }
    let top: i64 = tx.query_row("SELECT COALESCE(MAX(n), 0) FROM answers", [], |r| r.get(0))?;
    tx.commit()?;
    // A client that knows more than the database (restored backup) starts again from zero.
    if req.since > top {
        return Ok(SyncOut { last: 0, more: true, events: vec![] });
    }
    Ok(SyncOut { last, more: last < top, events })
}

async fn sync(State(db): State<Db>, Json(req): Json<SyncIn>) -> Result<Json<SyncOut>, StatusCode> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64);
    if req.events.len() > MAX_SEND || !req.events.iter().all(|a| valid(a, now)) {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    tokio::task::spawn_blocking(move || {
        let mut db = db.lock().unwrap_or_else(|p| p.into_inner());
        exchange(&mut db, &req)
    })
    .await
    .ok()
    .and_then(|r| r.map_err(|e| eprintln!("sync failed: {e}")).ok())
    .map(Json)
    .ok_or(StatusCode::INTERNAL_SERVER_ERROR)
}

async fn health(State(db): State<Db>) -> StatusCode {
    let ok = tokio::task::spawn_blocking(move || {
        db.lock().is_ok_and(|d| d.query_row("SELECT 1", [], |r| r.get::<_, i64>(0)).is_ok())
    });
    if ok.await.unwrap_or(false) { StatusCode::OK } else { StatusCode::SERVICE_UNAVAILABLE }
}

fn cache(v: &'static str) -> SetResponseHeaderLayer<HeaderValue> {
    SetResponseHeaderLayer::overriding(header::CACHE_CONTROL, HeaderValue::from_static(v))
}

#[derive(Serialize)]
struct Entry {
    id: String,
    files: Vec<String>,
}

/// Topics are folders named `101`, `102`... (level, then topic) with a `data.json`. The same number in several packs is
/// one topic in parts. Read on every request, so adding a folder is all it takes.
fn index(packs: &[PathBuf]) -> Vec<Entry> {
    let mut all = BTreeMap::<String, Vec<String>>::new();
    for (n, pack) in packs.iter().enumerate() {
        for e in std::fs::read_dir(pack).into_iter().flatten().flatten() {
            let Ok(id) = e.file_name().into_string() else { continue };
            if id.len() == 3 && id.bytes().all(|b| b.is_ascii_digit()) && e.path().join("data.json").is_file() {
                all.entry(id.clone()).or_default().push(format!("{n}/{id}/data.json"));
            }
        }
    }
    // The first pack carries the title; an overlay without its public topic cannot be shown.
    all.into_iter().filter(|(_, f)| f[0].starts_with("0/")).map(|(id, files)| Entry { id, files }).collect()
}

async fn topics(State(packs): State<Arc<[PathBuf]>>) -> Result<Json<Vec<Entry>>, StatusCode> {
    tokio::task::spawn_blocking(move || Json(index(&packs))).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

/// File names carry a hash of what is inside. A miss must never be remembered.
async fn forever(mut r: Response) -> Response {
    let ok = r.status().is_success() || r.status() == StatusCode::NOT_MODIFIED;
    let v = if ok { "public, max-age=31536000, immutable" } else { "no-store" };
    r.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static(v));
    r
}

pub fn app(db: &Path, packs: &[PathBuf], web: &Path) -> Result<Router, Box<dyn std::error::Error>> {
    if let Some(dir) = db.parent().filter(|d| !d.as_os_str().is_empty()) {
        std::fs::create_dir_all(dir)?;
    }
    // One address for every recording, whichever pack holds it.
    let audio = packs.iter().rev().fold(Router::new(), |next, p| Router::new().fallback_service(ServeDir::new(p).fallback(next)));
    let audio = audio.layer(map_response(forever));
    let content = Router::new().route("/index.json", get(topics)).with_state(Arc::from(packs));
    let content = packs.iter().enumerate().fold(content, |r, (n, p)| r.nest_service(&format!("/{n}"), ServeDir::new(p))).layer(cache("no-cache"));
    let assets = Router::new().fallback_service(ServeDir::new(web.join("assets"))).layer(map_response(forever));
    let shell = Router::new()
        .fallback_service(ServeDir::new(web).fallback(ServeFile::new(web.join("index.html"))))
        .layer(cache("no-cache"));
    let head = |k: &'static str, v: &'static str| {
        SetResponseHeaderLayer::overriding(header::HeaderName::from_static(k), HeaderValue::from_static(v))
    };
    Ok(Router::new()
        .route("/api/health", get(health))
        // The service worker answers `/` from the device. This address always reaches the network, so a
        // sign-in page in front of the app gets its chance, and then comes back here.
        .route("/api/login", get(|| async { ([(header::CACHE_CONTROL, "no-store")], Redirect::to("/")) }))
        .route("/api/sync", post(sync).layer(DefaultBodyLimit::max(256 * 1024)))
        .with_state(Arc::new(Mutex::new(open(db)?)))
        .nest("/audio", audio)
        .nest("/content", content)
        .nest("/assets", assets)
        .fallback_service(shell)
        .layer(head("x-content-type-options", "nosniff"))
        .layer(head("x-robots-tag", "noindex, nofollow"))
        .layer(head("referrer-policy", "no-referrer"))
        .layer(head("permissions-policy", "microphone=(self), camera=(), geolocation=()"))
        .layer(head("content-security-policy", "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"))
        .layer(CompressionLayer::new()))
}
