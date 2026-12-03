/**
 * TINY ROBO – Interactive Smart Robot Pet Controller
 * Hardware: ESP32 DevKit V1 + SSD1306 128x64 OLED (SDA 21, SCL 22) + TTP223 (GPIO 27)
 * Protocol: Web Bluetooth API (BLE) with JSON Payloads + Android Companion Bridge
 */

'use strict';

// ============================================================================
// 1. BLE CONSTANTS & HARDWARE CONFIGURATION
// ============================================================================
const BLE_CONFIG = {
  DEVICE_NAME_PREFIX: 'NEXA',
  SERVICE_UUID: '12345678-1234-5678-1234-56789abcdef0',
  WRITE_CHAR_UUID: '12345678-1234-5678-1234-56789abcdef1',
  NOTIFY_CHAR_UUID: '12345678-1234-5678-1234-56789abcdef2'
};

const STORAGE_KEY = 'tiny_robo_settings_v1';

const MANUAL_SCREENS = ['pet', 'music', 'app', 'notifications', 'clock'];

const MOOD_META = {
  happy:     { label: 'Happy 😊',     mouth: 'M120 120 Q130 130 140 120', eyeRy: 14, eyeRx: 11, blush: 0.28, hearts: false, symbol: '' },
  love:      { label: 'Love 😍',      mouth: 'M121 121 Q130 132 139 121', eyeRy: 0,  eyeRx: 0,  blush: 0.75, hearts: true,  symbol: '♥' },
  blushing:  { label: 'Blushing 🥰',  mouth: 'M122 122 Q130 128 138 122', eyeRy: 11, eyeRx: 11, blush: 0.90, hearts: true,  symbol: '✨' },
  shy:       { label: 'Shy 😳',       mouth: 'M124 124 L136 124',         eyeRy: 10, eyeRx: 9,  blush: 0.80, hearts: false, symbol: '💧' },
  sleepy:    { label: 'Sleepy 😴',    mouth: 'M125 123 A4 4 0 1 0 135 123', eyeRy: 2.5, eyeRx: 12, blush: 0.2, hearts: false, symbol: 'Zzz' },
  angry:     { label: 'Angry 😠',     mouth: 'M120 127 Q130 119 140 127', eyeRy: 11, eyeRx: 11, blush: 0.1,  hearts: false, symbol: '💢' },
  surprised: { label: 'Surprised 😲', mouth: 'M126 123 A5 6 0 1 0 134 123 A5 6 0 1 0 126 123', eyeRy: 16, eyeRx: 13, blush: 0.2, hearts: false, symbol: '!' },
  wink:      { label: 'Wink 😉',      mouth: 'M120 120 Q130 130 140 119', eyeRy: 14, eyeRx: 11, blush: 0.45, hearts: false, symbol: '★', winkRight: true },
  excited:   { label: 'Excited 🤩',   mouth: 'M118 119 Q130 135 142 119 Z', eyeRy: 15, eyeRx: 12, blush: 0.55, hearts: false, symbol: '✦' },
  sad:       { label: 'Sad 🥺',       mouth: 'M120 128 Q130 120 140 128', eyeRy: 13, eyeRx: 11, blush: 0.15, hearts: false, symbol: '😢' }
};

const APP_ICONS = {
  instagram: '📸',
  whatsapp: '💬',
  youtube: '▶️',
  spotify: '🎧',
  chrome: '🌐',
  telegram: '✈️',
  discord: '🎮'
};

// ============================================================================
// 2. APPLICATION STATE
// ============================================================================
const defaultSettings = {
  touchEnabled: true,
  autoBlink: true,
  musicDisplay: true,
  notifDisplay: true,
  defaultMood: 'happy',
  theme: 'pastel-pink',
  autoReconnect: true
};

const state = {
  settings: { ...defaultSettings },
  ble: {
    supported: Boolean(navigator.bluetooth),
    device: null,
    server: null,
    writeChar: null,
    notifyChar: null,
    connected: false,
    connecting: false,
    manualDisconnect: false
  },
  demoMode: false,
  mood: 'happy',
  displayMode: 'auto', // 'auto' | 'manual'
  manualScreen: 'pet',
  battery: null,
  companionConnected: false,
  music: {
    title: '',
    artist: '',
    playing: false,
    artwork: ''
  },
  activeApp: {
    name: '',
    packageName: ''
  },
  notifications: [],
  petTapTimestamps: [],
  blinkTimer: null,
  writeQueue: Promise.resolve()
};

// ============================================================================
// 3. DOM REFERENCES
// ============================================================================
const dom = {};

function cacheDom() {
  const ids = [
    'demoModeBtn', 'demoModeLabel', 'bleConnectBtn', 'bleConnectText',
    'statusBanner', 'statusBannerIcon', 'statusBannerText',
    'hwOnlineBadge', 'bleStateBadge', 'batteryBadge', 'phoneLinkBadge',
    'robotStage', 'tinyRoboSvg', 'leftEye', 'rightEye', 'heartEyes',
    'leftBlush', 'rightBlush', 'robotMouth', 'oledSymbol',
    'currentMoodText', 'lastTouchEvent', 'quickPingBtn', 'quickModeBtn', 'quickPetBtn',
    'expressionGrid', 'modeAutoBtn', 'modeManualBtn', 'autoModePanel', 'manualModePanel',
    'musicStatusPill', 'albumArtImg', 'albumArtPlaceholder', 'songTitleText',
    'songArtistText', 'musicStateTag', 'musicOledSyncTag',
    'appBridgeStatus', 'activeAppIcon', 'activeAppName', 'activeAppPackage',
    'companionJsonInput', 'injectCompanionBtn',
    'clearNotifsBtn', 'latestNotifBanner', 'latestNotifApp', 'latestNotifText',
    'notifCountBadge', 'notifHistoryList',
    'setTouchEnabled', 'setAutoBlink', 'setMusicDisplay', 'setNotifDisplay',
    'setDefaultMood', 'setTheme', 'setAutoReconnect', 'settingsDisconnectBtn',
    'resetSettingsBtn', 'clearLogBtn', 'bleLogOutput'
  ];
  ids.forEach((id) => {
    dom[id] = document.getElementById(id);
  });
}

// ============================================================================
// 4. LOGGING & LOCALSTORAGE PERSISTENCE
// ============================================================================
function logBle(direction, message) {
  const now = new Date().toLocaleTimeString();
  const line = `[${now}] [${direction}] ${message}`;
  dom.bleLogOutput.textContent += `\n${line}`;
  dom.bleLogOutput.scrollTop = dom.bleLogOutput.scrollHeight;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      state.settings = { ...defaultSettings, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('Could not read LocalStorage settings:', err);
  }
  applySettingsToUI();
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
  } catch (err) {
    console.warn('Could not save LocalStorage settings:', err);
  }
}

function applySettingsToUI() {
  dom.setTouchEnabled.checked = state.settings.touchEnabled;
  dom.setAutoBlink.checked = state.settings.autoBlink;
  dom.setMusicDisplay.checked = state.settings.musicDisplay;
  dom.setNotifDisplay.checked = state.settings.notifDisplay;
  dom.setDefaultMood.value = state.settings.defaultMood;
  dom.setTheme.value = state.settings.theme;
  dom.setAutoReconnect.checked = state.settings.autoReconnect;

  document.body.setAttribute('data-theme', state.settings.theme);
  setupAutoBlink();
}

// ============================================================================
// 5. WEB BLUETOOTH (ESP32 NEXA) INTEGRATION
// ============================================================================
async function connectToNexa() {
  if (!state.ble.supported) {
    updateStatusBanner(
      'error',
      '⚠️',
      'Web Bluetooth is not supported in this browser. Use Android Chrome or Desktop Chrome over HTTPS.'
    );
    logBle('ERR', 'navigator.bluetooth is undefined.');
    return;
  }

  if (state.ble.connected) {
    disconnectNexa(true);
    return;
  }

  try {
    state.ble.connecting = true;
    state.ble.manualDisconnect = false;
    updateConnectionUI();
    updateStatusBanner('disconnected', '🔍', 'Scanning for ESP32 device starting with "NEXA"...');
    logBle('BLE', `Requesting device with namePrefix="${BLE_CONFIG.DEVICE_NAME_PREFIX}"`);

    const device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: BLE_CONFIG.DEVICE_NAME_PREFIX }],
      optionalServices: [BLE_CONFIG.SERVICE_UUID]
    });

    state.ble.device = device;
    device.removeEventListener('gattserverdisconnected', onBleDisconnected);
    device.addEventListener('gattserverdisconnected', onBleDisconnected);

    await establishGattConnection(device);
  } catch (error) {
    state.ble.connecting = false;
    state.ble.connected = false;
    updateConnectionUI();

    if (error.name === 'NotFoundError') {
      updateStatusBanner('disconnected', '🔌', 'Device selection cancelled. No NEXA robot connected.');
      logBle('BLE', 'User cancelled Bluetooth chooser.');
    } else {
      updateStatusBanner('error', '❌', `BLE Error: ${error.message}`);
      logBle('ERR', error.message);
    }
  }
}

async function establishGattConnection(device) {
  logBle('BLE', `Connecting GATT server on ${device.name || 'NEXA'}...`);
  const server = await device.gatt.connect();
  state.ble.server = server;

  const service = await server.getPrimaryService(BLE_CONFIG.SERVICE_UUID);
  const writeChar = await service.getCharacteristic(BLE_CONFIG.WRITE_CHAR_UUID);
  state.ble.writeChar = writeChar;

  // Attempt to subscribe to Notify Characteristic for touch/battery/status telemetry
  try {
    const notifyChar = await service.getCharacteristic(BLE_CONFIG.NOTIFY_CHAR_UUID);
    await notifyChar.startNotifications();
    notifyChar.removeEventListener('characteristicvaluechanged', onBleNotification);
    notifyChar.addEventListener('characteristicvaluechanged', onBleNotification);
    state.ble.notifyChar = notifyChar;
    logBle('BLE', 'Subscribed to ESP32 notify characteristic (...def2).');
  } catch (notifyErr) {
    logBle('WARN', `Notify characteristic unavailable (${notifyErr.message}). Write-only mode active.`);
  }

  state.ble.connecting = false;
  state.ble.connected = true;

  // Disable demo mode automatically when real hardware connects
  if (state.demoMode) {
    setDemoMode(false, false);
  }

  updateConnectionUI();
  updateStatusBanner('connected', '💚', `Connected to ${device.name || 'NEXA'} via Web Bluetooth!`);
  logBle('BLE', `Connected & Ready (${device.name}).`);

  // Sync initial settings & current mood to ESP32
  await sendSettingsSync();
  await sendBleJson({ type: 'mood', value: state.mood });
}

function disconnectNexa(isManual = true) {
  state.ble.manualDisconnect = isManual;
  if (state.ble.device && state.ble.device.gatt.connected) {
    state.ble.device.gatt.disconnect();
  }
  state.ble.connected = false;
  state.ble.connecting = false;
  state.ble.writeChar = null;
  state.ble.notifyChar = null;
  state.battery = null;
  updateConnectionUI();
  updateStatusBanner('disconnected', '🔌', 'Disconnected from NEXA ESP32.');
  logBle('BLE', 'Disconnected from ESP32.');
}

async function onBleDisconnected() {
  state.ble.connected = false;
  state.ble.connecting = false;
  state.ble.writeChar = null;
  state.ble.notifyChar = null;
  state.battery = null;
  updateConnectionUI();

  if (!state.ble.manualDisconnect && state.settings.autoReconnect && state.ble.device) {
    updateStatusBanner('error', '🔄', 'Connection lost! Attempting automatic reconnect to NEXA...');
    logBle('WARN', 'Unexpected BLE disconnect. Retrying in 2s...');
    setTimeout(async () => {
      if (!state.ble.connected && !state.ble.manualDisconnect && state.ble.device) {
        try {
          state.ble.connecting = true;
          updateConnectionUI();
          await establishGattConnection(state.ble.device);
        } catch (err) {
          state.ble.connecting = false;
          updateConnectionUI();
          updateStatusBanner('disconnected', '🔌', 'Reconnect failed. Robot is offline.');
          logBle('ERR', `Auto-reconnect failed: ${err.message}`);
        }
      }
    }, 2000);
  } else {
    updateStatusBanner('disconnected', '🔌', 'NEXA went offline.');
    logBle('BLE', 'Device disconnected.');
  }
}

/**
 * Queue-safe JSON sender over BLE Write Characteristic
 */
function sendBleJson(payloadObj) {
  const jsonString = JSON.stringify(payloadObj);

  if (!state.ble.connected || !state.ble.writeChar) {
    if (state.demoMode) {
      logBle('DEMO TX', jsonString);
    } else {
      logBle('SKIP TX', `Offline (not sent): ${jsonString}`);
    }
    return Promise.resolve(false);
  }

  const encoder = new TextEncoder();
  const data = encoder.encode(jsonString);

  state.writeQueue = state.writeQueue
    .then(async () => {
      if (state.ble.writeChar.properties.writeWithoutResponse) {
        await state.ble.writeChar.writeValueWithoutResponse(data);
      } else {
        await state.ble.writeChar.writeValue(data);
      }
      logBle('TX → ESP32', jsonString);
      return true;
    })
    .catch((err) => {
      logBle('TX ERR', `${err.message} | Payload: ${jsonString}`);
      return false;
    });

  return state.writeQueue;
}

/**
 * Handle incoming JSON notifications from ESP32 (TTP223 touch, battery, mode changes)
 */
function onBleNotification(event) {
  const decoder = new TextDecoder('utf-8');
  const rawText = decoder.decode(event.target.value).trim();
  logBle('RX ← ESP32', rawText);

  try {
    const msg = JSON.parse(rawText);
    handleIncomingHardwareMessage(msg);
  } catch (err) {
    logBle('WARN', `Non-JSON telemetry received: ${rawText}`);
  }
}

function handleIncomingHardwareMessage(msg) {
  if (!msg || typeof msg !== 'object') return;

  switch (msg.type) {
    case 'touch':
      handlePhysicalTouchEvent(msg.gesture || msg.value);
      break;
    case 'mood':
      if (MOOD_META[msg.value]) {
        setRobotMood(msg.value, false);
      }
      break;
    case 'mode':
      if (msg.value === 'auto' || msg.value === 'manual') {
        setDisplayMode(msg.value, false);
      }
      break;
    case 'screen':
      if (MANUAL_SCREENS.includes(msg.value)) {
        setManualScreen(msg.value, false);
      }
      break;
    case 'battery':
      if (typeof msg.value === 'number') {
        state.battery = Math.max(0, Math.min(100, Math.round(msg.value)));
        updateConnectionUI();
      }
      break;
    case 'status':
      if (typeof msg.battery === 'number') {
        state.battery = Math.max(0, Math.min(100, Math.round(msg.battery)));
      }
      if (msg.mood && MOOD_META[msg.mood]) {
        setRobotMood(msg.mood, false);
      }
      updateConnectionUI();
      break;
    default:
      break;
  }
}

// ============================================================================
// 6. TOUCH INTERACTIONS & EXPRESSIONS ENGINE
// ============================================================================
function setRobotMood(moodKey, syncToHardware = true) {
  if (!MOOD_META[moodKey]) return;
  state.mood = moodKey;
  const meta = MOOD_META[moodKey];

  // Update active button state
  document.querySelectorAll('.expr-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mood === moodKey);
  });

  // Update SVG character classes & features
  dom.tinyRoboSvg.className.baseVal = `robot-svg mood-${moodKey}`;
  dom.currentMoodText.textContent = meta.label;
  dom.robotMouth.setAttribute('d', meta.mouth);
  dom.leftBlush.setAttribute('opacity', String(meta.blush));
  dom.rightBlush.setAttribute('opacity', String(meta.blush));

  if (meta.hearts) {
    dom.heartEyes.setAttribute('opacity', '1');
    dom.leftEye.setAttribute('opacity', '0');
    dom.rightEye.setAttribute('opacity', '0');
  } else {
    dom.heartEyes.setAttribute('opacity', '0');
    dom.leftEye.setAttribute('opacity', '1');
    dom.rightEye.setAttribute('opacity', '1');
    dom.leftEye.setAttribute('rx', String(meta.eyeRx));
    dom.leftEye.setAttribute('ry', String(meta.eyeRy));
    dom.rightEye.setAttribute('rx', String(meta.eyeRx));
    dom.rightEye.setAttribute('ry', String(meta.winkRight ? 2.5 : meta.eyeRy));
  }

  if (meta.symbol) {
    dom.oledSymbol.textContent = meta.symbol;
    dom.oledSymbol.setAttribute('opacity', '1');
  } else {
    dom.oledSymbol.setAttribute('opacity', '0');
  }

  if (syncToHardware) {
    sendBleJson({ type: 'mood', value: moodKey });
  }
}

/**
 * Handles TTP223 GPIO 27 touch gestures reported by ESP32 (or virtual pet taps)
 * - single: Happy
 * - double: Excited
 * - long: Love (or returns to Auto mode if in Manual mode)
 * - pet / repeated: Blushing & heart eyes
 */
function handlePhysicalTouchEvent(gesture) {
  const normalized = String(gesture).toLowerCase();
  const labels = {
    single: 'Single Touch → Happy',
    double: 'Double Touch → Excited',
    long: 'Long Touch → Love',
    pet: 'Repeated Petting → Blushing ❤️',
    repeated: 'Repeated Petting → Blushing ❤️'
  };

  dom.lastTouchEvent.textContent = labels[normalized] || `Touch: ${gesture}`;

  if (state.displayMode === 'manual') {
    if (normalized === 'long') {
      setDisplayMode('auto', true);
      return;
    }
    if (normalized === 'single') {
      const nextIdx = (MANUAL_SCREENS.indexOf(state.manualScreen) + 1) % MANUAL_SCREENS.length;
      setManualScreen(MANUAL_SCREENS[nextIdx], true);
      return;
    }
  }

  if (normalized === 'single') setRobotMood('happy', false);
  else if (normalized === 'double') setRobotMood('excited', false);
  else if (normalized === 'long') setRobotMood('love', false);
  else if (normalized === 'pet' || normalized === 'repeated') setRobotMood('blushing', false);
}

/**
 * Virtual pet gesture detector on the web robot illustration
 */
function triggerVirtualPetTap() {
  const now = Date.now();
  state.petTapTimestamps = state.petTapTimestamps.filter((t) => now - t < 2200);
  state.petTapTimestamps.push(now);

  const count = state.petTapTimestamps.length;
  if (count >= 4) {
    dom.lastTouchEvent.textContent = 'Virtual Petting → Blushing ❤️';
    setRobotMood('blushing', true);
  } else if (count === 2) {
    dom.lastTouchEvent.textContent = 'Virtual Double Tap → Excited 🤩';
    setRobotMood('excited', true);
  } else {
    dom.lastTouchEvent.textContent = 'Virtual Tap → Happy 😊';
    setRobotMood('happy', true);
  }
}

// ============================================================================
// 7. AUTOMATIC + MANUAL OLED DISPLAY MODES
// ============================================================================
function setDisplayMode(mode, syncToHardware = true) {
  state.displayMode = mode;
  const isAuto = mode === 'auto';

  dom.modeAutoBtn.classList.toggle('active', isAuto);
  dom.modeManualBtn.classList.toggle('active', !isAuto);
  dom.autoModePanel.classList.toggle('hidden', !isAuto);
  dom.manualModePanel.classList.toggle('hidden', isAuto);
  dom.quickModeBtn.textContent = isAuto ? '🔄 Mode: AUTO' : '🎛️ Mode: MANUAL';

  if (syncToHardware) {
    sendBleJson({ type: 'mode', value: mode });
  }
}

function setManualScreen(screenKey, syncToHardware = true) {
  if (!MANUAL_SCREENS.includes(screenKey)) return;
  state.manualScreen = screenKey;

  document.querySelectorAll('.screen-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === screenKey);
  });

  if (syncToHardware) {
    sendBleJson({ type: 'screen', value: screenKey });
  }
}

// ============================================================================
// 8. ANDROID COMPANION DATA (MUSIC, ACTIVE APP, NOTIFICATIONS)
// ============================================================================
function processCompanionPayload(payload) {
  if (!payload || typeof payload !== 'object') return;

  state.companionConnected = true;
  dom.phoneLinkBadge.textContent = '📱 Companion: Active';
  dom.phoneLinkBadge.className = 'pill pill-online';

  switch (payload.type) {
    case 'music':
      updateMusicState(payload);
      break;
    case 'app':
      updateActiveAppState(payload);
      break;
    case 'notification':
      addIncomingNotification(payload);
      break;
    case 'heartbeat':
      logBle('PHONE', 'Android companion heartbeat received.');
      break;
    default:
      logBle('WARN', `Unknown companion payload type: ${payload.type}`);
  }
}

function updateMusicState({ title = '', artist = '', playing = false, artwork = '' }) {
  state.music = { title, artist, playing: Boolean(playing), artwork };

  if (!title && !artist) {
    dom.musicStatusPill.textContent = 'No Media';
    dom.musicStatusPill.className = 'pill pill-neutral';
    dom.songTitleText.textContent = 'Waiting for Android MediaSession...';
    dom.songArtistText.textContent = 'Connect Android Companion to forward real playback';
    dom.musicStateTag.textContent = 'Stopped';
    return;
  }

  dom.songTitleText.textContent = title;
  dom.songArtistText.textContent = artist || 'Unknown Artist';
  dom.musicStatusPill.textContent = playing ? '▶ Playing' : '⏸ Paused';
  dom.musicStatusPill.className = playing ? 'pill pill-online' : 'pill pill-neutral';
  dom.musicStateTag.textContent = playing ? 'Playing' : 'Paused';

  if (artwork && (artwork.startsWith('http://') || artwork.startsWith('https://') || artwork.startsWith('data:image/'))) {
    dom.albumArtImg.src = artwork;
    dom.albumArtImg.classList.remove('hidden');
    dom.albumArtPlaceholder.classList.add('hidden');
  } else {
    dom.albumArtImg.classList.add('hidden');
    dom.albumArtPlaceholder.classList.remove('hidden');
  }

  if (state.settings.musicDisplay) {
    dom.musicOledSyncTag.textContent = 'OLED Sync: Active';
    sendBleJson({
      type: 'music',
      title: title.slice(0, 32),
      artist: (artist || '').slice(0, 28),
      playing: Boolean(playing)
    });
  } else {
    dom.musicOledSyncTag.textContent = 'OLED Sync: Disabled in Settings';
  }
}

function updateActiveAppState({ app = '', packageName = '' }) {
  state.activeApp = { name: app, packageName };
  if (!app) return;

  const lower = app.toLowerCase();
  const matchedKey = Object.keys(APP_ICONS).find((k) => lower.includes(k));
  dom.activeAppIcon.textContent = matchedKey ? APP_ICONS[matchedKey] : '📱';
  dom.activeAppName.textContent = app;
  dom.activeAppPackage.textContent = packageName || 'Reported by Android UsageStatsManager';
  dom.appBridgeStatus.textContent = 'Synced';
  dom.appBridgeStatus.className = 'pill pill-online';

  sendBleJson({
    type: 'app',
    app: app.slice(0, 24)
  });
}

function addIncomingNotification({ app = 'Android', title = '', text = '' }) {
  const preview = [title, text].filter(Boolean).join(': ') || 'New notification';
  const entry = {
    id: Date.now(),
    app,
    preview,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };

  state.notifications.unshift(entry);
  if (state.notifications.length > 25) state.notifications.pop();

  renderNotifications();

  if (state.settings.notifDisplay) {
    sendBleJson({
      type: 'notification',
      app: app.slice(0, 20),
      text: preview.slice(0, 48)
    });
  }
}

function renderNotifications() {
  dom.notifCountBadge.textContent = String(state.notifications.length);

  if (state.notifications.length === 0) {
    dom.latestNotifBanner.classList.add('empty');
    dom.latestNotifApp.textContent = 'No notifications received';
    dom.latestNotifText.textContent = 'Incoming alerts from Android Companion will appear here and alert NEXA.';
    dom.notifHistoryList.innerHTML = '<li class="notif-empty-item">History is empty.</li>';
    return;
  }

  const latest = state.notifications[0];
  dom.latestNotifBanner.classList.remove('empty');
  dom.latestNotifApp.textContent = `${latest.app} • ${latest.time}`;
  dom.latestNotifText.textContent = latest.preview;

  dom.notifHistoryList.innerHTML = state.notifications
    .map(
      (item) => `
      <li>
        <div class="notif-item-top">
          <span>${escapeHtml(item.app)}</span>
          <span>${escapeHtml(item.time)}</span>
        </div>
        <div>${escapeHtml(item.preview)}</div>
      </li>
    `
    )
    .join('');
}

// ============================================================================
// 9. SETTINGS SYNC & DEMO PREVIEW MODE
// ============================================================================
function sendSettingsSync() {
  return sendBleJson({
    type: 'settings',
    touch: state.settings.touchEnabled,
    blink: state.settings.autoBlink,
    music: state.settings.musicDisplay,
    notif: state.settings.notifDisplay,
    idleMood: state.settings.defaultMood
  });
}

function setupAutoBlink() {
  if (state.blinkTimer) {
    clearInterval(state.blinkTimer);
    state.blinkTimer = null;
  }
  if (!state.settings.autoBlink) return;

  state.blinkTimer = setInterval(() => {
    if (state.mood === 'sleepy' || state.mood === 'love' || state.mood === 'blushing') return;
    dom.tinyRoboSvg.classList.add('blink');
    setTimeout(() => dom.tinyRoboSvg.classList.remove('blink'), 150);
  }, 3800);
}

/**
 * Honest UI Preview Mode: clearly labeled as simulated preview, never faking hardware telemetry
 */
function setDemoMode(enabled, updateBanner = true) {
  state.demoMode = enabled;
  dom.demoModeBtn.classList.toggle('active', enabled);
  dom.demoModeLabel.textContent = enabled ? 'Demo: ON' : 'Demo: OFF';

  if (enabled) {
    if (state.ble.connected) {
      disconnectNexa(true);
    }
    dom.hwOnlineBadge.textContent = '● Demo Preview';
    dom.hwOnlineBadge.className = 'pill pill-neutral';
    dom.bleStateBadge.textContent = 'BLE: Simulated';
    dom.batteryBadge.textContent = '🔋 N/A (Demo)';
    if (updateBanner) {
      updateStatusBanner(
        'demo',
        '🧪',
        'Demo Preview Active — UI animations and JSON logs are simulated (no real ESP32 connected).'
      );
    }
    logBle('DEMO', 'Demo preview mode enabled.');
  } else {
    updateConnectionUI();
    if (updateBanner && !state.ble.connected) {
      updateStatusBanner(
        'disconnected',
        '🔌',
        'Hardware Disconnected — Connect to ESP32 (NEXA) via Web Bluetooth or enable Demo Preview.'
      );
    }
    logBle('DEMO', 'Demo preview mode disabled.');
  }
}

function updateConnectionUI() {
  const { connected, connecting } = state.ble;

  if (connecting) {
    dom.bleConnectText.textContent = 'Connecting...';
    dom.bleConnectBtn.disabled = true;
    dom.bleStateBadge.textContent = 'BLE: Pairing...';
    return;
  }

  dom.bleConnectBtn.disabled = false;

  if (connected) {
    dom.bleConnectText.textContent = 'Disconnect';
    dom.bleConnectBtn.classList.add('connected');
    dom.settingsDisconnectBtn.disabled = false;
    dom.hwOnlineBadge.textContent = '● Online';
    dom.hwOnlineBadge.className = 'pill pill-online';
    dom.bleStateBadge.textContent = `BLE: ${state.ble.device?.name || 'NEXA'}`;
    dom.batteryBadge.textContent = state.battery !== null ? `🔋 ${state.battery}%` : '🔋 USB Power';
  } else {
    dom.bleConnectText.textContent = 'Connect NEXA';
    dom.bleConnectBtn.classList.remove('connected');
    dom.settingsDisconnectBtn.disabled = true;
    if (!state.demoMode) {
      dom.hwOnlineBadge.textContent = '● Offline';
      dom.hwOnlineBadge.className = 'pill pill-offline';
      dom.bleStateBadge.textContent = state.ble.supported ? 'BLE: Disconnected' : 'BLE: Unsupported';
      dom.batteryBadge.textContent = '🔋 --%';
    }
  }
}

function updateStatusBanner(variant, icon, message) {
  dom.statusBanner.className = `status-banner banner-${variant}`;
  dom.statusBannerIcon.textContent = icon;
  dom.statusBannerText.textContent = message;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// 10. EVENT LISTENERS & INITIALIZATION
// ============================================================================
function bindEvents() {
  // BLE Connect / Disconnect
  dom.bleConnectBtn.addEventListener('click', connectToNexa);
  dom.settingsDisconnectBtn.addEventListener('click', () => disconnectNexa(true));

  // Demo Mode Toggle
  dom.demoModeBtn.addEventListener('click', () => setDemoMode(!state.demoMode, true));

  // Robot Character Virtual Tap & Quick Controls
  dom.robotStage.addEventListener('click', triggerVirtualPetTap);
  dom.quickPetBtn.addEventListener('click', triggerVirtualPetTap);

  dom.quickPingBtn.addEventListener('click', () => {
    sendBleJson({ type: 'ping', ts: Date.now() });
  });

  dom.quickModeBtn.addEventListener('click', () => {
    const nextMode = state.displayMode === 'auto' ? 'manual' : 'auto';
    setDisplayMode(nextMode, true);
  });

  // Expression Grid Buttons
  dom.expressionGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.expr-btn');
    if (!btn) return;
    setRobotMood(btn.dataset.mood, true);
  });

  // Display Mode Segment Buttons
  dom.modeAutoBtn.addEventListener('click', () => setDisplayMode('auto', true));
  dom.modeManualBtn.addEventListener('click', () => setDisplayMode('manual', true));

  // Manual Screen Buttons
  dom.manualModePanel.addEventListener('click', (e) => {
    const btn = e.target.closest('.screen-btn');
    if (!btn) return;
    setManualScreen(btn.dataset.screen, true);
  });

  // Companion Bridge Manual JSON Injector (for testing Android Companion payloads)
  dom.injectCompanionBtn.addEventListener('click', () => {
    const raw = dom.companionJsonInput.value.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      processCompanionPayload(parsed);
      dom.companionJsonInput.value = '';
    } catch (err) {
      updateStatusBanner('error', '⚠️', 'Invalid JSON format in Companion Payload input.');
    }
  });

  // Clear Notification History
  dom.clearNotifsBtn.addEventListener('click', () => {
    state.notifications = [];
    renderNotifications();
    sendBleJson({ type: 'clear_notifications' });
  });

  // Settings Toggles & Selectors
  dom.setTouchEnabled.addEventListener('change', (e) => {
    state.settings.touchEnabled = e.target.checked;
    saveSettings();
    sendSettingsSync();
  });

  dom.setAutoBlink.addEventListener('change', (e) => {
    state.settings.autoBlink = e.target.checked;
    saveSettings();
    setupAutoBlink();
    sendSettingsSync();
  });

  dom.setMusicDisplay.addEventListener('change', (e) => {
    state.settings.musicDisplay = e.target.checked;
    saveSettings();
    sendSettingsSync();
  });

  dom.setNotifDisplay.addEventListener('change', (e) => {
    state.settings.notifDisplay = e.target.checked;
    saveSettings();
    sendSettingsSync();
  });

  dom.setDefaultMood.addEventListener('change', (e) => {
    state.settings.defaultMood = e.target.value;
    saveSettings();
    setRobotMood(e.target.value, true);
    sendSettingsSync();
  });

  dom.setTheme.addEventListener('change', (e) => {
    state.settings.theme = e.target.value;
    document.body.setAttribute('data-theme', e.target.value);
    saveSettings();
  });

  dom.setAutoReconnect.addEventListener('change', (e) => {
    state.settings.autoReconnect = e.target.checked;
    saveSettings();
  });

  dom.resetSettingsBtn.addEventListener('click', () => {
    state.settings = { ...defaultSettings };
    saveSettings();
    applySettingsToUI();
    setRobotMood(state.settings.defaultMood, true);
    sendSettingsSync();
    logBle('SYS', 'Settings reset to defaults.');
  });

  dom.clearLogBtn.addEventListener('click', () => {
    dom.bleLogOutput.textContent = '[System] Log cleared.';
  });

  // Expose global bridge hook for Android WebView / Companion App evaluateJavascript()
  window.TinyRoboBridge = {
    receiveCompanionData: (jsonOrObj) => {
      const data = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : jsonOrObj;
      processCompanionPayload(data);
    }
  };
}

// Boot Application
document.addEventListener('DOMContentLoaded', () => {
  cacheDom();
  loadSettings();
  bindEvents();
  setRobotMood(state.settings.defaultMood, false);
  updateConnectionUI();

  if (!state.ble.supported) {
    updateStatusBanner(
      'error',
      '⚠️',
      'Web Bluetooth API unavailable in this browser. Open in Android Chrome over HTTPS or use Demo Preview.'
    );
  }
});
/**
 * TINY ROBO – Interactive Smart Robot Pet Controller
 * Hardware: ESP32 DevKit V1 + SSD1306 128x64 OLED (SDA 21, SCL 22) + TTP223 (GPIO 27)
 * Protocol: Web Bluetooth API (BLE) with JSON Payloads + Android Companion Bridge
 */

'use strict';

// ============================================================================
// 1. BLE CONSTANTS & HARDWARE CONFIGURATION
// ============================================================================
const BLE_CONFIG = {
  DEVICE_NAME_PREFIX: 'NEXA',
  SERVICE_UUID: '12345678-1234-5678-1234-56789abcdef0',
  WRITE_CHAR_UUID: '12345678-1234-5678-1234-56789abcdef1',
  NOTIFY_CHAR_UUID: '12345678-1234-5678-1234-56789abcdef2'
};

const STORAGE_KEY = 'tiny_robo_settings_v1';

const MANUAL_SCREENS = ['pet', 'music', 'app', 'notifications', 'clock'];

const MOOD_META = {
  happy:     { label: 'Happy 😊',     mouth: 'M120 120 Q130 130 140 120', eyeRy: 14, eyeRx: 11, blush: 0.28, hearts: false, symbol: '' },
  love:      { label: 'Love 😍',      mouth: 'M121 121 Q130 132 139 121', eyeRy: 0,  eyeRx: 0,  blush: 0.75, hearts: true,  symbol: '♥' },
  blushing:  { label: 'Blushing 🥰',  mouth: 'M122 122 Q130 128 138 122', eyeRy: 11, eyeRx: 11, blush: 0.90, hearts: true,  symbol: '✨' },
  shy:       { label: 'Shy 😳',       mouth: 'M124 124 L136 124',         eyeRy: 10, eyeRx: 9,  blush: 0.80, hearts: false, symbol: '💧' },
  sleepy:    { label: 'Sleepy 😴',    mouth: 'M125 123 A4 4 0 1 0 135 123', eyeRy: 2.5, eyeRx: 12, blush: 0.2, hearts: false, symbol: 'Zzz' },
  angry:     { label: 'Angry 😠',     mouth: 'M120 127 Q130 119 140 127', eyeRy: 11, eyeRx: 11, blush: 0.1,  hearts: false, symbol: '💢' },
  surprised: { label: 'Surprised 😲', mouth: 'M126 123 A5 6 0 1 0 134 123 A5 6 0 1 0 126 123', eyeRy: 16, eyeRx: 13, blush: 0.2, hearts: false, symbol: '!' },
  wink:      { label: 'Wink 😉',      mouth: 'M120 120 Q130 130 140 119', eyeRy: 14, eyeRx: 11, blush: 0.45, hearts: false, symbol: '★', winkRight: true },
  excited:   { label: 'Excited 🤩',   mouth: 'M118 119 Q130 135 142 119 Z', eyeRy: 15, eyeRx: 12, blush: 0.55, hearts: false, symbol: '✦' },
  sad:       { label: 'Sad 🥺',       mouth: 'M120 128 Q130 120 140 128', eyeRy: 13, eyeRx: 11, blush: 0.15, hearts: false, symbol: '😢' }
};

const APP_ICONS = {
  instagram: '📸',
  whatsapp: '💬',
  youtube: '▶️',
  spotify: '🎧',
  chrome: '🌐',
  telegram: '✈️',
  discord: '🎮'
};

// ============================================================================
// 2. APPLICATION STATE
// ============================================================================
const defaultSettings = {
  touchEnabled: true,
  autoBlink: true,
  musicDisplay: true,
  notifDisplay: true,
  defaultMood: 'happy',
  theme: 'pastel-pink',
  autoReconnect: true
};

const state = {
  settings: { ...defaultSettings },
  ble: {
    supported: Boolean(navigator.bluetooth),
    device: null,
    server: null,
    writeChar: null,
    notifyChar: null,
    connected: false,
    connecting: false,
    manualDisconnect: false
  },
  demoMode: false,
  mood: 'happy',
  displayMode: 'auto', // 'auto' | 'manual'
  manualScreen: 'pet',
  battery: null,
  companionConnected: false,
  music: {
    title: '',
    artist: '',
    playing: false,
    artwork: ''
  },
  activeApp: {
    name: '',
    packageName: ''
  },
  notifications: [],
  petTapTimestamps: [],
  blinkTimer: null,
  writeQueue: Promise.resolve()
};

// ============================================================================
// 3. DOM REFERENCES
// ============================================================================
const dom = {};

function cacheDom() {
  const ids = [
    'demoModeBtn', 'demoModeLabel', 'bleConnectBtn', 'bleConnectText',
    'statusBanner', 'statusBannerIcon', 'statusBannerText',
    'hwOnlineBadge', 'bleStateBadge', 'batteryBadge', 'phoneLinkBadge',
    'robotStage', 'tinyRoboSvg', 'leftEye', 'rightEye', 'heartEyes',
    'leftBlush', 'rightBlush', 'robotMouth', 'oledSymbol',
    'currentMoodText', 'lastTouchEvent', 'quickPingBtn', 'quickModeBtn', 'quickPetBtn',
    'expressionGrid', 'modeAutoBtn', 'modeManualBtn', 'autoModePanel', 'manualModePanel',
    'musicStatusPill', 'albumArtImg', 'albumArtPlaceholder', 'songTitleText',
    'songArtistText', 'musicStateTag', 'musicOledSyncTag',
    'appBridgeStatus', 'activeAppIcon', 'activeAppName', 'activeAppPackage',
    'companionJsonInput', 'injectCompanionBtn',
    'clearNotifsBtn', 'latestNotifBanner', 'latestNotifApp', 'latestNotifText',
    'notifCountBadge', 'notifHistoryList',
    'setTouchEnabled', 'setAutoBlink', 'setMusicDisplay', 'setNotifDisplay',
    'setDefaultMood', 'setTheme', 'setAutoReconnect', 'settingsDisconnectBtn',
    'resetSettingsBtn', 'clearLogBtn', 'bleLogOutput'
  ];
  ids.forEach((id) => {
    dom[id] = document.getElementById(id);
  });
}

// ============================================================================
// 4. LOGGING & LOCALSTORAGE PERSISTENCE
// ============================================================================
function logBle(direction, message) {
  const now = new Date().toLocaleTimeString();
  const line = `[${now}] [${direction}] ${message}`;
  dom.bleLogOutput.textContent += `\n${line}`;
  dom.bleLogOutput.scrollTop = dom.bleLogOutput.scrollHeight;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      state.settings = { ...defaultSettings, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('Could not read LocalStorage settings:', err);
  }
  applySettingsToUI();
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
  } catch (err) {
    console.warn('Could not save LocalStorage settings:', err);
  }
}

function applySettingsToUI() {
  dom.setTouchEnabled.checked = state.settings.touchEnabled;
  dom.setAutoBlink.checked = state.settings.autoBlink;
  dom.setMusicDisplay.checked = state.settings.musicDisplay;
  dom.setNotifDisplay.checked = state.settings.notifDisplay;
  dom.setDefaultMood.value = state.settings.defaultMood;
  dom.setTheme.value = state.settings.theme;
  dom.setAutoReconnect.checked = state.settings.autoReconnect;

  document.body.setAttribute('data-theme', state.settings.theme);
  setupAutoBlink();
}

// ============================================================================
// 5. WEB BLUETOOTH (ESP32 NEXA) INTEGRATION
// ============================================================================
async function connectToNexa() {
  if (!state.ble.supported) {
    updateStatusBanner(
      'error',
      '⚠️',
      'Web Bluetooth is not supported in this browser. Use Android Chrome or Desktop Chrome over HTTPS.'
    );
    logBle('ERR', 'navigator.bluetooth is undefined.');
    return;
  }

  if (state.ble.connected) {
    disconnectNexa(true);
    return;
  }

  try {
    state.ble.connecting = true;
    state.ble.manualDisconnect = false;
    updateConnectionUI();
    updateStatusBanner('disconnected', '🔍', 'Scanning for ESP32 device starting with "NEXA"...');
    logBle('BLE', `Requesting device with namePrefix="${BLE_CONFIG.DEVICE_NAME_PREFIX}"`);

    const device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: BLE_CONFIG.DEVICE_NAME_PREFIX }],
      optionalServices: [BLE_CONFIG.SERVICE_UUID]
    });

    state.ble.device = device;
    device.removeEventListener('gattserverdisconnected', onBleDisconnected);
    device.addEventListener('gattserverdisconnected', onBleDisconnected);

    await establishGattConnection(device);
  } catch (error) {
    state.ble.connecting = false;
    state.ble.connected = false;
    updateConnectionUI();

    if (error.name === 'NotFoundError') {
      updateStatusBanner('disconnected', '🔌', 'Device selection cancelled. No NEXA robot connected.');
      logBle('BLE', 'User cancelled Bluetooth chooser.');
    } else {
      updateStatusBanner('error', '❌', `BLE Error: ${error.message}`);
      logBle('ERR', error.message);
    }
  }
}

async function establishGattConnection(device) {
  logBle('BLE', `Connecting GATT server on ${device.name || 'NEXA'}...`);
  const server = await device.gatt.connect();
  state.ble.server = server;

  const service = await server.getPrimaryService(BLE_CONFIG.SERVICE_UUID);
  const writeChar = await service.getCharacteristic(BLE_CONFIG.WRITE_CHAR_UUID);
  state.ble.writeChar = writeChar;

  // Attempt to subscribe to Notify Characteristic for touch/battery/status telemetry
  try {
    const notifyChar = await service.getCharacteristic(BLE_CONFIG.NOTIFY_CHAR_UUID);
    await notifyChar.startNotifications();
    notifyChar.removeEventListener('characteristicvaluechanged', onBleNotification);
    notifyChar.addEventListener('characteristicvaluechanged', onBleNotification);
    state.ble.notifyChar = notifyChar;
    logBle('BLE', 'Subscribed to ESP32 notify characteristic (...def2).');
  } catch (notifyErr) {
    logBle('WARN', `Notify characteristic unavailable (${notifyErr.message}). Write-only mode active.`);
  }

  state.ble.connecting = false;
  state.ble.connected = true;

  // Disable demo mode automatically when real hardware connects
  if (state.demoMode) {
    setDemoMode(false, false);
  }

  updateConnectionUI();
  updateStatusBanner('connected', '💚', `Connected to ${device.name || 'NEXA'} via Web Bluetooth!`);
  logBle('BLE', `Connected & Ready (${device.name}).`);

  // Sync initial settings & current mood to ESP32
  await sendSettingsSync();
  await sendBleJson({ type: 'mood', value: state.mood });
}

function disconnectNexa(isManual = true) {
  state.ble.manualDisconnect = isManual;
  if (state.ble.device && state.ble.device.gatt.connected) {
    state.ble.device.gatt.disconnect();
  }
  state.ble.connected = false;
  state.ble.connecting = false;
  state.ble.writeChar = null;
  state.ble.notifyChar = null;
  state.battery = null;
  updateConnectionUI();
  updateStatusBanner('disconnected', '🔌', 'Disconnected from NEXA ESP32.');
  logBle('BLE', 'Disconnected from ESP32.');
}

async function onBleDisconnected() {
  state.ble.connected = false;
  state.ble.connecting = false;
  state.ble.writeChar = null;
  state.ble.notifyChar = null;
  state.battery = null;
  updateConnectionUI();

  if (!state.ble.manualDisconnect && state.settings.autoReconnect && state.ble.device) {
    updateStatusBanner('error', '🔄', 'Connection lost! Attempting automatic reconnect to NEXA...');
    logBle('WARN', 'Unexpected BLE disconnect. Retrying in 2s...');
    setTimeout(async () => {
      if (!state.ble.connected && !state.ble.manualDisconnect && state.ble.device) {
        try {
          state.ble.connecting = true;
          updateConnectionUI();
          await establishGattConnection(state.ble.device);
        } catch (err) {
          state.ble.connecting = false;
          updateConnectionUI();
          updateStatusBanner('disconnected', '🔌', 'Reconnect failed. Robot is offline.');
          logBle('ERR', `Auto-reconnect failed: ${err.message}`);
        }
      }
    }, 2000);
  } else {
    updateStatusBanner('disconnected', '🔌', 'NEXA went offline.');
    logBle('BLE', 'Device disconnected.');
  }
}

/**
 * Queue-safe JSON sender over BLE Write Characteristic
 */
function sendBleJson(payloadObj) {
  const jsonString = JSON.stringify(payloadObj);

  if (!state.ble.connected || !state.ble.writeChar) {
    if (state.demoMode) {
      logBle('DEMO TX', jsonString);
    } else {
      logBle('SKIP TX', `Offline (not sent): ${jsonString}`);
    }
    return Promise.resolve(false);
  }

  const encoder = new TextEncoder();
  const data = encoder.encode(jsonString);

  state.writeQueue = state.writeQueue
    .then(async () => {
      if (state.ble.writeChar.properties.writeWithoutResponse) {
        await state.ble.writeChar.writeValueWithoutResponse(data);
      } else {
        await state.ble.writeChar.writeValue(data);
      }
      logBle('TX → ESP32', jsonString);
      return true;
    })
    .catch((err) => {
      logBle('TX ERR', `${err.message} | Payload: ${jsonString}`);
      return false;
    });

  return state.writeQueue;
}

/**
 * Handle incoming JSON notifications from ESP32 (TTP223 touch, battery, mode changes)
 */
function onBleNotification(event) {
  const decoder = new TextDecoder('utf-8');
  const rawText = decoder.decode(event.target.value).trim();
  logBle('RX ← ESP32', rawText);

  try {
    const msg = JSON.parse(rawText);
    handleIncomingHardwareMessage(msg);
  } catch (err) {
    logBle('WARN', `Non-JSON telemetry received: ${rawText}`);
  }
}

function handleIncomingHardwareMessage(msg) {
  if (!msg || typeof msg !== 'object') return;

  switch (msg.type) {
    case 'touch':
      handlePhysicalTouchEvent(msg.gesture || msg.value);
      break;
    case 'mood':
      if (MOOD_META[msg.value]) {
        setRobotMood(msg.value, false);
      }
      break;
    case 'mode':
      if (msg.value === 'auto' || msg.value === 'manual') {
        setDisplayMode(msg.value, false);
      }
      break;
    case 'screen':
      if (MANUAL_SCREENS.includes(msg.value)) {
        setManualScreen(msg.value, false);
      }
      break;
    case 'battery':
      if (typeof msg.value === 'number') {
        state.battery = Math.max(0, Math.min(100, Math.round(msg.value)));
        updateConnectionUI();
      }
      break;
    case 'status':
      if (typeof msg.battery === 'number') {
        state.battery = Math.max(0, Math.min(100, Math.round(msg.battery)));
      }
      if (msg.mood && MOOD_META[msg.mood]) {
        setRobotMood(msg.mood, false);
      }
      updateConnectionUI();
      break;
    default:
      break;
  }
}

// ============================================================================
// 6. TOUCH INTERACTIONS & EXPRESSIONS ENGINE
// ============================================================================
function setRobotMood(moodKey, syncToHardware = true) {
  if (!MOOD_META[moodKey]) return;
  state.mood = moodKey;
  const meta = MOOD_META[moodKey];

  // Update active button state
  document.querySelectorAll('.expr-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mood === moodKey);
  });

  // Update SVG character classes & features
  dom.tinyRoboSvg.className.baseVal = `robot-svg mood-${moodKey}`;
  dom.currentMoodText.textContent = meta.label;
  dom.robotMouth.setAttribute('d', meta.mouth);
  dom.leftBlush.setAttribute('opacity', String(meta.blush));
  dom.rightBlush.setAttribute('opacity', String(meta.blush));

  if (meta.hearts) {
    dom.heartEyes.setAttribute('opacity', '1');
    dom.leftEye.setAttribute('opacity', '0');
    dom.rightEye.setAttribute('opacity', '0');
  } else {
    dom.heartEyes.setAttribute('opacity', '0');
    dom.leftEye.setAttribute('opacity', '1');
    dom.rightEye.setAttribute('opacity', '1');
    dom.leftEye.setAttribute('rx', String(meta.eyeRx));
    dom.leftEye.setAttribute('ry', String(meta.eyeRy));
    dom.rightEye.setAttribute('rx', String(meta.eyeRx));
    dom.rightEye.setAttribute('ry', String(meta.winkRight ? 2.5 : meta.eyeRy));
  }

  if (meta.symbol) {
    dom.oledSymbol.textContent = meta.symbol;
    dom.oledSymbol.setAttribute('opacity', '1');
  } else {
    dom.oledSymbol.setAttribute('opacity', '0');
  }

  if (syncToHardware) {
    sendBleJson({ type: 'mood', value: moodKey });
  }
}

/**
 * Handles TTP223 GPIO 27 touch gestures reported by ESP32 (or virtual pet taps)
 * - single: Happy
 * - double: Excited
 * - long: Love (or returns to Auto mode if in Manual mode)
 * - pet / repeated: Blushing & heart eyes
 */
function handlePhysicalTouchEvent(gesture) {
  const normalized = String(gesture).toLowerCase();
  const labels = {
    single: 'Single Touch → Happy',
    double: 'Double Touch → Excited',
    long: 'Long Touch → Love',
    pet: 'Repeated Petting → Blushing ❤️',
    repeated: 'Repeated Petting → Blushing ❤️'
  };

  dom.lastTouchEvent.textContent = labels[normalized] || `Touch: ${gesture}`;

  if (state.displayMode === 'manual') {
    if (normalized === 'long') {
      setDisplayMode('auto', true);
      return;
    }
    if (normalized === 'single') {
      const nextIdx = (MANUAL_SCREENS.indexOf(state.manualScreen) + 1) % MANUAL_SCREENS.length;
      setManualScreen(MANUAL_SCREENS[nextIdx], true);
      return;
    }
  }

  if (normalized === 'single') setRobotMood('happy', false);
  else if (normalized === 'double') setRobotMood('excited', false);
  else if (normalized === 'long') setRobotMood('love', false);
  else if (normalized === 'pet' || normalized === 'repeated') setRobotMood('blushing', false);
}

/**
 * Virtual pet gesture detector on the web robot illustration
 */
function triggerVirtualPetTap() {
  const now = Date.now();
  state.petTapTimestamps = state.petTapTimestamps.filter((t) => now - t < 2200);
  state.petTapTimestamps.push(now);

  const count = state.petTapTimestamps.length;
  if (count >= 4) {
    dom.lastTouchEvent.textContent = 'Virtual Petting → Blushing ❤️';
    setRobotMood('blushing', true);
  } else if (count === 2) {
    dom.lastTouchEvent.textContent = 'Virtual Double Tap → Excited 🤩';
    setRobotMood('excited', true);
  } else {
    dom.lastTouchEvent.textContent = 'Virtual Tap → Happy 😊';
    setRobotMood('happy', true);
  }
}

// ============================================================================
// 7. AUTOMATIC + MANUAL OLED DISPLAY MODES
// ============================================================================
function setDisplayMode(mode, syncToHardware = true) {
  state.displayMode = mode;
  const isAuto = mode === 'auto';

  dom.modeAutoBtn.classList.toggle('active', isAuto);
  dom.modeManualBtn.classList.toggle('active', !isAuto);
  dom.autoModePanel.classList.toggle('hidden', !isAuto);
  dom.manualModePanel.classList.toggle('hidden', isAuto);
  dom.quickModeBtn.textContent = isAuto ? '🔄 Mode: AUTO' : '🎛️ Mode: MANUAL';

  if (syncToHardware) {
    sendBleJson({ type: 'mode', value: mode });
  }
}

function setManualScreen(screenKey, syncToHardware = true) {
  if (!MANUAL_SCREENS.includes(screenKey)) return;
  state.manualScreen = screenKey;

  document.querySelectorAll('.screen-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === screenKey);
  });

  if (syncToHardware) {
    sendBleJson({ type: 'screen', value: screenKey });
  }
}

// ============================================================================
// 8. ANDROID COMPANION DATA (MUSIC, ACTIVE APP, NOTIFICATIONS)
// ============================================================================
function processCompanionPayload(payload) {
  if (!payload || typeof payload !== 'object') return;

  state.companionConnected = true;
  dom.phoneLinkBadge.textContent = '📱 Companion: Active';
  dom.phoneLinkBadge.className = 'pill pill-online';

  switch (payload.type) {
    case 'music':
      updateMusicState(payload);
      break;
    case 'app':
      updateActiveAppState(payload);
      break;
    case 'notification':
      addIncomingNotification(payload);
      break;
    case 'heartbeat':
      logBle('PHONE', 'Android companion heartbeat received.');
      break;
    default:
      logBle('WARN', `Unknown companion payload type: ${payload.type}`);
  }
}

function updateMusicState({ title = '', artist = '', playing = false, artwork = '' }) {
  state.music = { title, artist, playing: Boolean(playing), artwork };

  if (!title && !artist) {
    dom.musicStatusPill.textContent = 'No Media';
    dom.musicStatusPill.className = 'pill pill-neutral';
    dom.songTitleText.textContent = 'Waiting for Android MediaSession...';
    dom.songArtistText.textContent = 'Connect Android Companion to forward real playback';
    dom.musicStateTag.textContent = 'Stopped';
    return;
  }

  dom.songTitleText.textContent = title;
  dom.songArtistText.textContent = artist || 'Unknown Artist';
  dom.musicStatusPill.textContent = playing ? '▶ Playing' : '⏸ Paused';
  dom.musicStatusPill.className = playing ? 'pill pill-online' : 'pill pill-neutral';
  dom.musicStateTag.textContent = playing ? 'Playing' : 'Paused';

  if (artwork && (artwork.startsWith('http://') || artwork.startsWith('https://') || artwork.startsWith('data:image/'))) {
    dom.albumArtImg.src = artwork;
    dom.albumArtImg.classList.remove('hidden');
    dom.albumArtPlaceholder.classList.add('hidden');
  } else {
    dom.albumArtImg.classList.add('hidden');
    dom.albumArtPlaceholder.classList.remove('hidden');
  }

  if (state.settings.musicDisplay) {
    dom.musicOledSyncTag.textContent = 'OLED Sync: Active';
    sendBleJson({
      type: 'music',
      title: title.slice(0, 32),
      artist: (artist || '').slice(0, 28),
      playing: Boolean(playing)
    });
  } else {
    dom.musicOledSyncTag.textContent = 'OLED Sync: Disabled in Settings';
  }
}

function updateActiveAppState({ app = '', packageName = '' }) {
  state.activeApp = { name: app, packageName };
  if (!app) return;

  const lower = app.toLowerCase();
  const matchedKey = Object.keys(APP_ICONS).find((k) => lower.includes(k));
  dom.activeAppIcon.textContent = matchedKey ? APP_ICONS[matchedKey] : '📱';
  dom.activeAppName.textContent = app;
  dom.activeAppPackage.textContent = packageName || 'Reported by Android UsageStatsManager';
  dom.appBridgeStatus.textContent = 'Synced';
  dom.appBridgeStatus.className = 'pill pill-online';

  sendBleJson({
    type: 'app',
    app: app.slice(0, 24)
  });
}

function addIncomingNotification({ app = 'Android', title = '', text = '' }) {
  const preview = [title, text].filter(Boolean).join(': ') || 'New notification';
  const entry = {
    id: Date.now(),
    app,
    preview,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };

  state.notifications.unshift(entry);
  if (state.notifications.length > 25) state.notifications.pop();

  renderNotifications();

  if (state.settings.notifDisplay) {
    sendBleJson({
      type: 'notification',
      app: app.slice(0, 20),
      text: preview.slice(0, 48)
    });
  }
}

function renderNotifications() {
  dom.notifCountBadge.textContent = String(state.notifications.length);

  if (state.notifications.length === 0) {
    dom.latestNotifBanner.classList.add('empty');
    dom.latestNotifApp.textContent = 'No notifications received';
    dom.latestNotifText.textContent = 'Incoming alerts from Android Companion will appear here and alert NEXA.';
    dom.notifHistoryList.innerHTML = '<li class="notif-empty-item">History is empty.</li>';
    return;
  }

  const latest = state.notifications[0];
  dom.latestNotifBanner.classList.remove('empty');
  dom.latestNotifApp.textContent = `${latest.app} • ${latest.time}`;
  dom.latestNotifText.textContent = latest.preview;

  dom.notifHistoryList.innerHTML = state.notifications
    .map(
      (item) => `
      <li>
        <div class="notif-item-top">
          <span>${escapeHtml(item.app)}</span>
          <span>${escapeHtml(item.time)}</span>
        </div>
        <div>${escapeHtml(item.preview)}</div>
      </li>
    `
    )
    .join('');
}

// ============================================================================
// 9. SETTINGS SYNC & DEMO PREVIEW MODE
// ============================================================================
function sendSettingsSync() {
  return sendBleJson({
    type: 'settings',
    touch: state.settings.touchEnabled,
    blink: state.settings.autoBlink,
    music: state.settings.musicDisplay,
    notif: state.settings.notifDisplay,
    idleMood: state.settings.defaultMood
  });
}

function setupAutoBlink() {
  if (state.blinkTimer) {
    clearInterval(state.blinkTimer);
    state.blinkTimer = null;
  }
  if (!state.settings.autoBlink) return;

  state.blinkTimer = setInterval(() => {
    if (state.mood === 'sleepy' || state.mood === 'love' || state.mood === 'blushing') return;
    dom.tinyRoboSvg.classList.add('blink');
    setTimeout(() => dom.tinyRoboSvg.classList.remove('blink'), 150);
  }, 3800);
}

/**
 * Honest UI Preview Mode: clearly labeled as simulated preview, never faking hardware telemetry
 */
function setDemoMode(enabled, updateBanner = true) {
  state.demoMode = enabled;
  dom.demoModeBtn.classList.toggle('active', enabled);
  dom.demoModeLabel.textContent = enabled ? 'Demo: ON' : 'Demo: OFF';

  if (enabled) {
    if (state.ble.connected) {
      disconnectNexa(true);
    }
    dom.hwOnlineBadge.textContent = '● Demo Preview';
    dom.hwOnlineBadge.className = 'pill pill-neutral';
    dom.bleStateBadge.textContent = 'BLE: Simulated';
    dom.batteryBadge.textContent = '🔋 N/A (Demo)';
    if (updateBanner) {
      updateStatusBanner(
        'demo',
        '🧪',
        'Demo Preview Active — UI animations and JSON logs are simulated (no real ESP32 connected).'
      );
    }
    logBle('DEMO', 'Demo preview mode enabled.');
  } else {
    updateConnectionUI();
    if (updateBanner && !state.ble.connected) {
      updateStatusBanner(
        'disconnected',
        '🔌',
        'Hardware Disconnected — Connect to ESP32 (NEXA) via Web Bluetooth or enable Demo Preview.'
      );
    }
    logBle('DEMO', 'Demo preview mode disabled.');
  }
}

function updateConnectionUI() {
  const { connected, connecting } = state.ble;

  if (connecting) {
    dom.bleConnectText.textContent = 'Connecting...';
    dom.bleConnectBtn.disabled = true;
    dom.bleStateBadge.textContent = 'BLE: Pairing...';
    return;
  }

  dom.bleConnectBtn.disabled = false;

  if (connected) {
    dom.bleConnectText.textContent = 'Disconnect';
    dom.bleConnectBtn.classList.add('connected');
    dom.settingsDisconnectBtn.disabled = false;
    dom.hwOnlineBadge.textContent = '● Online';
    dom.hwOnlineBadge.className = 'pill pill-online';
    dom.bleStateBadge.textContent = `BLE: ${state.ble.device?.name || 'NEXA'}`;
    dom.batteryBadge.textContent = state.battery !== null ? `🔋 ${state.battery}%` : '🔋 USB Power';
  } else {
    dom.bleConnectText.textContent = 'Connect NEXA';
    dom.bleConnectBtn.classList.remove('connected');
    dom.settingsDisconnectBtn.disabled = true;
    if (!state.demoMode) {
      dom.hwOnlineBadge.textContent = '● Offline';
      dom.hwOnlineBadge.className = 'pill pill-offline';
      dom.bleStateBadge.textContent = state.ble.supported ? 'BLE: Disconnected' : 'BLE: Unsupported';
      dom.batteryBadge.textContent = '🔋 --%';
    }
  }
}

function updateStatusBanner(variant, icon, message) {
  dom.statusBanner.className = `status-banner banner-${variant}`;
  dom.statusBannerIcon.textContent = icon;
  dom.statusBannerText.textContent = message;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// 10. EVENT LISTENERS & INITIALIZATION
// ============================================================================
function bindEvents() {
  // BLE Connect / Disconnect
  dom.bleConnectBtn.addEventListener('click', connectToNexa);
  dom.settingsDisconnectBtn.addEventListener('click', () => disconnectNexa(true));

  // Demo Mode Toggle
  dom.demoModeBtn.addEventListener('click', () => setDemoMode(!state.demoMode, true));

  // Robot Character Virtual Tap & Quick Controls
  dom.robotStage.addEventListener('click', triggerVirtualPetTap);
  dom.quickPetBtn.addEventListener('click', triggerVirtualPetTap);

  dom.quickPingBtn.addEventListener('click', () => {
    sendBleJson({ type: 'ping', ts: Date.now() });
  });

  dom.quickModeBtn.addEventListener('click', () => {
    const nextMode = state.displayMode === 'auto' ? 'manual' : 'auto';
    setDisplayMode(nextMode, true);
  });

  // Expression Grid Buttons
  dom.expressionGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.expr-btn');
    if (!btn) return;
    setRobotMood(btn.dataset.mood, true);
  });

  // Display Mode Segment Buttons
  dom.modeAutoBtn.addEventListener('click', () => setDisplayMode('auto', true));
  dom.modeManualBtn.addEventListener('click', () => setDisplayMode('manual', true));

  // Manual Screen Buttons
  dom.manualModePanel.addEventListener('click', (e) => {
    const btn = e.target.closest('.screen-btn');
    if (!btn) return;
    setManualScreen(btn.dataset.screen, true);
  });

  // Companion Bridge Manual JSON Injector (for testing Android Companion payloads)
  dom.injectCompanionBtn.addEventListener('click', () => {
    const raw = dom.companionJsonInput.value.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      processCompanionPayload(parsed);
      dom.companionJsonInput.value = '';
    } catch (err) {
      updateStatusBanner('error', '⚠️', 'Invalid JSON format in Companion Payload input.');
    }
  });

  // Clear Notification History
  dom.clearNotifsBtn.addEventListener('click', () => {
    state.notifications = [];
    renderNotifications();
    sendBleJson({ type: 'clear_notifications' });
  });

  // Settings Toggles & Selectors
  dom.setTouchEnabled.addEventListener('change', (e) => {
    state.settings.touchEnabled = e.target.checked;
    saveSettings();
    sendSettingsSync();
  });

  dom.setAutoBlink.addEventListener('change', (e) => {
    state.settings.autoBlink = e.target.checked;
    saveSettings();
    setupAutoBlink();
    sendSettingsSync();
  });

  dom.setMusicDisplay.addEventListener('change', (e) => {
    state.settings.musicDisplay = e.target.checked;
    saveSettings();
    sendSettingsSync();
  });

  dom.setNotifDisplay.addEventListener('change', (e) => {
    state.settings.notifDisplay = e.target.checked;
    saveSettings();
    sendSettingsSync();
  });

  dom.setDefaultMood.addEventListener('change', (e) => {
    state.settings.defaultMood = e.target.value;
    saveSettings();
    setRobotMood(e.target.value, true);
    sendSettingsSync();
  });

  dom.setTheme.addEventListener('change', (e) => {
    state.settings.theme = e.target.value;
    document.body.setAttribute('data-theme', e.target.value);
    saveSettings();
  });

  dom.setAutoReconnect.addEventListener('change', (e) => {
    state.settings.autoReconnect = e.target.checked;
    saveSettings();
  });

  dom.resetSettingsBtn.addEventListener('click', () => {
    state.settings = { ...defaultSettings };
    saveSettings();
    applySettingsToUI();
    setRobotMood(state.settings.defaultMood, true);
    sendSettingsSync();
    logBle('SYS', 'Settings reset to defaults.');
  });

  dom.clearLogBtn.addEventListener('click', () => {
    dom.bleLogOutput.textContent = '[System] Log cleared.';
  });

  // Expose global bridge hook for Android WebView / Companion App evaluateJavascript()
  window.TinyRoboBridge = {
    receiveCompanionData: (jsonOrObj) => {
      const data = typeof jsonOrObj === 'string' ? JSON.parse(jsonOrObj) : jsonOrObj;
      processCompanionPayload(data);
    }
  };
}

// Boot Application
document.addEventListener('DOMContentLoaded', () => {
  cacheDom();
  loadSettings();
  bindEvents();
  setRobotMood(state.settings.defaultMood, false);
  updateConnectionUI();

  if (!state.ble.supported) {
    updateStatusBanner(
      'error',
      '⚠️',
      'Web Bluetooth API unavailable in this browser. Open in Android Chrome over HTTPS or use Demo Preview.'
    );
  }
});
