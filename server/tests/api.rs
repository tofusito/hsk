use axum::{Router, body::Body, http::{Request, StatusCode}};
use http_body_util::BodyExt;
use hsk::{Answer, SyncOut, app};
use std::{fs, path::PathBuf};
use tower::ServiceExt;

fn setup(name: &str) -> (Router, PathBuf) {
    let d = std::env::temp_dir().join(format!("hsk-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    for p in ["pub/101/audio", "pub/102", "pub/art", "own/101/audio", "own/109", "web/assets"] {
        fs::create_dir_all(d.join(p)).unwrap();
    }
    fs::write(d.join("web/index.html"), "shell").unwrap();
    fs::write(d.join("secret.txt"), "secret").unwrap();
    for f in ["pub/101/data.json", "own/101/data.json", "own/109/data.json", "pub/101/audio/a.mp3", "own/101/audio/b.mp3"] {
        fs::write(d.join(f), f).unwrap();
    }
    (app(&d.join("x.db"), &[d.join("pub"), d.join("own"), d.join("missing")], &d.join("web")).unwrap(), d)
}

fn ev(id: &str) -> Answer {
    Answer { id: id.into(), at: 1_780_000_000_000, c: "101:ni".into(), k: "choose".into(), ok: true }
}

async fn call(app: &Router, body: serde_json::Value) -> (StatusCode, Option<SyncOut>) {
    let r = Request::post("/api/sync").header("content-type", "application/json").body(Body::from(body.to_string())).unwrap();
    let r = app.clone().oneshot(r).await.unwrap();
    let s = r.status();
    (s, serde_json::from_slice(&r.into_body().collect().await.unwrap().to_bytes()).ok())
}

async fn text(app: &Router, path: &str) -> String {
    let r = app.clone().oneshot(Request::get(path).body(Body::empty()).unwrap()).await.unwrap();
    String::from_utf8(r.into_body().collect().await.unwrap().to_bytes().to_vec()).unwrap()
}

#[tokio::test]
async fn two_devices_share_and_retries_do_not_duplicate() {
    let (app, _) = setup("share");
    let phone = serde_json::json!({"since": 0, "events": [ev("a"), ev("b")]});
    call(&app, phone.clone()).await;
    let again = call(&app, phone).await.1.unwrap();
    assert_eq!(again.events.len(), 2);
    let tablet = call(&app, serde_json::json!({"since": 0, "events": [ev("c")]})).await.1.unwrap();
    assert_eq!(tablet.events.iter().map(|e| e.id.as_str()).collect::<Vec<_>>(), ["a", "b", "c"]);
    let phone = call(&app, serde_json::json!({"since": again.last})).await.1.unwrap();
    assert_eq!(phone.events, [ev("c")]);
    assert!(!phone.more);
}

#[tokio::test]
async fn a_restored_database_makes_the_client_start_again() {
    let (app, _) = setup("restore");
    let r = call(&app, serde_json::json!({"since": 99, "events": [ev("a")]})).await.1.unwrap();
    assert!(r.more && r.last == 0);
}

#[tokio::test]
async fn bad_input_is_rejected_whole() {
    let (app, _) = setup("bad");
    let mut e = ev("x");
    e.c = "<script>".into();
    assert_eq!(call(&app, serde_json::json!({"events": [ev("ok"), e]})).await.0, StatusCode::UNPROCESSABLE_ENTITY);
    let many: Vec<_> = (0..501).map(|i| ev(&i.to_string())).collect();
    assert_eq!(call(&app, serde_json::json!({"events": many})).await.0, StatusCode::UNPROCESSABLE_ENTITY);
    let huge = serde_json::json!({"events": [], "pad": "x".repeat(300_000)});
    assert_eq!(call(&app, huge).await.0, StatusCode::PAYLOAD_TOO_LARGE);
    assert!(call(&app, serde_json::json!({})).await.1.unwrap().events.is_empty());
}

#[tokio::test]
async fn a_new_folder_is_a_new_topic_and_packs_add_up() {
    let (app, d) = setup("packs");
    assert_eq!(text(&app, "/content/index.json").await, r#"[{"id":"101","files":["0/101/data.json","1/101/data.json"]}]"#);
    fs::write(d.join("pub/102/data.json"), "two").unwrap();
    assert!(text(&app, "/content/index.json").await.contains(r#"{"id":"102","files":["0/102/data.json"]}"#));
    assert_eq!(text(&app, "/content/1/101/data.json").await, "own/101/data.json");
    assert_eq!(text(&app, "/audio/101/audio/a.mp3").await, "pub/101/audio/a.mp3");
    assert_eq!(text(&app, "/audio/101/audio/b.mp3").await, "own/101/audio/b.mp3");
}

#[tokio::test]
async fn only_the_packs_are_reachable_and_a_miss_is_not_cached() {
    let (app, _) = setup("reach");
    for p in ["/secret.txt", "/content/../secret.txt", "/content/0/..%2f..%2fsecret.txt", "/audio/%2e%2e/secret.txt", "/audio/..%2fsecret.txt"] {
        assert_ne!(text(&app, p).await, "secret", "{p}");
    }
    let get = async |p: &str| app.clone().oneshot(Request::get(p).body(Body::empty()).unwrap()).await.unwrap();
    let miss = get("/audio/101/audio/none.mp3").await;
    assert_eq!((miss.status(), &miss.headers()["cache-control"]), (StatusCode::NOT_FOUND, &"no-store".parse().unwrap()));
    assert!(get("/audio/101/audio/b.mp3").await.headers()["cache-control"].to_str().unwrap().contains("immutable"));
    let login = get("/api/login").await;
    assert_eq!((login.status(), &login.headers()["location"]), (StatusCode::SEE_OTHER, &"/".parse().unwrap()));
    assert_eq!(text(&app, "/any/screen").await, "shell");
}
