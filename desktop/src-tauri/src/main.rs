// Kein zusaetzliches Konsolenfenster unter Windows (Release)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    leyonet_dc_lib::run();
}
