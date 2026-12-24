// Desktop-Huelle (Plan v14 C8): zeigt das Spiel (game/dist, mit allen GLBs) in einem eigenen Fenster.
// Keine Zusatzrechte und keine Systemfunktionen; Speichern und Laden laufen wie im Browser (Download, Dateiauswahl,
// lokaler Speicher). Klasse/Team/Verbund sprechen per HTTPS mit dem eingetragenen Server.
//
// Plan v18 VR: Die WebView (WebView2 / WebKitGTK) kann kein WebXR. Der Befehl `vr_im_browser` startet darum einen
// kleinen Server NUR auf 127.0.0.1 (zufaelliger Port), der dieselben eingebetteten Dateien ausliefert, und oeffnet
// das Spiel im Standardbrowser (Chrome/Edge koennen WebXR mit SteamVR, Meta Link oder Windows Mixed Reality).
// localhost gilt als sichere Herkunft, WebXR ist dort erlaubt. Fremde Hostnamen werden abgewiesen (DNS-Rebinding).
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Mutex;
use tauri::{AppHandle, Runtime};

static VR_URL: Mutex<Option<String>> = Mutex::new(None);

fn antworten<R: Runtime>(app: &AppHandle<R>, host: &str, mut s: TcpStream) {
    let Ok(lesen) = s.try_clone() else { return };
    let mut r = BufReader::new(lesen);
    let mut zeile = String::new();
    if r.read_line(&mut zeile).is_err() {
        return;
    }
    let mut host_ok = false;
    loop {
        let mut h = String::new();
        match r.read_line(&mut h) {
            Ok(0) => break,
            Ok(_) if h.trim().is_empty() => break,
            Ok(_) => {
                if let Some((k, v)) = h.split_once(':') {
                    if k.eq_ignore_ascii_case("host") && v.trim() == host {
                        host_ok = true;
                    }
                }
            }
            Err(_) => return,
        }
    }
    let mut teile = zeile.split_whitespace();
    let methode = teile.next().unwrap_or("");
    let ziel = teile.next().unwrap_or("/");
    let pfad = ziel.split(['?', '#']).next().unwrap_or("/").to_string();
    let asset = if host_ok && (methode == "GET" || methode == "HEAD") && !pfad.contains("..") {
        app.asset_resolver().get(pfad)
    } else {
        None
    };
    let _ = match asset {
        Some(a) => {
            let kopf = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
                a.mime_type(),
                a.bytes().len()
            );
            s.write_all(kopf.as_bytes()).and_then(|_| if methode == "GET" { s.write_all(a.bytes()) } else { Ok(()) })
        }
        None => s.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"),
    };
    let _ = s.flush();
}

fn browser_oeffnen(url: &str) -> std::io::Result<()> {
    use std::process::Command;
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        Command::new("cmd").args(["/C", "start", "", url]).creation_flags(0x0800_0000).spawn()?;
    }
    #[cfg(target_os = "macos")]
    Command::new("open").arg(url).spawn()?;
    #[cfg(all(unix, not(target_os = "macos")))]
    Command::new("xdg-open").arg(url).spawn()?;
    Ok(())
}

/// Startet (einmal) den lokalen Server und oeffnet das Spiel im Browser. Rueckgabe: die Adresse.
/// «Spiel beenden» im Menue (STATUS 2026-12-16). Eigener Befehl statt Fenster-API: die App braucht dafuer keine Rechte.
#[tauri::command]
fn beenden(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn vr_im_browser(app: AppHandle) -> Result<String, String> {
    let mut g = VR_URL.lock().map_err(|e| e.to_string())?;
    let url = match g.as_ref() {
        Some(u) => u.clone(),
        None => {
            let l = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
            let port = l.local_addr().map_err(|e| e.to_string())?.port();
            let host = format!("127.0.0.1:{port}");
            std::thread::spawn(move || {
                for s in l.incoming().flatten() {
                    let (a, h) = (app.clone(), host.clone());
                    std::thread::spawn(move || antworten(&a, &h, s));
                }
            });
            let u = format!("http://127.0.0.1:{port}/?app=vr");
            *g = Some(u.clone());
            u
        }
    };
    browser_oeffnen(&url).map_err(|e| e.to_string())?;
    Ok(url)
}

/// 24.12. (User: nach dem Update zeigte die App weiter 2.2): Bis 2.3.0 meldete das Spiel auch in der App einen
/// Service Worker an. WebView2 leitet dessen Anfragen nicht an die eingebetteten Dateien weiter, darum lieferte er
/// immer die beim ersten Start gespeicherte Fassung aus - auch nach jedem neuen Installer. Vor dem Fenster wird
/// deshalb nur sein Ordner (Anmeldung + CacheStorage) geloescht; Einstellungen und Spielstaende (Local Storage,
/// IndexedDB) bleiben. Das Spiel meldet in der App keinen mehr an (game/src/offline.js).
#[cfg(target_os = "windows")]
fn alten_service_worker_entfernen() {
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        let dir = std::path::Path::new(&local)
            .join("ch.leyonet.dc")
            .join("EBWebView")
            .join("Default")
            .join("Service Worker");
        if dir.is_dir() {
            let _ = std::fs::remove_dir_all(&dir);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    alten_service_worker_entfernen();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![vr_im_browser, beenden])
        .run(tauri::generate_context!())
        .expect("leyoNET DC konnte nicht gestartet werden");
}
