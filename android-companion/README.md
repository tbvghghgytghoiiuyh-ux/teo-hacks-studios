# Native Android Companion — TEO HACKS STUDIOS BLE Lab

Provides clean Kotlin bindings for real BLE operations on Android phones (**Motorola, Samsung, Xiaomi, Google Pixel**, and other Android 8.0+ / API 26+ devices).

## Build Instructions

1. Open **Android Studio** (Koala / Ladybug or newer).
2. Create or open an Empty Views Activity project with package `com.teohacksstudios.blelab`.
3. Copy `AndroidManifest.xml`, `build.gradle.kts`, and `BleLabManager.kt` into your `app/` module.
4. Request runtime permissions before calling `startScan()`, `inspectGatt()`, or `startBenignTestAdvertisement()`:
   - **Android 12+ (API 31+):** `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, `BLUETOOTH_ADVERTISE`
   - **Android 6–11:** `ACCESS_FINE_LOCATION`
5. Build & install on your test phone via USB debugging (`./gradlew assembleDebug`).

## Hardware Notes

- Some entry-level Android chipsets do not support `isMultipleAdvertisementSupported`. Always check `BleLabManager.checkHardwareSupport()` first.
- Keep `stopAll()` wired to a prominent Emergency STOP button in your Activity UI.
