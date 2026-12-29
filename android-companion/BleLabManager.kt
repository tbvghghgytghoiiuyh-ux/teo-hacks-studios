package com.teohacksstudios.blelab

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.content.Context
import android.os.ParcelUuid
import java.util.UUID

/**
 * Native Android BLE manager for TEO HACKS STUDIOS — BLUETOOTH LE LAB.
 *
 * Uses standard Android BLE APIs within supported limits:
 * - BluetoothLeScanner for authorized discovery
 * - BluetoothGatt for service/characteristic inspection
 * - BluetoothLeAdvertiser for benign custom test packets (with stopAll())
 *
 * Caller MUST verify Android 12+ runtime permissions:
 * BLUETOOTH_SCAN, BLUETOOTH_CONNECT, BLUETOOTH_ADVERTISE.
 */
class BleLabManager(
    private val context: Context,
    private val onLog: (level: String, message: String) -> Unit
) {
    private val bluetoothManager =
        context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    private val adapter: BluetoothAdapter? = bluetoothManager?.adapter

    private val scanner: BluetoothLeScanner?
        get() = adapter?.bluetoothLeScanner

    private val advertiser: BluetoothLeAdvertiser?
        get() = adapter?.bluetoothLeAdvertiser

    private var activeGatt: BluetoothGatt? = null
    private var scanning = false
    private var advertising = false

    fun checkHardwareSupport(): String {
        if (adapter == null) return "UNSUPPORTED: No Bluetooth adapter on this device."
        if (!adapter.isEnabled) return "DISABLED: Enable Bluetooth in Android settings."
        val advSupport = if (adapter.isMultipleAdvertisementSupported) {
            "BLE advertising supported"
        } else {
            "BLE peripheral advertising NOT supported by hardware"
        }
        return "READY: Bluetooth active ($advSupport)."
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val address = result.device.address
            val rssi = result.rssi
            val name = result.scanRecord?.deviceName ?: "(Unnamed)"
            onLog("OK", "BLE device: $name [$address] RSSI=${rssi}dBm")
        }

        override fun onScanFailed(errorCode: Int) {
            scanning = false
            onLog("ERROR", "BLE scan failed with errorCode=$errorCode")
        }
    }

    private val advertiseCallback = object : AdvertiseCallback() {
        override fun onStartSuccess(settingsInEffect: AdvertiseSettings) {
            advertising = true
            onLog("OK", "Benign test advertisement started (authorized mode).")
        }

        override fun onStartFailure(errorCode: Int) {
            advertising = false
            onLog("ERROR", "Test advertisement failed with errorCode=$errorCode")
        }
    }

    @SuppressLint("MissingPermission")
    fun startScan() {
        val leScanner = scanner ?: run {
            onLog("ERROR", "BluetoothLeScanner unavailable.")
            return
        }
        if (scanning) return
        scanning = true
        leScanner.startScan(scanCallback)
        onLog("INFO", "Started native BLE scan.")
    }

    @SuppressLint("MissingPermission")
    fun stopScan() {
        if (!scanning) return
        scanner?.stopScan(scanCallback)
        scanning = false
        onLog("INFO", "Stopped native BLE scan.")
    }

    /**
     * Broadcasts a benign, non-connectable custom test UUID within Android API limits.
     * Intended strictly for authorized testing against your own devices.
     */
    @SuppressLint("MissingPermission")
    fun startBenignTestAdvertisement(serviceUuidString: String, advertiseMode: Int = AdvertiseSettings.ADVERTISE_MODE_BALANCED) {
        val leAdvertiser = advertiser ?: run {
            onLog("ERROR", "Hardware does not support BluetoothLeAdvertiser.")
            return
        }
        val settings = AdvertiseSettings.Builder()
            .setAdvertiseMode(advertiseMode)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_LOW)
            .setConnectable(false)
            .build()

        val uuid = ParcelUuid(UUID.fromString(serviceUuidString))
        val data = AdvertiseData.Builder()
            .setIncludeDeviceName(true)
            .addServiceUuid(uuid)
            .build()

        leAdvertiser.startAdvertising(settings, data, advertiseCallback)
    }

    @SuppressLint("MissingPermission")
    fun stopAdvertisement() {
        if (!advertising) return
        advertiser?.stopAdvertising(advertiseCallback)
        advertising = false
        onLog("INFO", "Stopped benign test advertisement.")
    }

    @SuppressLint("MissingPermission")
    fun inspectGatt(deviceAddress: String, callback: BluetoothGattCallback) {
        val device = adapter?.getRemoteDevice(deviceAddress) ?: run {
            onLog("ERROR", "Invalid device address: $deviceAddress")
            return
        }
        activeGatt?.close()
        activeGatt = device.connectGatt(context, false, callback)
        onLog("INFO", "Connecting GATT to $deviceAddress…")
    }

    /**
     * Emergency STOP — halts scanning, advertising, and active GATT connections.
     */
    @SuppressLint("MissingPermission")
    fun stopAll() {
        stopScan()
        stopAdvertisement()
        activeGatt?.disconnect()
        activeGatt?.close()
        activeGatt = null
        onLog("WARN", "EMERGENCY STOP: all native BLE operations halted.")
    }
}
