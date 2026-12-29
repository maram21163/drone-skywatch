/* ============================================================
   AERO — Drone Control Center
   app.js
   ============================================================ */

// ============================================================
// WINDOW MANAGER
// ============================================================
let zTop = 20;

function focusWin(id) {
  document.querySelectorAll('.win').forEach(w => w.classList.remove('focused'));
  const el = document.getElementById(id);
  if (!el) return;
  zTop++;
  el.style.zIndex = zTop;
  el.classList.add('focused');
}

function closeWin(id) {
  document.getElementById(id).classList.add('minimized');
  const btn = document.getElementById('tb-' + id.replace('win-', ''));
  if (btn) btn.classList.add('minimized');
}

function minWin(id, tbId) {
  document.getElementById(id).classList.add('minimized');
  document.getElementById(tbId).classList.add('minimized');
}

function toggleWin(id) {
  const el    = document.getElementById(id);
  const tbId  = 'tb-' + id.replace('win-', '');
  const btn   = document.getElementById(tbId);
  if (el.classList.contains('minimized')) {
    el.classList.remove('minimized');
    if (btn) btn.classList.remove('minimized');
    focusWin(id);
    if (id === 'win-map') setTimeout(() => map.invalidateSize(), 50);
  } else {
    el.classList.add('minimized');
    if (btn) btn.classList.add('minimized');
  }
}

function maxWin(id) {
  const el = document.getElementById(id);
  if (el.dataset.maximized) {
    el.style.left   = el.dataset.ox;
    el.style.top    = el.dataset.oy;
    el.style.width  = el.dataset.ow;
    el.style.height = el.dataset.oh;
    delete el.dataset.maximized;
  } else {
    el.dataset.ox = el.style.left;
    el.dataset.oy = el.style.top;
    el.dataset.ow = el.style.width;
    el.dataset.oh = el.style.height;
    el.style.left   = '4px';
    el.style.top    = '4px';
    el.style.width  = (window.innerWidth - 8) + 'px';
    el.style.height = (window.innerHeight - 48 - 8) + 'px';
    el.dataset.maximized = '1';
  }
  if (id === 'win-map') setTimeout(() => map.invalidateSize(), 50);
  focusWin(id);
}

// Drag windows
document.querySelectorAll('.win-header').forEach(h => {
  let sx, sy, ox, oy;
  h.addEventListener('mousedown', e => {
    if (e.target.classList.contains('win-dot')) return;
    const win = document.getElementById(h.dataset.win);
    focusWin(h.dataset.win);
    sx = e.clientX; sy = e.clientY;
    ox = parseInt(win.style.left) || 0;
    oy = parseInt(win.style.top)  || 0;
    const onMove = ev => {
      win.style.left = Math.max(0, ox + ev.clientX - sx) + 'px';
      win.style.top  = Math.max(0, oy + ev.clientY - sy) + 'px';
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
});

// Resize windows
document.querySelectorAll('.resize-handle').forEach(r => {
  let sx, sy, ow, oh;
  r.addEventListener('mousedown', e => {
    e.stopPropagation();
    const win = document.getElementById(r.dataset.win);
    focusWin(r.dataset.win);
    sx = e.clientX; sy = e.clientY;
    ow = win.offsetWidth; oh = win.offsetHeight;
    const onMove = ev => {
      const nw = Math.max(280, ow + ev.clientX - sx);
      const nh = Math.max(200, oh + ev.clientY - sy);
      win.style.width  = nw + 'px';
      win.style.height = nh + 'px';
      if (r.dataset.win === 'win-map') map.invalidateSize();
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
});

// Focus window on click
document.querySelectorAll('.win').forEach(w => {
  w.addEventListener('mousedown', () => focusWin(w.id));
});

// ============================================================
// CLOCK
// ============================================================
setInterval(() => {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('fr-FR');
}, 1000);

// ============================================================
// MAP
// ============================================================
const map = L.map('map', { zoomControl: true }).setView([36.8065, 10.1815], 14);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© OpenStreetMap'
}).addTo(map);

// Dark tile filter
const tileStyle = document.createElement('style');
tileStyle.textContent =
  '.leaflet-tile { filter: brightness(0.55) saturate(0.4) hue-rotate(190deg) invert(0.88); }';
document.head.appendChild(tileStyle);

// Drone icon
const droneIcon = L.divIcon({
  html: `<div style="
    width:34px; height:34px;
    background:rgba(0,207,255,0.1);
    border:2px solid #00cfff;
    border-radius:50%;
    display:flex; align-items:center; justify-content:center;
    font-size:17px;
    box-shadow:0 0 18px rgba(0,207,255,0.7);
    animation:gi 1.6s ease-in-out infinite alternate;
  ">🚁</div>
  <style>
    @keyframes gi {
      from { box-shadow: 0 0 8px  rgba(0,207,255,0.4); }
      to   { box-shadow: 0 0 22px rgba(0,207,255,1);   }
    }
  </style>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
  className: ''
});

let dronePos  = [36.8065, 10.1815];
let droneMark = L.marker(dronePos, { icon: droneIcon }).addTo(map);
let pathPts   = [dronePos];
let polyline  = L.polyline(pathPts, {
  color: '#00cfff', weight: 2, opacity: 0.7, dashArray: '6,5'
}).addTo(map);

// History state
let historyData = [];
let startTime   = Date.now();
let totalDist   = 0;

// Haversine distance (metres)
function haverDist(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const x = Math.sin(dLat / 2) ** 2 +
            Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function moveDroneTo(lat, lng) {
  const prev = dronePos;
  dronePos = [lat, lng];
  droneMark.setLatLng(dronePos);
  pathPts.push(dronePos);
  polyline.setLatLngs(pathPts);

  const d = haverDist(prev, dronePos);
  totalDist += d;

  const t = new Date();
  historyData.push({ lat, lng, time: t, dist: Math.round(totalDist) });

  document.getElementById('coord-chip').textContent =
    `${lat.toFixed(4)}° N · ${lng.toFixed(4)}° E`;

  renderHistory();
  updateHistStats();
}

map.on('click', e => moveDroneTo(e.latlng.lat, e.latlng.lng));

function clearPath() {
  pathPts = [dronePos];
  polyline.setLatLngs(pathPts);
}

function centerDrone() {
  map.setView(dronePos, 14);
  const winMap = document.getElementById('win-map');
  const tbMap  = document.getElementById('tb-map');
  winMap.classList.remove('minimized');
  tbMap.classList.remove('minimized');
  focusWin('win-map');
  setTimeout(() => map.invalidateSize(), 50);
}

let recActive = false;
function toggleRec() { recActive = !recActive; }

function emergency() {
  if (confirm('⚠ Confirmer atterrissage d\'urgence ?')) {
    alert('🛬 Urgence activée !');
  }
}

// ============================================================
// HISTORY PANEL
// ============================================================
function renderHistory() {
  const filter = (document.getElementById('hist-filter').value || '').toLowerCase();
  const list   = document.getElementById('hist-list');
  list.innerHTML = '';

  const filtered = historyData.filter(e =>
    `${e.lat.toFixed(4)},${e.lng.toFixed(4)}`.includes(filter)
  );

  filtered.slice().reverse().forEach((e, ri) => {
    const i   = filtered.length - 1 - ri;
    const div = document.createElement('div');
    div.className =
      'hist-entry' +
      (i === 0                    ? ' he-start' :
       i === filtered.length - 1  ? ' he-end'   : '');

    div.innerHTML = `
      <span class="he-idx">#${i + 1}</span>
      <span class="he-coords">${e.lat.toFixed(4)}, ${e.lng.toFixed(4)}</span>
      <span class="he-time">${e.time.toLocaleTimeString('fr-FR')}</span>
      <span class="he-dist">${e.dist}m</span>
    `;

    div.addEventListener('click', () => {
      map.setView([e.lat, e.lng], 15);
      focusWin('win-map');
    });

    list.appendChild(div);
  });
}

function filterHistory() { renderHistory(); }

function clearHistory() {
  historyData = [];
  totalDist   = 0;
  startTime   = Date.now();
  clearPath();
  renderHistory();
  updateHistStats();
}

function updateHistStats() {
  document.getElementById('hs-pts').textContent = historyData.length;
  document.getElementById('hs-dist').textContent =
    totalDist > 1000
      ? (totalDist / 1000).toFixed(1) + 'km'
      : Math.round(totalDist) + 'm';

  const secs = Math.floor((Date.now() - startTime) / 1000);
  document.getElementById('hs-dur').textContent =
    secs < 60
      ? secs + 's'
      : Math.floor(secs / 60) + 'm' + String(secs % 60).padStart(2, '0') + 's';
}

setInterval(updateHistStats, 1000);

// ============================================================
// ESP32 CAM FEED
// ============================================================
window.addEventListener('load', () => {
  const img = document.getElementById('esp-stream');
  if (img) {
    img.src = 'http://ADRESSE_ESP32:81/stream';
  }

  // ✅ FIX : s'assurer que la fenêtre DHT22 est visible au démarrage
  const ws = document.getElementById('win-sensor');
  if (ws) ws.classList.remove('minimized');
});

let vidSecs = 0;
setInterval(() => {
  vidSecs++;
  const h = String(Math.floor(vidSecs / 3600)).padStart(2, '0');
  const m = String(Math.floor((vidSecs % 3600) / 60)).padStart(2, '0');
  const s = String(vidSecs % 60).padStart(2, '0');
  document.getElementById('vid-ts').textContent = `${h}:${m}:${s}`;
}, 1000);

// ============================================================
// GPS RÉEL — Polling serveur Python /latest
// ============================================================
const GPS_SERVER = 'http://ADRESSE_DU_PC:5000';

let altVal    = 0;
let gpsActive = false;

function updateTelemetryFromGPS(data) {
  const a   = data.alt   !== undefined ? Math.round(data.alt)          : 0;
  const sp  = data.speed !== undefined ? (data.speed / 3.6).toFixed(1) : '0.0';
  const sa  = data.sat   !== undefined ? data.sat                      : 0;
  const lat = data.lat   !== undefined ? data.lat                      : 0;
  const lng = data.lng   !== undefined ? data.lng                      : 0;

  // ✅ FIX : vérifier explicitement null/undefined — 0 est une valeur valide pour GPS
  //          mais on accepte aussi les vraies valeurs de temp/hum (même 0)
  const hasTmp = data.temp !== undefined && data.temp !== null;
  const hasHum = data.hum  !== undefined && data.hum  !== null;
  const tmp = hasTmp ? parseFloat(data.temp) : null;
  const hum = hasHum ? parseFloat(data.hum)  : null;

  altVal = a;
  const sigBars = Math.min(5, Math.floor(sa / 2));

  // ── Altitude ──
  const tcAlt = document.getElementById('tc-alt');
  if (tcAlt) tcAlt.className = 'tc' + (a < 15 ? ' warn' : '');
  const tAlt = document.getElementById('t-alt');
  if (tAlt) tAlt.textContent = a;
  const tbAlt = document.getElementById('tb-alt');
  if (tbAlt) tbAlt.style.width = (Math.min(a, 120) / 120 * 100) + '%';

  // ── Mini métriques GPS ──
  const tSpeed = document.getElementById('t-speed');
  if (tSpeed) tSpeed.textContent = sp + ' m/s';
  const tDist = document.getElementById('t-dist');
  if (tDist) tDist.textContent = Math.round(totalDist) + ' m';
  const tSats = document.getElementById('t-sats');
  if (tSats) tSats.textContent = sa;

  // ── Barres signal ──
  document.querySelectorAll('#sig-bars .sig-bar').forEach((bar, i) => {
    bar.classList.toggle('on', i < sigBars);
  });

  // ── Température DHT22 ──
  if (hasTmp && !isNaN(tmp)) {
    const tTemp = document.getElementById('t-temp');
    if (tTemp) {
      tTemp.textContent = tmp.toFixed(1);
      const tColor = tmp < 20 ? 'var(--accent)' : tmp < 35 ? 'var(--ok)' : tmp < 42 ? 'var(--warn)' : 'var(--danger)';
      tTemp.style.color = tColor;

      const tbTemp = document.getElementById('tb-temp');
      if (tbTemp) { tbTemp.style.width = (Math.min(tmp, 50) / 50 * 100) + '%'; tbTemp.style.background = tColor; }

      const tScale = Math.min(Math.max(tmp / 50, 0.05), 1);
      const tFill  = document.getElementById('thermo-fill');
      const tBulb  = document.getElementById('thermo-bulb');
      const tBulb2 = document.getElementById('thermo-bulb2');
      if (tFill)  { tFill.style.transform = `scaleY(${tScale})`; tFill.setAttribute('fill', tColor); }
      if (tBulb)  tBulb.setAttribute('fill', tColor);
      if (tBulb2) tBulb2.setAttribute('fill', tColor);

      const tStatus = tmp < 20 ? '❄ FROID' : tmp < 35 ? '✅ NORMAL' : tmp < 42 ? '⚠ CHAUD' : '🔥 CRITIQUE';
      const tempStatus = document.getElementById('temp-status');
      if (tempStatus) tempStatus.textContent = tStatus;

      const scTemp = document.getElementById('sc-temp');
      if (scTemp) scTemp.style.borderColor =
        tmp >= 42 ? 'rgba(255,61,90,0.5)' : tmp >= 35 ? 'rgba(255,170,0,0.5)' : 'var(--border)';
    }
  }

  // ── Humidité DHT22 ──
  if (hasHum && !isNaN(hum)) {
    const tHum = document.getElementById('t-hum');
    if (tHum) {
      tHum.textContent = hum.toFixed(1);
      const hColor = hum < 30 ? 'var(--warn)' : hum < 70 ? 'var(--accent)' : 'var(--ok)';
      tHum.style.color = hColor;

      const tbHum = document.getElementById('tb-hum');
      if (tbHum) { tbHum.style.width = hum + '%'; tbHum.style.background = hColor; }

      const hScale = Math.min(Math.max(hum / 100, 0.05), 1);
      const dFill  = document.getElementById('drop-fill');
      if (dFill) { dFill.style.transform = `scaleY(${hScale})`; dFill.setAttribute('fill', hColor); }

      const hStatus = hum < 30 ? '🏜 SEC' : hum < 60 ? '✅ NORMAL' : hum < 80 ? '💧 HUMIDE' : '🌊 SATURÉ';
      const humStatus = document.getElementById('hum-status');
      if (humStatus) humStatus.textContent = hStatus;

      const scHum = document.getElementById('sc-hum');
      if (scHum) scHum.style.borderColor =
        hum >= 80 ? 'rgba(0,207,255,0.5)' : hum < 30 ? 'rgba(255,170,0,0.5)' : 'var(--border)';
    }
  }

  // ── Déplacer le drone (seulement si GPS valide) ──
  if (lat !== 0 && lng !== 0) {
    const prev = dronePos;
    if (Math.abs(lat - prev[0]) > 0.000005 || Math.abs(lng - prev[1]) > 0.000005) {
      moveDroneTo(lat, lng);
    }
    document.getElementById('coord-chip').textContent =
      `${lat.toFixed(4)}° N · ${lng.toFixed(4)}° E`;
  }

  // ── Statut GPS taskbar ──
  const statusEl  = document.querySelector('.status');
  const hasSignal = sa > 0 && lat !== 0;
  gpsActive = hasSignal;
  if (statusEl) {
    statusEl.style.color = hasSignal ? 'var(--ok)' : 'var(--warn)';
    statusEl.innerHTML   = `<div class="sdot"></div>${hasSignal ? 'GPS OK' : 'PAS DE GPS'}`;
  }
}

async function pollGPS() {
  try {
    const res  = await fetch(`${GPS_SERVER}/latest`, {
      signal: AbortSignal.timeout(4000),  // ← 4s au lieu de 2s
      mode: 'cors'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    console.log('📡 /latest reçu :', data);
    updateTelemetryFromGPS(data);
  } catch (e) {
    console.warn('❌ Erreur pollGPS :', e.message);
    document.querySelectorAll('#sig-bars .sig-bar').forEach(b => b.classList.remove('on'));
    const statusEl = document.querySelector('.status');
    if (statusEl) {
      statusEl.style.color = 'var(--danger)';
      statusEl.innerHTML   = '<div class="sdot"></div>HORS LIGNE';
    }
  }
}

// Poll toutes les 2 secondes
setInterval(pollGPS, 2000);
pollGPS(); // appel immédiat au chargement

// ============================================================
// KEYBOARD CONTROLS
// ============================================================
const STEP = 0.0005;

document.addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const k = e.key;

  if (k === 'ArrowUp')    { e.preventDefault(); moveDroneTo(dronePos[0] + STEP, dronePos[1]); }
  if (k === 'ArrowDown')  { e.preventDefault(); moveDroneTo(dronePos[0] - STEP, dronePos[1]); }
  if (k === 'ArrowLeft')  { e.preventDefault(); moveDroneTo(dronePos[0], dronePos[1] - STEP); }
  if (k === 'ArrowRight') { e.preventDefault(); moveDroneTo(dronePos[0], dronePos[1] + STEP); }

  if (k === 'w' || k === 'W') {
    altVal = Math.min(altVal + 5, 120);
    document.getElementById('t-alt').textContent = altVal;
    document.getElementById('tb-alt').style.width = (altVal / 120 * 100) + '%';
  }
  if (k === 's' && !e.ctrlKey) {
    altVal = Math.max(altVal - 5, 0);
    document.getElementById('t-alt').textContent = altVal;
    document.getElementById('tb-alt').style.width = (altVal / 120 * 100) + '%';
  }

  if (k === 'c' || k === 'C') centerDrone();
  if (k === 'x' || k === 'X') emergency();
});

// D-pad buttons
document.getElementById('dp-f').addEventListener('click', () => moveDroneTo(dronePos[0] + STEP, dronePos[1]));
document.getElementById('dp-b').addEventListener('click', () => moveDroneTo(dronePos[0] - STEP, dronePos[1]));
document.getElementById('dp-l').addEventListener('click', () => moveDroneTo(dronePos[0], dronePos[1] - STEP));
document.getElementById('dp-r').addEventListener('click', () => moveDroneTo(dronePos[0], dronePos[1] + STEP));

document.getElementById('dp-u').addEventListener('click', () => {
  altVal = Math.min(altVal + 5, 120);
  document.getElementById('t-alt').textContent = altVal;
  document.getElementById('tb-alt').style.width = (altVal / 120 * 100) + '%';
});

document.getElementById('dp-d').addEventListener('click', () => {
  altVal = Math.max(altVal - 5, 0);
  document.getElementById('t-alt').textContent = altVal;
  document.getElementById('tb-alt').style.width = (altVal / 120 * 100) + '%';
});

// ============================================================
// LOGIN
// ============================================================
function login() {
  const user = document.getElementById("username").value;
  const pass = document.getElementById("password").value;

  const correctUser = "maram";
  const correctPass = "2026";

  if (user === correctUser && pass === correctPass) {
    document.getElementById("login-screen").style.display = "none";
  } else {
    document.getElementById("error").textContent = "Identifiant ou mot de passe incorrect";
  }
}