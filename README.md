# TEO HACKS STUDIOS — BLUETOOTH LE LAB

A responsive **Bluetooth Low Energy (BLE) cybersecurity lab** featuring a black & dark-red hacker interface with neon red and blue accents, live device discovery radar, real Web Bluetooth inspection (where supported), defensive security auditing, a strictly virtual simulation mode, and a **native Android Kotlin companion** reference.

> **Authorization & Safety Notice:** Use real BLE scanning, connection, and test advertisement features **only on devices you own or have explicit written permission to test**. Simulation Mode runs strictly in memory inside the browser and **never transmits RF traffic**.

---

## Features / Main Modules

1. **BLE Scanner**
   - Uses the browser's **Web Bluetooth API** (`navigator.bluetooth.requestDevice`) where supported (Chromium on Windows, macOS, Linux, and Android).
   - Displays device names, identifiers, available signal strength (RSSI when exposed by the platform), and updates the live **Device Discovery Radar**.
   - Automatically detects unsupported browsers/hardware and explains limitations honestly.

2. **BLE Advertisement Lab**
   - Configure **benign standard custom BLE test advertisement packets** (device name, custom service UUID, test manufacturer ID, and interval within standard API limits).
   - Includes an explicit **authorization gate** and **STOP** button.
   - Browsers cannot transmit raw custom BLE advertisements directly; exports validated JSON configs for the native Android companion (`android-companion/`).
   - Intentionally excludes disruptive popup-spoofing / spam payloads (no Apple Continuity, Google Fast Pair, Samsung Quick Share, or Microsoft Swift Pair flood vectors).

3. **BLE Device Inspector**
   - Connects to an authorized device via Web Bluetooth GATT.
   - Lists discovered **GATT Services** and **Characteristics** (UUID, properties such as `read`/`write`/`notify`), plus connection status.

4. **BLE Security Test**
   - Controlled defensive configuration checklist & analyzer for authorized devices.
   - Reviews pairing/encryption indicators, unauthenticated GATT exposure notes, advertising interval hygiene, and address privacy (RPA).
   - Generates downloadable **Security Reports** in **Markdown (`.md`)** and **JSON (`.json`)**.

5. **Simulation Mode (Virtual Only)**
   - Simulates BLE advertisement flood/spam scenarios **strictly in memory**.
   - Shows live packet counters, virtual target nodes on the radar, and animated terminal output.
   - Prominently labeled **SIMULATION — NO RF TRANSMISSION**.

6. **Live Terminal & Emergency STOP**
   - Displays timestamped scanning events, permission states, warnings, and errors.
   - Filterable by severity (`ALL`, `INFO`, `WARN`, `ERROR`, `SIM`).
   - Always-accessible **EMERGENCY STOP** button in the header immediately halts active GATT operations, timers, and virtual simulations.

---

## Browser vs. Native Android Compatibility

| Platform / Device | Web Dashboard | Real Web Bluetooth Scan/GATT | Raw Custom BLE Advertising |
| --- | --- | --- | --- |
| **Windows 10/11 (Chrome / Edge)** | Supported | Supported (requires BLE adapter) | Requires companion / native app |
| **Android — Motorola** | Supported | Supported (Chrome) | Native Android companion required |
| **Android — Samsung** | Supported | Supported (Chrome) | Native Android companion required |
| **Android — Xiaomi** | Supported | Supported (Chrome) | Native Android companion required |
| **Android — Google Pixel** | Supported | Supported (Chrome) | Native Android companion required |
| **iOS / Safari / Firefox** | Supported | Not supported by browser | Native app required |

*Note: Real hardware compatibility depends on the specific Bluetooth chipset, OS version, and user permissions. Never assume compatibility without testing on the target device.*

---

## Quick Start — Web Dashboard

No build step is required.

```bash
git clone https://github.com/tbvghghgytghoiiuyh-ux/teo-hacks-studios.git
cd teo-hacks-studios
```

Serve locally over `localhost` (Web Bluetooth requires a secure context — `https://` or `http://localhost`):

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in Chrome or Edge.

---

## Native Android Companion (`android-companion/`)

The `android-companion/` folder provides a Kotlin foundation using native Android BLE APIs:
- `BluetoothLeScanner` (BLE discovery with Android 12+ `BLUETOOTH_SCAN` permission)
- `BluetoothGatt` (service & characteristic inspection)
- `BluetoothLeAdvertiser` (benign custom test packets within supported hardware limits with `stopAll()`)

See [`android-companion/README.md`](android-companion/README.md) for Android Studio setup and build instructions.

---

## Legal & Ethical Use

This project is intended strictly for **authorized testing, defensive security auditing, and educational learning**. Do not use Bluetooth tools to disrupt, harass, or interfere with devices you do not own or lack explicit permission to test.
