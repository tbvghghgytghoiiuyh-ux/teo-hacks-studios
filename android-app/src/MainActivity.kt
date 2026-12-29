package com.teohacksstudios.blelab

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothProfile
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.random.Random

class MainActivity : Activity() {

    private val bg = Color.parseColor("#0A0A0A")
    private val panel = Color.parseColor("#1A0505")
    private val red = Color.parseColor("#FF1E3C")
    private val blue = Color.parseColor("#1EA0FF")
    private val text = Color.parseColor("#E8E8E8")

    private lateinit var ble: BleLabManager
    private lateinit var statusView: TextView
    private lateinit var logView: TextView
    private lateinit var logScroll: ScrollView
    private lateinit var deviceList: LinearLayout
    private lateinit var consent: CheckBox
    private lateinit var simCounter: TextView

    private val main = Handler(Looper.getMainLooper())
    private val seenDevices = LinkedHashMap<String, String>()
    private var simRunning = false
    private var simPackets = 0
    private val testUuid = "0000feed-0000-1000-8000-00805f9b34fb"

    private val simTick = object : Runnable {
        override fun run() {
            if (!simRunning) return
            simPackets += Random.nextInt(5, 25)
            simCounter.text = "SIMULATION — NO RF TRANSMISSION\nVirtual packets: $simPackets"
            if (Random.nextInt(4) == 0) {
                log("SIM", "Virtual node VN-${Random.nextInt(100, 999)} received simulated ADV burst")
            }
            main.postDelayed(this, 400)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = bg
        ble = BleLabManager(this) { level, msg -> main.post { handleBleLog(level, msg) } }
        setContentView(buildUi())
        log("INFO", "TEO HACKS STUDIOS — BLE LAB started on ${Build.MANUFACTURER} ${Build.MODEL} (Android ${Build.VERSION.RELEASE})")
        refreshStatus()
    }

    // ---------- UI ----------

    private fun buildUi(): View {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bg)
            setPadding(dp(14), dp(18), dp(14), dp(14))
        }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        header.addView(TextView(this).apply {
            text = "TEO HACKS STUDIOS\nBLUETOOTH LE LAB"
            setTextColor(red)
            textSize = 18f
            typeface = Typeface.MONOSPACE
            setTypeface(typeface, Typeface.BOLD)
        }, LinearLayout.LayoutParams(0, -2, 1f))
        header.addView(button("■ STOP", Color.parseColor("#B00020")) { emergencyStop() })
        root.addView(header)

        statusView = TextView(this).apply {
            setTextColor(blue); textSize = 12f; typeface = Typeface.MONOSPACE
            setPadding(0, dp(6), 0, dp(6))
        }
        root.addView(statusView)

        consent = CheckBox(this).apply {
            text = "I own these devices or have explicit permission to test them"
            setTextColor(text); textSize = 13f
            buttonTintList = android.content.res.ColorStateList.valueOf(red)
        }
        root.addView(consent)

        val scroll = ScrollView(this)
        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        scroll.addView(content)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))

        // Scanner
        content.addView(section("1 · BLE SCANNER"))
        content.addView(row(
            button("Permissions", blue) { requestBlePermissions() },
            button("Start scan", red) { startScan() },
            button("Stop scan", Color.DKGRAY) { ble.stopScan() }
        ))
        deviceList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        deviceList.addView(hint("No devices yet. Start a scan. Tap a device to inspect its GATT services."))
        content.addView(card(deviceList))

        // Advertisement
        content.addView(section("2 · ADVERTISEMENT LAB (benign test packet)"))
        content.addView(hint("Broadcasts a non-connectable test service UUID $testUuid at low TX power. Spoofing / popup-spam payloads are not included."))
        content.addView(row(
            button("Start test ADV", red) { startAdvertising() },
            button("Stop ADV", Color.DKGRAY) { ble.stopAdvertisement() }
        ))

        // Security
        content.addView(section("3 · SECURITY CHECK"))
        content.addView(row(button("Run defensive check", blue) { runSecurityCheck() }))

        // Simulation
        content.addView(section("4 · SIMULATION MODE (virtual only)"))
        simCounter = TextView(this).apply {
            text = "SIMULATION — NO RF TRANSMISSION\nVirtual packets: 0"
            setTextColor(Color.parseColor("#FFB000")); typeface = Typeface.MONOSPACE; textSize = 12f
        }
        content.addView(card(simCounter))
        content.addView(row(
            button("Start sim", Color.parseColor("#7A4A00")) { startSim() },
            button("Stop sim", Color.DKGRAY) { stopSim() }
        ))

        // Terminal
        content.addView(section("5 · LIVE TERMINAL"))
        logView = TextView(this).apply {
            setTextColor(Color.parseColor("#7CFF9B")); typeface = Typeface.MONOSPACE; textSize = 11f
            setTextIsSelectable(true)
        }
        logScroll = ScrollView(this).apply { addView(logView) }
        content.addView(card(logScroll), LinearLayout.LayoutParams(-1, dp(260)))
        content.addView(row(button("Clear log", Color.DKGRAY) { logView.text = "" }))

        return root
    }

    private fun section(t: String) = TextView(this).apply {
        text = t; setTextColor(red); textSize = 14f; typeface = Typeface.MONOSPACE
        setTypeface(typeface, Typeface.BOLD); setPadding(0, dp(16), 0, dp(6))
    }

    private fun hint(t: String) = TextView(this).apply {
        text = t; setTextColor(Color.GRAY); textSize = 12f; setPadding(0, dp(2), 0, dp(4))
    }

    private fun card(child: View) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = GradientDrawable().apply {
            setColor(panel); cornerRadius = dp(8).toFloat(); setStroke(dp(1), Color.parseColor("#4A0A12"))
        }
        setPadding(dp(10), dp(10), dp(10), dp(10))
        addView(child, LinearLayout.LayoutParams(-1, -1))
    }

    private fun row(vararg views: View) = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        setPadding(0, dp(4), 0, dp(4))
        views.forEach { addView(it, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(6) }) }
    }

    private fun button(label: String, color: Int, onClick: () -> Unit) = Button(this).apply {
        text = label; setTextColor(Color.WHITE); textSize = 12f; isAllCaps = false
        background = GradientDrawable().apply { setColor(color); cornerRadius = dp(6).toFloat() }
        setPadding(dp(10), dp(8), dp(10), dp(8))
        setOnClickListener { onClick() }
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    // ---------- Logic ----------

    private fun log(level: String, msg: String) {
        val ts = SimpleDateFormat("HH:mm:ss", Locale.US).format(Date())
        logView.append("[$ts] [$level] $msg\n")
        logScroll.post { logScroll.fullScroll(View.FOCUS_DOWN) }
    }

    private fun handleBleLog(level: String, msg: String) {
        log(level, msg)
        // "BLE device: NAME [AA:BB:..] RSSI=-60dBm"
        val match = Regex("BLE device: (.*) \\[(.*)] RSSI=(-?\\d+)dBm").find(msg) ?: return
        val (name, addr, rssi) = match.destructured
        val isNew = !seenDevices.containsKey(addr)
        seenDevices[addr] = "$name  ·  $addr  ·  $rssi dBm"
        if (isNew || seenDevices.size < 60) renderDevices()
    }

    private fun renderDevices() {
        deviceList.removeAllViews()
        seenDevices.forEach { (addr, label) ->
            deviceList.addView(TextView(this).apply {
                text = "◉ $label"; setTextColor(text); typeface = Typeface.MONOSPACE; textSize = 12f
                setPadding(0, dp(6), 0, dp(6))
                setOnClickListener { inspect(addr) }
            })
        }
    }

    private fun hasPermissions(): Boolean {
        val needed = requiredPermissions()
        return needed.all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }
    }

    private fun requiredPermissions(): Array<String> =
        if (Build.VERSION.SDK_INT >= 31) arrayOf(
            Manifest.permission.BLUETOOTH_SCAN,
            Manifest.permission.BLUETOOTH_CONNECT,
            Manifest.permission.BLUETOOTH_ADVERTISE
        ) else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)

    private fun requestBlePermissions() {
        if (Build.VERSION.SDK_INT >= 23) requestPermissions(requiredPermissions(), 42)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        permissions.forEachIndexed { i, p ->
            val ok = grantResults.getOrNull(i) == PackageManager.PERMISSION_GRANTED
            log(if (ok) "OK" else "WARN", "${p.substringAfterLast('.')}: ${if (ok) "granted" else "denied"}")
        }
        refreshStatus()
    }

    private fun refreshStatus() {
        statusView.text = ble.checkHardwareSupport() + if (hasPermissions()) "  ·  permissions OK" else "  ·  permissions needed"
    }

    private fun guard(): Boolean {
        if (!consent.isChecked) { log("WARN", "Tick the authorization box first."); return false }
        if (!hasPermissions()) { log("WARN", "Bluetooth permissions missing — requesting."); requestBlePermissions(); return false }
        return true
    }

    private fun startScan() {
        if (!guard()) return
        refreshStatus()
        try { ble.startScan() } catch (e: SecurityException) { log("ERROR", "Permission error: ${e.message}") }
    }

    private fun startAdvertising() {
        if (!guard()) return
        try { ble.startBenignTestAdvertisement(testUuid) } catch (e: Exception) { log("ERROR", "Advertise error: ${e.message}") }
    }

    @SuppressLint("MissingPermission")
    private fun inspect(addr: String) {
        if (!guard()) return
        ble.stopScan()
        ble.inspectGatt(addr, object : BluetoothGattCallback() {
            override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
                main.post {
                    when (newState) {
                        BluetoothProfile.STATE_CONNECTED -> { log("OK", "Connected to $addr — discovering services…"); gatt.discoverServices() }
                        BluetoothProfile.STATE_DISCONNECTED -> log("INFO", "Disconnected from $addr (status=$status)")
                    }
                }
            }

            override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
                main.post {
                    log("OK", "${gatt.services.size} GATT services on $addr")
                    gatt.services.forEach { s ->
                        log("INFO", "Service ${s.uuid}")
                        s.characteristics.forEach { c ->
                            val p = c.properties
                            val props = listOfNotNull(
                                "read".takeIf { (p and 0x02) != 0 },
                                "write".takeIf { (p and 0x08) != 0 },
                                "writeNoResp".takeIf { (p and 0x04) != 0 },
                                "notify".takeIf { (p and 0x10) != 0 },
                                "indicate".takeIf { (p and 0x20) != 0 }
                            ).joinToString("/")
                            log("INFO", "   └ Char ${c.uuid} [$props]")
                        }
                    }
                }
            }
        })
    }

    private fun runSecurityCheck() {
        log("INFO", "— Defensive security check —")
        log("INFO", ble.checkHardwareSupport())
        log(if (hasPermissions()) "OK" else "WARN", "Runtime permissions: ${if (hasPermissions()) "granted" else "missing"}")
        log("INFO", "Devices seen this session: ${seenDevices.size}")
        val named = seenDevices.values.count { !it.startsWith("(Unnamed)") }
        log(if (named > 0) "WARN" else "OK", "$named device(s) broadcast a readable name (consider hiding names on your own devices)")
        log("INFO", "Tip: tap a device to check which GATT characteristics allow unauthenticated read/write.")
    }

    private fun startSim() {
        if (simRunning) return
        simRunning = true; simPackets = 0
        log("SIM", "Simulation started — virtual only, NO RF transmission")
        main.post(simTick)
    }

    private fun stopSim() {
        if (!simRunning) return
        simRunning = false
        main.removeCallbacks(simTick)
        log("SIM", "Simulation stopped. Total virtual packets: $simPackets")
    }

    private fun emergencyStop() {
        stopSim()
        try { ble.stopAll() } catch (e: SecurityException) { log("ERROR", "Stop error: ${e.message}") }
    }

    override fun onDestroy() {
        emergencyStop()
        super.onDestroy()
    }
}
