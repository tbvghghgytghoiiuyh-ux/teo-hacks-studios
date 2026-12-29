(() => {
  "use strict";

  const state = {
    devices: [],
    gattEntries: [],
    connectedDevice: null,
    connectedServer: null,
    simTimer: null,
    simPackets: 0,
    simRate: 0,
    simNodes: [],
    logs: [],
    lastAudit: [],
    radarAngle: 0,
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const authCheckbox = $("authCheckbox");
  const bleCapPill = $("bleCapPill");
  const bleCapText = $("bleCapText");
  const simStatePill = $("simStatePill");
  const scannerNotice = $("scannerNotice");
  const platformInfo = $("platformInfo");
  const deviceTableBody = $("deviceTableBody");
  const gattTableBody = $("gattTableBody");
  const gattStatus = $("gattStatus");
  const disconnectGattBtn = $("disconnectGattBtn");
  const auditChecklist = $("auditChecklist");
  const terminalSide = $("terminalSide");
  const terminalFull = $("terminalFull");
  const logFilter = $("logFilter");
  const radarCanvas = $("radarCanvas");
  const radarCtx = radarCanvas.getContext("2d");

  // Logging
  function log(level, message) {
    const ts = new Date().toISOString().split("T")[1].slice(0, 12);
    const entry = { ts, level, message };
    state.logs.push(entry);
    if (state.logs.length > 400) state.logs.shift();
    renderLogs();
  }

  function renderLogs() {
    const filter = logFilter ? logFilter.value : "ALL";
    const items = filter === "ALL" ? state.logs : state.logs.filter((l) => l.level === filter);
    const html = items
      .slice(-160)
      .map((l) => {
        const cls =
          l.level === "OK"
            ? "log-ok"
            : l.level === "WARN"
            ? "log-warn"
            : l.level === "ERROR"
            ? "log-error"
            : l.level === "SIM"
            ? "log-sim"
            : "log-info";
        return `<div class="log-line"><span class="log-time">[${l.ts}]</span><span class="${cls}">[${l.level}]</span> ${escapeHtml(l.message)}</div>`;
      })
      .join("");
    terminalSide.innerHTML = html;
    terminalSide.scrollTop = terminalSide.scrollHeight;
    terminalFull.innerHTML = html;
    terminalFull.scrollTop = terminalFull.scrollHeight;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function requireAuth() {
    if (!authCheckbox.checked) {
      log("WARN", "Authorization required: confirm ownership/permission checkbox before active BLE operations.");
      alert("Please check the authorization box confirming you own or have explicit permission to test the target device(s).");
      return false;
    }
    return true;
  }

  // Hardware & browser capability detection
  function detectCapabilities() {
    const ua = navigator.userAgent;
    const isAndroid = /Android/i.test(ua);
    const isWindows = /Windows/i.test(ua);
    const osLabel = isAndroid ? "Android" : isWindows ? "Windows" : "Desktop/Other";
    const isSecure = window.isSecureContext;
    const hasWebBle = Boolean(navigator.bluetooth && typeof navigator.bluetooth.requestDevice === "function");

    platformInfo.textContent = `Platform: ${osLabel} | Secure Context: ${isSecure ? "Yes" : "No"} | Web Bluetooth: ${hasWebBle ? "Available" : "Unavailable"}`;

    if (hasWebBle && isSecure) {
      bleCapPill.className = "status-pill ok";
      bleCapText.textContent = "Web Bluetooth Ready";
      scannerNotice.textContent =
        "Web Bluetooth API detected. Note: browsers require user gesture per device selection and do not allow unrestricted passive scanning or raw custom BLE advertisements. Use the native Android companion for full BLE hardware access.";
      log("OK", `Web Bluetooth API available on ${osLabel}.`);
    } else if (!isSecure) {
      bleCapPill.className = "status-pill warn";
      bleCapText.textContent = "HTTPS / localhost Required";
      scannerNotice.textContent =
        "Web Bluetooth requires a secure context (HTTPS or http://localhost). Real device scanning is disabled until served securely. Simulation Mode and Security Report tools remain available.";
      log("WARN", "Insecure context detected — Web Bluetooth disabled by browser policy.");
    } else {
      bleCapPill.className = "status-pill warn";
      bleCapText.textContent = "Web Bluetooth Unsupported";
      scannerNotice.textContent =
        "This browser does not expose the Web Bluetooth API (use Chrome or Edge on Windows/Android, or build the native Android Kotlin companion in android-companion/). Simulation Mode runs virtually with zero RF output.";
      log("WARN", "Web Bluetooth API not supported in this browser.");
    }
  }

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".module-view").forEach((v) => v.classList.remove("active"));
      btn.classList.add("active");
      const target = document.getElementById(`tab-${btn.dataset.tab}`);
      if (target) target.classList.add("active");
    });
  });

  // 01 BLE Scanner
  async function scanRealDevice() {
    if (!requireAuth()) return;
    if (!navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== "function") {
      log("ERROR", "Cannot scan: Web Bluetooth API is unavailable in this browser.");
      return;
    }

    log("INFO", "Opening browser BLE device chooser (permission prompt)…");
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ["battery_service", "device_information", "generic_access", "generic_attribute"],
      });

      const id = device.id || `ble-${Math.random().toString(16).slice(2, 10)}`;
      const name = device.name || "(Unnamed BLE Device)";
      const existing = state.devices.find((d) => d.id === id);
      if (!existing) {
        state.devices.push({
          id,
          name,
          rssi: "N/A (browser)",
          source: "REAL",
          raw: device,
          angle: Math.random() * Math.PI * 2,
          dist: 0.25 + Math.random() * 0.6,
        });
      }
      log("OK", `Discovered real BLE device: ${name} (${id}).`);
      renderDevices();
    } catch (err) {
      log("ERROR", `BLE scan cancelled or failed: ${err.message || err}`);
    }
  }

  function renderDevices() {
    if (state.devices.length === 0) {
      deviceTableBody.innerHTML =
        '<tr><td colspan="5" style="color:var(--muted);">No devices scanned yet. Click "Scan / Pair Real BLE Device" on a supported browser.</td></tr>';
      return;
    }

    deviceTableBody.innerHTML = state.devices
      .map(
        (d, idx) => `
      <tr>
        <td>${escapeHtml(d.name)}</td>
        <td>${escapeHtml(d.id)}</td>
        <td>${escapeHtml(d.rssi)}</td>
        <td><span class="badge real">REAL BLE</span></td>
        <td><button class="btn btn-blue" type="button" data-inspect-idx="${idx}">Inspect GATT</button></td>
      </tr>`
      )
      .join("");

    deviceTableBody.querySelectorAll("[data-inspect-idx]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const d = state.devices[Number(btn.dataset.inspectIdx)];
        if (d && d.raw) {
          document.querySelector('[data-tab="inspector"]').click();
          await inspectDevice(d.raw);
        }
      });
    });
  }

  // 02 BLE Advertisement Lab (Benign configuration & JSON export)
  function buildAdvConfig() {
    const name = ($("advName").value || "THS-TEST-NODE").trim().slice(0, 20);
    const uuid = ($("advUuid").value || "0xFFF0").trim();
    const mfgId = ($("advMfgId").value || "0xFFFF").trim();
    const interval = $("advInterval").value;
    return {
      schema: "ths-ble-adv-test/v1",
      mode: "BENIGN_AUTHORIZED_TEST_ONLY",
      note: "Export to android-companion/BleLabManager.kt — browsers cannot transmit raw custom BLE advertisements.",
      advertisement: {
        includeDeviceName: true,
        localName: name,
        serviceUuid: uuid,
        manufacturerIdHex: mfgId,
        connectable: false,
        advertiseMode: interval,
        txPowerLevel: "LOW",
      },
      generatedAt: new Date().toISOString(),
    };
  }

  $("advBuildBtn").addEventListener("click", () => {
    if (!requireAuth()) return;
    const cfg = buildAdvConfig();
    $("advPreview").textContent = JSON.stringify(cfg, null, 2);
    log("INFO", `Prepared benign test advertisement config for "${cfg.advertisement.localName}" (${cfg.advertisement.advertiseMode}).`);
  });

  $("advExportBtn").addEventListener("click", () => {
    if (!requireAuth()) return;
    const cfg = buildAdvConfig();
    downloadFile("ths-ble-adv-config.json", JSON.stringify(cfg, null, 2), "application/json");
    log("OK", "Exported ths-ble-adv-config.json for native Android companion.");
  });

  $("advStopBtn").addEventListener("click", () => {
    $("advPreview").textContent = '{ "status": "Stopped — no active test advertisement config" }';
    log("INFO", "Advertisement lab configuration stopped.");
  });

  // 03 BLE Device Inspector (Real GATT)
  async function inspectDevice(existingDevice = null) {
    if (!requireAuth()) return;
    if (!navigator.bluetooth && !existingDevice) {
      log("ERROR", "Web Bluetooth API unavailable for GATT inspection.");
      return;
    }

    try {
      const device =
        existingDevice ||
        (await navigator.bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: ["battery_service", "device_information", "generic_access", "generic_attribute"],
        }));

      gattStatus.textContent = `Status: Connecting to ${device.name || device.id}…`;
      log("INFO", `Connecting GATT to ${device.name || device.id}…`);

      const server = await device.gatt.connect();
      state.connectedDevice = device;
      state.connectedServer = server;
      disconnectGattBtn.disabled = false;

      device.addEventListener("gattserverdisconnected", () => {
        gattStatus.textContent = "Status: Disconnected";
        disconnectGattBtn.disabled = true;
        log("WARN", `GATT disconnected from ${device.name || device.id}.`);
      });

      const services = await server.getPrimaryServices();
      state.gattEntries = [];
      for (const svc of services) {
        try {
          const chars = await svc.getCharacteristics();
          for (const ch of chars) {
            const props = [];
            if (ch.properties.read) props.push("read");
            if (ch.properties.write) props.push("write");
            if (ch.properties.writeWithoutResponse) props.push("writeNoResp");
            if (ch.properties.notify) props.push("notify");
            if (ch.properties.indicate) props.push("indicate");
            state.gattEntries.push({
              service: svc.uuid,
              characteristic: ch.uuid,
              properties: props.join(", ") || "none",
            });
          }
        } catch (charErr) {
          state.gattEntries.push({
            service: svc.uuid,
            characteristic: "(restricted)",
            properties: charErr.message || "access denied",
          });
        }
      }

      gattStatus.textContent = `Status: Connected to ${device.name || device.id} (${services.length} services)`;
      log("OK", `Inspected ${state.gattEntries.length} GATT characteristic(s) on ${device.name || device.id}.`);
      renderGatt();
    } catch (err) {
      gattStatus.textContent = "Status: Connection failed";
      log("ERROR", `GATT inspection error: ${err.message || err}`);
    }
  }

  function renderGatt() {
    if (state.gattEntries.length === 0) {
      gattTableBody.innerHTML =
        '<tr><td colspan="3" style="color:var(--muted);">Connected, but no accessible standard services were exposed.</td></tr>';
      return;
    }
    gattTableBody.innerHTML = state.gattEntries
      .map(
        (e) => `
      <tr>
        <td>${escapeHtml(e.service)}</td>
        <td>${escapeHtml(e.characteristic)}</td>
        <td>${escapeHtml(e.properties)}</td>
      </tr>`
      )
      .join("");
  }

  function disconnectGatt() {
    if (state.connectedServer && state.connectedServer.connected) {
      state.connectedServer.disconnect();
    }
    state.connectedDevice = null;
    state.connectedServer = null;
    gattStatus.textContent = "Status: Disconnected";
    disconnectGattBtn.disabled = true;
    log("INFO", "Disconnected active GATT session.");
  }

  // 04 BLE Security Test (Defensive Audit)
  function runAudit() {
    if (!requireAuth()) return;
    const hasConnected = Boolean(state.connectedDevice);
    const writableChars = state.gattEntries.filter((e) => e.properties.includes("write"));

    state.lastAudit = [
      {
        title: "Authorization & Ownership Gate",
        status: authCheckbox.checked ? "PASS" : "WARN",
        detail: "Explicit consent confirmed before running security checks.",
      },
      {
        title: "Web Bluetooth API Sandbox",
        status: navigator.bluetooth ? "PASS" : "WARN",
        detail: navigator.bluetooth
          ? "Browser restricts passive sniffing & requires user-gesture pairing."
          : "Web Bluetooth unavailable — inspect hardware using native Android companion.",
      },
      {
        title: "GATT Writable Characteristics Exposure",
        status: !hasConnected ? "INFO" : writableChars.length > 0 ? "WARN" : "PASS",
        detail: !hasConnected
          ? "No device connected. Connect a device in Inspector for live characteristic analysis."
          : writableChars.length > 0
          ? `${writableChars.length} writable characteristic(s) detected. Verify link-layer encryption / bonding is enforced on device firmware.`
          : "No writable standard characteristics exposed during inspection.",
      },
      {
        title: "Address Privacy (RPA Recommendation)",
        status: "INFO",
        detail: "Ensure target peripheral firmware uses Resolvable Private Addresses (RPA) to reduce passive tracking risk.",
      },
      {
        title: "Advertising Interval Hygiene",
        status: "INFO",
        detail: "Keep test advertising intervals conservative (≥ 250 ms) to minimize channel congestion and battery drain.",
      },
    ];

    auditChecklist.innerHTML = state.lastAudit
      .map((item) => {
        const cls = item.status === "PASS" ? "real" : item.status === "WARN" ? "warn" : "";
        return `
        <div class="check-item">
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <div style="color:var(--muted);margin-top:3px;">${escapeHtml(item.detail)}</div>
          </div>
          <span class="badge ${cls}">${item.status}</span>
        </div>`;
      })
      .join("");

    log("OK", "Defensive BLE security audit completed.");
  }

  function buildAuditMarkdown() {
    if (state.lastAudit.length === 0) runAudit();
    const lines = [
      "# TEO HACKS STUDIOS — BLE Security Audit Report",
      "",
      `- Generated: ${new Date().toISOString()}`,
      `- Target Device: ${state.connectedDevice ? state.connectedDevice.name || state.connectedDevice.id : "None connected (static checklist)"}`,
      `- Scope: Authorized defensive configuration review`,
      "",
      "## Findings",
      "",
    ];
    for (const item of state.lastAudit) {
      lines.push(`### [${item.status}] ${item.title}`);
      lines.push(item.detail);
      lines.push("");
    }
    return lines.join("\n");
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // 05 Simulation Mode (Strictly Virtual — ZERO RF Transmission)
  function startSimulation() {
    stopSimulation();
    const count = Math.max(1, Math.min(12, Number($("simTargetsInput").value) || 5));
    const scenario = $("simScenario").value;

    state.simNodes = Array.from({ length: count }, (_, i) => ({
      name: `SIM-TARGET-${String(i + 1).padStart(2, "0")}`,
      angle: (Math.PI * 2 * i) / count + Math.random() * 0.3,
      dist: 0.28 + Math.random() * 0.58,
    }));

    $("simTargetCount").textContent = String(count);
    $("startSimBtn").disabled = true;
    $("stopSimBtn").disabled = false;
    simStatePill.style.display = "inline-flex";

    log("SIM", `Started VIRTUAL simulation (${scenario}) with ${count} simulated targets. NO RF packets transmitted.`);

    state.simTimer = setInterval(() => {
      const burst = scenario === "spam_load" ? 18 : scenario === "beacon_burst" ? 10 : 6;
      const delta = burst + Math.floor(Math.random() * 6);
      state.simPackets += delta;
      state.simRate = delta * 2;
      $("simPacketCount").textContent = String(state.simPackets);
      $("simRateVal").textContent = String(state.simRate);

      const node = state.simNodes[Math.floor(Math.random() * state.simNodes.length)];
      if (node) {
        log("SIM", `[VIRTUAL ONLY] Simulated frame #${state.simPackets} → ${node.name} (0 bytes sent to radio)`);
      }
    }, 500);
  }

  function stopSimulation() {
    if (state.simTimer) {
      clearInterval(state.simTimer);
      state.simTimer = null;
      log("SIM", "Stopped virtual simulation.");
    }
    state.simRate = 0;
    $("simRateVal").textContent = "0";
    $("startSimBtn").disabled = false;
    $("stopSimBtn").disabled = true;
    simStatePill.style.display = "none";
  }

  function resetSimulation() {
    stopSimulation();
    state.simPackets = 0;
    state.simNodes = [];
    $("simPacketCount").textContent = "0";
    $("simTargetCount").textContent = "0";
    $("simRateVal").textContent = "0";
    log("INFO", "Reset virtual simulation counters.");
  }

  // Emergency STOP
  function emergencyStop() {
    stopSimulation();
    disconnectGatt();
    log("WARN", "EMERGENCY STOP activated — all active GATT sessions and virtual simulations halted.");
  }

  // Radar animation
  function drawRadar() {
    const w = radarCanvas.width;
    const h = radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2 - 14;

    radarCtx.clearRect(0, 0, w, h);

    // Rings
    radarCtx.strokeStyle = "rgba(255, 30, 60, 0.24)";
    radarCtx.lineWidth = 1;
    [0.33, 0.66, 1].forEach((m) => {
      radarCtx.beginPath();
      radarCtx.arc(cx, cy, r * m, 0, Math.PI * 2);
      radarCtx.stroke();
    });

    // Crosshair
    radarCtx.beginPath();
    radarCtx.moveTo(cx - r, cy);
    radarCtx.lineTo(cx + r, cy);
    radarCtx.moveTo(cx, cy - r);
    radarCtx.lineTo(cx, cy + r);
    radarCtx.stroke();

    // Sweep
    const grad = radarCtx.createConicGradient(state.radarAngle, cx, cy);
    grad.addColorStop(0, "rgba(255, 30, 60, 0.36)");
    grad.addColorStop(0.18, "rgba(255, 30, 60, 0.0)");
    grad.addColorStop(1, "rgba(255, 30, 60, 0.0)");
    radarCtx.fillStyle = grad;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, r, 0, Math.PI * 2);
    radarCtx.fill();

    // Real BLE dots (neon blue)
    state.devices.forEach((d) => {
      const x = cx + Math.cos(d.angle) * (r * d.dist);
      const y = cy + Math.sin(d.angle) * (r * d.dist);
      radarCtx.fillStyle = "#00d2ff";
      radarCtx.shadowColor = "#00d2ff";
      radarCtx.shadowBlur = 10;
      radarCtx.beginPath();
      radarCtx.arc(x, y, 5, 0, Math.PI * 2);
      radarCtx.fill();
      radarCtx.shadowBlur = 0;
    });

    // Virtual SIM dots (neon red)
    state.simNodes.forEach((n) => {
      const x = cx + Math.cos(n.angle) * (r * n.dist);
      const y = cy + Math.sin(n.angle) * (r * n.dist);
      radarCtx.fillStyle = "#ff1e3c";
      radarCtx.shadowColor = "#ff1e3c";
      radarCtx.shadowBlur = 10;
      radarCtx.beginPath();
      radarCtx.arc(x, y, 4.5, 0, Math.PI * 2);
      radarCtx.fill();
      radarCtx.shadowBlur = 0;
    });

    $("radarCountLabel").textContent = `${state.devices.length + state.simNodes.length} nodes`;
    state.radarAngle = (state.radarAngle + 0.03) % (Math.PI * 2);
    requestAnimationFrame(drawRadar);
  }

  // Event bindings
  $("scanDeviceBtn").addEventListener("click", scanRealDevice);
  $("clearDevicesBtn").addEventListener("click", () => {
    state.devices = [];
    renderDevices();
    log("INFO", "Cleared discovered device list.");
  });
  $("connectGattBtn").addEventListener("click", () => inspectDevice(null));
  $("disconnectGattBtn").addEventListener("click", disconnectGatt);
  $("runAuditBtn").addEventListener("click", runAudit);
  $("exportMdBtn").addEventListener("click", () => {
    downloadFile("ths-ble-security-report.md", buildAuditMarkdown(), "text/markdown");
    log("OK", "Downloaded ths-ble-security-report.md.");
  });
  $("exportJsonBtn").addEventListener("click", () => {
    if (state.lastAudit.length === 0) runAudit();
    downloadFile(
      "ths-ble-security-report.json",
      JSON.stringify({ generatedAt: new Date().toISOString(), findings: state.lastAudit }, null, 2),
      "application/json"
    );
    log("OK", "Downloaded ths-ble-security-report.json.");
  });
  $("startSimBtn").addEventListener("click", startSimulation);
  $("stopSimBtn").addEventListener("click", stopSimulation);
  $("resetSimBtn").addEventListener("click", resetSimulation);
  $("emergencyStopBtn").addEventListener("click", emergencyStop);
  $("clearLogsBtn").addEventListener("click", () => {
    state.logs = [];
    renderLogs();
  });
  logFilter.addEventListener("change", renderLogs);

  // Init
  log("INFO", "TEO HACKS STUDIOS — BLUETOOTH LE LAB initialized.");
  detectCapabilities();
  runAuditSilent();
  requestAnimationFrame(drawRadar);

  function runAuditSilent() {
    auditChecklist.innerHTML =
      '<div class="check-item"><div><strong>Ready</strong><div style="color:var(--muted);margin-top:3px;">Check the authorization box above and click "Run Defensive Audit".</div></div><span class="badge">IDLE</span></div>';
  }
})();
