'use strict';

const DEFAULT_SETTINGS = {
  bionicEnabled: false,
  rulerEnabled: false,
  fixationPercent: 45,       // integer 30..60
  dimOpacity: 0.6,           // number 0.30..1.00
  rulerMode: 'highlight',    // 'highlight' | 'focus'
  rulerColor: '#ffe066',     // hex color for highlight mode
  rulerHeight: 40,           // integer 20..120 (px)
  rulerOpacity: 0.35,        // number 0.10..0.85
  shortcutKey: 'Alt+B'       // 'Alt+B' | 'Alt+R' | 'Alt+F' | 'Alt+Shift+B' | 'Ctrl+Shift+Y' | 'none'
};

const ALLOWED_SHORTCUTS = new Set([
  'Alt+B',
  'Alt+R',
  'Alt+F',
  'Alt+Shift+B',
  'Ctrl+Shift+Y',
  'none'
]);

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const STORAGE_DEBOUNCE_MS = 100;

let currentSettings = { ...DEFAULT_SETTINGS };
let saveTimerId = null;

// DOM references
const els = {
  bionicToggle: document.getElementById('bionicToggle'),
  rulerToggle: document.getElementById('rulerToggle'),
  fixationSlider: document.getElementById('fixationSlider'),
  fixationValue: document.getElementById('fixationValue'),
  dimOpacitySlider: document.getElementById('dimOpacitySlider'),
  dimOpacityValue: document.getElementById('dimOpacityValue'),
  modeButtons: Array.from(document.querySelectorAll('.segment-btn[data-mode]')),
  colorSection: document.getElementById('colorSection'),
  swatches: Array.from(document.querySelectorAll('.swatch[data-color]')),
  customColorWrapper: document.getElementById('customColorWrapper'),
  customColorInput: document.getElementById('customColorInput'),
  customColorPreview: document.getElementById('customColorPreview'),
  rulerHeightSlider: document.getElementById('rulerHeightSlider'),
  rulerHeightValue: document.getElementById('rulerHeightValue'),
  rulerOpacitySlider: document.getElementById('rulerOpacitySlider'),
  rulerOpacityValue: document.getElementById('rulerOpacityValue'),
  shortcutSelect: document.getElementById('shortcutSelect'),
  shortcutBadge: document.getElementById('shortcutBadge'),
  resetBtn: document.getElementById('resetBtn')
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};

  const fixation = Number(src.fixationPercent);
  const dimOpacity = Number(src.dimOpacity);
  const height = Number(src.rulerHeight);
  const opacity = Number(src.rulerOpacity);
  const color = typeof src.rulerColor === 'string' && HEX_COLOR_RE.test(src.rulerColor)
    ? src.rulerColor.toLowerCase()
    : DEFAULT_SETTINGS.rulerColor;

  return {
    bionicEnabled: typeof src.bionicEnabled === 'boolean'
      ? src.bionicEnabled
      : DEFAULT_SETTINGS.bionicEnabled,
    rulerEnabled: typeof src.rulerEnabled === 'boolean'
      ? src.rulerEnabled
      : DEFAULT_SETTINGS.rulerEnabled,
    fixationPercent: Number.isFinite(fixation)
      ? Math.round(clamp(fixation, 30, 60))
      : DEFAULT_SETTINGS.fixationPercent,
    dimOpacity: Number.isFinite(dimOpacity)
      ? Math.round(clamp(dimOpacity, 0.3, 1.0) * 100) / 100
      : DEFAULT_SETTINGS.dimOpacity,
    rulerMode: src.rulerMode === 'focus' || src.rulerMode === 'highlight'
      ? src.rulerMode
      : DEFAULT_SETTINGS.rulerMode,
    rulerColor: color,
    rulerHeight: Number.isFinite(height)
      ? Math.round(clamp(height, 20, 120))
      : DEFAULT_SETTINGS.rulerHeight,
    rulerOpacity: Number.isFinite(opacity)
      ? Math.round(clamp(opacity, 0.1, 0.85) * 100) / 100
      : DEFAULT_SETTINGS.rulerOpacity,
    shortcutKey: typeof src.shortcutKey === 'string' && ALLOWED_SHORTCUTS.has(src.shortcutKey)
      ? src.shortcutKey
      : DEFAULT_SETTINGS.shortcutKey
  };
}

function setSliderProgress(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const val = Number(input.value);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--progress', `${pct}%`);
}

function renderUI(settings) {
  els.bionicToggle.checked = settings.bionicEnabled;
  els.rulerToggle.checked = settings.rulerEnabled;

  // Fixation percent
  els.fixationSlider.value = String(settings.fixationPercent);
  els.fixationValue.textContent = `${settings.fixationPercent}%`;
  setSliderProgress(els.fixationSlider);

  // Dim opacity (0.30..1.00 -> 30..100)
  const dimOpacityPct = Math.round(settings.dimOpacity * 100);
  els.dimOpacitySlider.value = String(dimOpacityPct);
  els.dimOpacityValue.textContent = `${dimOpacityPct}%`;
  setSliderProgress(els.dimOpacitySlider);

  // Ruler mode
  for (const btn of els.modeButtons) {
    const active = btn.dataset.mode === settings.rulerMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  }

  // Highlight color section state
  const isHighlight = settings.rulerMode === 'highlight';
  els.colorSection.classList.toggle('is-disabled', !isHighlight);
  els.colorSection.setAttribute('aria-disabled', String(!isHighlight));
  els.customColorInput.disabled = !isHighlight;

  let matchedPreset = false;
  for (const swatch of els.swatches) {
    swatch.disabled = !isHighlight;
    const active = swatch.dataset.color.toLowerCase() === settings.rulerColor.toLowerCase();
    swatch.classList.toggle('is-active', active);
    swatch.setAttribute('aria-pressed', String(active));
    if (active) {
      matchedPreset = true;
    }
  }

  els.customColorInput.value = settings.rulerColor;
  els.customColorPreview.style.backgroundColor = settings.rulerColor;
  els.customColorWrapper.classList.toggle('is-active', !matchedPreset);

  // Ruler height
  els.rulerHeightSlider.value = String(settings.rulerHeight);
  els.rulerHeightValue.textContent = `${settings.rulerHeight} px`;
  setSliderProgress(els.rulerHeightSlider);

  // Ruler opacity (0.10..0.85 -> 10..85)
  const opacityPct = Math.round(settings.rulerOpacity * 100);
  els.rulerOpacitySlider.value = String(opacityPct);
  els.rulerOpacityValue.textContent = `${opacityPct}%`;
  setSliderProgress(els.rulerOpacitySlider);

  // Keyboard shortcut select & header badge
  els.shortcutSelect.value = settings.shortcutKey;
  renderShortcutBadge(settings.shortcutKey);
}

function renderShortcutBadge(shortcutKey) {
  els.shortcutBadge.replaceChildren();

  if (shortcutKey === 'none') {
    els.shortcutBadge.classList.add('is-disabled');
    els.shortcutBadge.title = 'Atajo de teclado desactivado';
    els.shortcutBadge.textContent = 'Sin atajo';
    return;
  }

  els.shortcutBadge.classList.remove('is-disabled');
  els.shortcutBadge.title = `Atajo rápido: ${shortcutKey.replace(/\+/g, ' + ')}`;

  const parts = shortcutKey.split('+');
  parts.forEach((part, idx) => {
    if (idx > 0) {
      const plus = document.createElement('span');
      plus.className = 'kbd-plus';
      plus.textContent = '+';
      els.shortcutBadge.appendChild(plus);
    }
    const kbd = document.createElement('kbd');
    kbd.textContent = part;
    els.shortcutBadge.appendChild(kbd);
  });
}

async function notifyActiveTab(settings) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && typeof tab.id === 'number') {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'SETTINGS_UPDATED',
        settings: { ...settings }
      });
    }
  } catch {
    // Ignore restricted pages (chrome://, edge://, Chrome Web Store, etc.)
  }
}

function persistSettings(settings) {
  try {
    chrome.storage.sync.set({ ...settings });
  } catch {
    // Ignore storage errors outside extension context
  }
}

function flushPendingSave() {
  if (saveTimerId !== null) {
    clearTimeout(saveTimerId);
    saveTimerId = null;
    persistSettings(currentSettings);
  }
}

function updateSettings(patch, { debounceStorage = false } = {}) {
  currentSettings = normalizeSettings({ ...currentSettings, ...patch });
  renderUI(currentSettings);
  notifyActiveTab(currentSettings);

  if (debounceStorage) {
    if (saveTimerId !== null) {
      clearTimeout(saveTimerId);
    }
    saveTimerId = setTimeout(() => {
      saveTimerId = null;
      persistSettings(currentSettings);
    }, STORAGE_DEBOUNCE_MS);
  } else {
    if (saveTimerId !== null) {
      clearTimeout(saveTimerId);
      saveTimerId = null;
    }
    persistSettings(currentSettings);
  }
}

function bindEvents() {
  els.bionicToggle.addEventListener('change', () => {
    updateSettings({ bionicEnabled: els.bionicToggle.checked });
  });

  els.rulerToggle.addEventListener('change', () => {
    updateSettings({ rulerEnabled: els.rulerToggle.checked });
  });

  els.fixationSlider.addEventListener('input', () => {
    updateSettings(
      { fixationPercent: Number(els.fixationSlider.value) },
      { debounceStorage: true }
    );
  });
  els.fixationSlider.addEventListener('change', flushPendingSave);

  els.dimOpacitySlider.addEventListener('input', () => {
    const dimOpacity = Number(els.dimOpacitySlider.value) / 100;
    updateSettings({ dimOpacity }, { debounceStorage: true });
  });
  els.dimOpacitySlider.addEventListener('change', flushPendingSave);

  for (const btn of els.modeButtons) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (mode && mode !== currentSettings.rulerMode) {
        updateSettings({ rulerMode: mode });
      }
    });
  }

  for (const swatch of els.swatches) {
    swatch.addEventListener('click', () => {
      const color = swatch.dataset.color;
      if (color) {
        updateSettings({ rulerColor: color });
      }
    });
  }

  els.customColorInput.addEventListener('input', () => {
    updateSettings(
      { rulerColor: els.customColorInput.value },
      { debounceStorage: true }
    );
  });
  els.customColorInput.addEventListener('change', flushPendingSave);

  els.rulerHeightSlider.addEventListener('input', () => {
    updateSettings(
      { rulerHeight: Number(els.rulerHeightSlider.value) },
      { debounceStorage: true }
    );
  });
  els.rulerHeightSlider.addEventListener('change', flushPendingSave);

  els.rulerOpacitySlider.addEventListener('input', () => {
    const opacity = Number(els.rulerOpacitySlider.value) / 100;
    updateSettings({ rulerOpacity: opacity }, { debounceStorage: true });
  });
  els.rulerOpacitySlider.addEventListener('change', flushPendingSave);

  els.shortcutSelect.addEventListener('change', () => {
    updateSettings({ shortcutKey: els.shortcutSelect.value });
  });

  els.resetBtn.addEventListener('click', () => {
    updateSettings({ ...DEFAULT_SETTINGS });
  });

  window.addEventListener('pagehide', flushPendingSave);
}

function bindStorageListener() {
  if (!chrome?.storage?.onChanged) return;

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;

    const patch = {};
    let hasRelevantChange = false;

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        patch[key] = changes[key].newValue;
        hasRelevantChange = true;
      }
    }

    if (hasRelevantChange) {
      currentSettings = normalizeSettings({ ...currentSettings, ...patch });
      renderUI(currentSettings);
    }
  });
}

async function init() {
  bindEvents();
  bindStorageListener();

  try {
    const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
    currentSettings = normalizeSettings(stored);
  } catch {
    currentSettings = { ...DEFAULT_SETTINGS };
  }

  renderUI(currentSettings);
}

init();
