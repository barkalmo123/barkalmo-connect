// TEMPORARY DIAGNOSTIC BUILD:
// Keep the Windows console visible so native startup errors are not hidden.
// Restore the windows_subsystem attribute after the launch failure is identified.

fn main() {
    eprintln!("Barkalmo Connect: entering native Tauri startup...");
    barkalmo_connect_lib::run();
    eprintln!("Barkalmo Connect: native Tauri startup returned.");
}
