use std::{env, net::SocketAddr, path::PathBuf};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // `hsk1 health` is the container health check: no curl needed in the image.
    let addr: SocketAddr = env::var("HSK_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".into()).parse()?;
    if env::args().nth(1).as_deref() == Some("health") {
        std::net::TcpStream::connect(("127.0.0.1", addr.port()))?;
        return Ok(());
    }
    let dir = |k: &str, d: &str| PathBuf::from(env::var(k).unwrap_or_else(|_| d.into()));
    let packs: Vec<_> = env::split_paths(&env::var_os("HSK_PACKS").unwrap_or_else(|| "content".into())).collect();
    let app = hsk1::app(&dir("HSK_DB", "data/hsk1.db"), &packs, &dir("HSK_WEB", "web/dist"))?;
    let listener = tokio::net::TcpListener::bind(addr).await?;
    println!("listening on {addr}");
    axum::serve(listener, app).with_graceful_shutdown(stop()).await?;
    Ok(())
}

async fn stop() {
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).expect("signal handler");
    tokio::select! { _ = term.recv() => {}, _ = tokio::signal::ctrl_c() => {} }
}
