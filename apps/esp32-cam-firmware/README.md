# SaarthiCam — ESP32-CAM firmware

Turns an AI Thinker ESP32-CAM into a Saarthi in-cab unit:

| What        | Where it goes                                                                           |
| ----------- | --------------------------------------------------------------------------------------- |
| Live video  | JPEG frames → video bridge (`apps/video-bridge`) → H.264 over WHIP → MediaMTX → live view |
| Engine data | Car's Bluetooth OBD adapter (ELM327) → ESP32 → `POST /device-gateway/telemetry`          |
| Position    | **Not from this unit.** The driver's phone keeps reporting GPS through the Saarthi app.  |

Saarthi knows the unit as hardware family **ESP32-CAM**. That family takes the vehicle's
_camera_ slot, never the position slot, so fitting it does not demote the driver's phone
or stop its GPS from being recorded.

## What you need

- AI Thinker ESP32-CAM (with PSRAM) on a USB programmer board.
- A Bluetooth **Classic** ELM327 OBD adapter (the common "OBDII" / "OBD2" ones, PIN 1234).
  BLE-only adapters are not supported.
- A steady 5 V supply in the car (2 A). Brown-outs while Wi-Fi and Bluetooth both
  transmit show up as random resets.
- Arduino IDE 2 with the **esp32** core (tested on 4.0.0). Board: **AI Thinker ESP32-CAM**.

## 1. Server side (once)

From the repository root:

```bash
npm run db:deploy                              # adds the ESP32_CAM hardware family
docker compose --profile video up -d --build   # MediaMTX + the video bridge
npm run dev                                    # API + dashboard
```

`.env` needs `VIDEO_PROVIDER=device`, `VIDEO_GATEWAY_URL` and `VIDEO_GATEWAY_SECRET`
(see `.env.example`, section _Video_). Restart the API after changing them.

## 2. Register the unit in Saarthi (platform admin)

1. **Devices → Register device**: hardware family **ESP32-CAM (camera + Bluetooth OBD)**,
   identifier such as `ESP32CAM-01`. Saarthi creates its road-facing camera (channel 1)
   with it.
2. Copy the **device secret**. It is shown once.
3. **Assign** the device to the vehicle. Until it is assigned, Saarthi refuses its data.

## 3. Configure and flash

1. Copy `SaarthiCam/config.example.h` to `SaarthiCam/config.h` (git-ignored).
2. Fill in the Wi-Fi network, the API and bridge addresses, the identifier and the secret.
3. Open `SaarthiCam/SaarthiCam.ino`, select **AI Thinker ESP32-CAM**, upload.
4. Open the Serial Monitor at **115200** baud.

The camera must be able to reach the API (port 4000) and the bridge (port 8890):

- **Local testing:** the ESP32 and the computer running Saarthi on the same network,
  with the computer's address in `config.h`. A phone hotspot works if the laptop joins
  the same hotspot — its address then changes, so update `config.h` and
  `VIDEO_GATEWAY_URL` to match. Windows Firewall must allow the two ports.
- **Production** (once the bridge is deployed beside MediaMTX on the server): `https://`
  addresses and `SAARTHI_ROOT_CA` in `config.h`.

## 4. Stop the phone using the OBD adapter

An ELM327 talks to one device at a time. Unpair the adapter from the phone (or switch OBD
off in the driver app) or the ESP32 will never connect.

## What the Serial Monitor tells you

| Line                                       | Meaning                                                    |
| ------------------------------------------ | ---------------------------------------------------------- |
| `[camera] GC2145, RGB565 compressed …`     | Camera up. A GC2145 is slower than an OV2640.              |
| `[obd] Found OBDII (…)` / `Adapter ready`  | Paired and initialised; the address is remembered.         |
| `[obd] Adapter not reachable …`            | Ignition off, adapter busy with a phone, or out of range. Retried with back-off. |
| `[telemetry] Sent: 850 rpm, 88 C, 13.9 V`  | Saarthi stored the reading.                                |
| `[video] Streaming camera …`               | Frames are flowing to the bridge.                          |
| `[video] No publish ticket (4xx …)`        | Device not assigned, camera switched off, or wrong channel. |
| `[video] … simulated here`                 | The API is not on `VIDEO_PROVIDER=device`.                 |

## Data and limits

- Video is 320×240 on a GC2145 (VGA on JPEG sensors), up to `SAARTHI_VIDEO_MAX_FPS`
  frames a second, streamed whenever the unit is powered. A 320×240 JPEG is around 10 KB,
  so the default 6 fps is in the region of 200 MB an hour of hotspot data (an estimate;
  the scene changes it). Lower `SAARTHI_VIDEO_MAX_FPS` to use less.
- Engine readings every 5 s, fault codes every minute, heartbeat every 30 s.
- Readings carry no location; the vehicle's position comes from the phone.
- Video is live only. Nothing is recorded on the unit.
