// Desktop-Huelle (Plan v14 C8): zeigt das Spiel (game/dist, mit allen GLBs) in einem eigenen Fenster.
// Keine Zusatzrechte und keine Systemfunktionen; Speichern und Laden laufen wie im Browser (Download, Dateiauswahl,
// lokaler Speicher). Klasse/Team/Verbund sprechen per HTTPS mit dem eingetragenen Server.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("leyoNET DC konnte nicht gestartet werden");
}
