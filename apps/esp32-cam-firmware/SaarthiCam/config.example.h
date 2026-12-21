#pragma once
/*
 * SaarthiCam settings for one unit.
 *
 * Copy this file to `config.h` in the same folder and fill it in. `config.h` is
 * git-ignored because it holds this unit's device secret.
 */

// --- Wi-Fi --------------------------------------------------------------------
// The phone hotspot in the car (2.4 GHz — the ESP32 has no 5 GHz radio).
#define SAARTHI_WIFI_SSID "your-hotspot-name"
#define SAARTHI_WIFI_PASSWORD "your-hotspot-password"

// --- Saarthi ------------------------------------------------------------------
// The API as this camera reaches it, ending in /api/v1.
//   Local:      "http://192.168.1.20:4000/api/v1"   your computer's address
//   Production: "https://vorldxsaarthi.com/api/v1"  also set SAARTHI_ROOT_CA
#define SAARTHI_API_URL "http://192.168.1.20:4000/api/v1"

// The video bridge (apps/video-bridge) as this camera reaches it.
//   Local:      "http://192.168.1.20:8890"
//   Production: "https://vorldxsaarthi.com/video-bridge"  also set SAARTHI_ROOT_CA
#define SAARTHI_BRIDGE_URL "http://192.168.1.20:8890"

// From Saarthi → Devices → Register device, hardware family "ESP32-CAM".
// Capitals, exactly as Saarthi shows it. The secret is shown once.
#define SAARTHI_DEVICE_ID "ESP32CAM-01"
#define SAARTHI_DEVICE_SECRET "paste-the-device-secret-here"

// The camera channel registered on this device in Saarthi.
#define SAARTHI_CAMERA_CHANNEL 1

// --- OBD adapter (Bluetooth Classic ELM327) ------------------------------------
// Bluetooth names to look for, comma separated. Matched ignoring case, spaces
// and dashes, so "OBDII" also matches "OBD II" and "obd-ii".
#define SAARTHI_OBD_NAMES "OBDII,OBD2"
#define SAARTHI_OBD_PIN "1234"

// Fuel, for working out litres per hour from air flow on cars that do not
// report fuel rate directly: 0 = petrol, 1 = diesel.
#define SAARTHI_FUEL_IS_DIESEL 0

// --- HTTPS (production) --------------------------------------------------------
// The PEM root certificate of the server's certificate authority. Required for
// any https:// address above; plain http:// needs nothing.
// #define SAARTHI_ROOT_CA "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----\n"
