(() => {
  'use strict';

  if (window.__brExtInitialized) {
    return;
  }
  window.__brExtInitialized = true;

  const DEFAULT_SETTINGS = {
    bionicEnabled: false,
    rulerEnabled: false,
    fixationPercent: 45,
    dimOpacity: 0.6,
    rulerMode: 'highlight',
    rulerColor: '#ffe066',
    rulerHeight: 40,
    rulerOpacity: 0.35,
    shortcutKey: 'Alt+B'
  };

  const SHORTCUT_MAP = {
    'Alt+B': { alt: true, ctrl: false, shift: false, code: 'KeyB' },
    'Alt+R': { alt: true, ctrl: false, shift: false, code: 'KeyR' },
    'Alt+F': { alt: true, ctrl: false, shift: false, code: 'KeyF' },
    'Alt+Shift+B': { alt: true, ctrl: false, shift: true, code: 'KeyB' },
    'Ctrl+Shift+Y': { alt: false, ctrl: true, shift: true, code: 'KeyY' },
    none: null
  };

  const IGNORED_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEXTAREA',
    'INPUT',
    'CODE',
    'PRE',
    'SVG',
    'SELECT',
    'OPTION',
    'CANVAS',
    'MATH',
    'IFRAME'
  ]);

  const WORD_REGEX = /\p{L}+/gu;
  const HAS_LETTER_REGEX = /\p{L}/u;
  const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  const MUTATION_DEBOUNCE_MS = 150;

  let settings = { ...DEFAULT_SETTINGS };
  let lastActivePair = null;

  // Bionic reading state
  const originalTextMap = new WeakMap();
  const activeWrappers = new Set();
  let mutationObserver = null;
  let mutationDebounceTimer = null;
  const pendingMutationNodes = new Set();
  let isMutatingDom = false;
  let pendingBodyInit = false;

  // Focus ruler state
  let rulerRoot = null;
  let rulerHighlightEl = null;
  let rulerFocusTopEl = null;
  let rulerFocusBottomEl = null;
  let rulerRafId = 0;
  let lastMouseY = Math.round(window.innerHeight / 2);
  let mouseListenerAttached = false;

  function clampNumber(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, num));
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rulerMode = src.rulerMode === 'focus' ? 'focus' : 'highlight';
    const rulerColor =
      typeof src.rulerColor === 'string' && HEX_COLOR_REGEX.test(src.rulerColor.trim())
        ? src.rulerColor.trim()
        : DEFAULT_SETTINGS.rulerColor;
    const shortcutKey =
      typeof src.shortcutKey === 'string' &&
      Object.prototype.hasOwnProperty.call(SHORTCUT_MAP, src.shortcutKey)
        ? src.shortcutKey
        : DEFAULT_SETTINGS.shortcutKey;

    return {
      bionicEnabled: Boolean(src.bionicEnabled),
      rulerEnabled: Boolean(src.rulerEnabled),
      fixationPercent: Math.round(
        clampNumber(src.fixationPercent, 30, 60, DEFAULT_SETTINGS.fixationPercent)
      ),
      dimOpacity: clampNumber(src.dimOpacity, 0.3, 1.0, DEFAULT_SETTINGS.dimOpacity),
      rulerMode,
      rulerColor,
      rulerHeight: Math.round(
        clampNumber(src.rulerHeight, 20, 120, DEFAULT_SETTINGS.rulerHeight)
      ),
      rulerOpacity: clampNumber(
        src.rulerOpacity,
        0.1,
        0.85,
        DEFAULT_SETTINGS.rulerOpacity
      ),
      shortcutKey
    };
  }

  function hexToRgba(hex, opacity) {
    let clean = hex.replace('#', '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    const intVal = parseInt(clean, 16);
    const r = (intVal >> 16) & 255;
    const g = (intVal >> 8) & 255;
    const b = intVal & 255;
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }

  // =========================================================================
  // Bionic Reading
  // =========================================================================

  function getBoldLength(wordLength, percent) {
    if (wordLength <= 2) {
      return 1;
    }
    return Math.max(1, Math.min(wordLength, Math.ceil((wordLength * percent) / 100)));
  }

  function isOwnElement(el) {
    if (!el || !el.classList) {
      return false;
    }
    return (
      el.classList.contains('br-bionic-wrap') ||
      el.classList.contains('bionic-bold') ||
      el.classList.contains('bionic-dim') ||
      el.classList.contains('br-ext-ruler-root') ||
      el.id === 'br-ext-ruler-root'
    );
  }

  function isInsideIgnoredElement(node) {
    let el = node && node.nodeType === Node.ELEMENT_NODE ? node : node && node.parentElement;
    while (el) {
      const tagName = el.tagName ? el.tagName.toUpperCase() : '';
      if (IGNORED_TAGS.has(tagName)) {
        return true;
      }
      if (el.isContentEditable) {
        return true;
      }
      if (isOwnElement(el)) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function populateWrapper(wrapper, text, percent) {
    const fragment = document.createDocumentFragment();
    WORD_REGEX.lastIndex = 0;
    let lastIndex = 0;
    let match;

    while ((match = WORD_REGEX.exec(text)) !== null) {
      if (match.index > lastIndex) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const word = match[0];
      const chars = Array.from(word);
      const boldLen = getBoldLength(chars.length, percent);
      const boldPart = chars.slice(0, boldLen).join('');
      const restPart = chars.slice(boldLen).join('');

      const boldEl = document.createElement('b');
      boldEl.className = 'bionic-bold';
      boldEl.textContent = boldPart;
      fragment.appendChild(boldEl);

      if (restPart.length > 0) {
        const dimEl = document.createElement('span');
        dimEl.className = 'bionic-dim';
        dimEl.textContent = restPart;
        fragment.appendChild(dimEl);
      }

      lastIndex = match.index + word.length;
    }

    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    wrapper.textContent = '';
    wrapper.appendChild(fragment);
  }

  function transformTextNode(textNode, percent) {
    if (!textNode || !textNode.parentNode) {
      return;
    }
    const originalText = textNode.nodeValue;
    if (!originalText || !HAS_LETTER_REGEX.test(originalText)) {
      return;
    }
    if (isInsideIgnoredElement(textNode)) {
      return;
    }

    const wrapper = document.createElement('span');
    wrapper.className = 'br-bionic-wrap';
    populateWrapper(wrapper, originalText, percent);

    originalTextMap.set(wrapper, originalText);
    activeWrappers.add(wrapper);
    textNode.parentNode.replaceChild(wrapper, textNode);
  }

  function applyBionicToRoot(root, percent) {
    if (!root) {
      return;
    }
    if (root.nodeType === Node.TEXT_NODE) {
      isMutatingDom = true;
      try {
        transformTextNode(root, percent);
      } finally {
        isMutatingDom = false;
      }
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) {
      return;
    }
    if (root.nodeType === Node.ELEMENT_NODE && isInsideIgnoredElement(root)) {
      return;
    }

    const textNodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const val = node.nodeValue;
        if (!val || !HAS_LETTER_REGEX.test(val)) {
          return NodeFilter.FILTER_REJECT;
        }
        if (isInsideIgnoredElement(node)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    let current;
    while ((current = walker.nextNode()) !== null) {
      textNodes.push(current);
    }

    if (textNodes.length === 0) {
      return;
    }

    isMutatingDom = true;
    try {
      for (let i = 0; i < textNodes.length; i++) {
        transformTextNode(textNodes[i], percent);
      }
    } finally {
      isMutatingDom = false;
    }
  }

  function updateBionicPercent(percent) {
    isMutatingDom = true;
    try {
      for (const wrapper of activeWrappers) {
        if (!wrapper.isConnected || !wrapper.parentNode) {
          activeWrappers.delete(wrapper);
          continue;
        }
        const originalText = originalTextMap.get(wrapper);
        if (typeof originalText === 'string') {
          populateWrapper(wrapper, originalText, percent);
        }
      }
    } finally {
      isMutatingDom = false;
    }
  }

  function flushPendingMutations() {
    mutationDebounceTimer = null;
    if (!settings.bionicEnabled || pendingMutationNodes.size === 0) {
      pendingMutationNodes.clear();
      return;
    }

    const nodesToProcess = Array.from(pendingMutationNodes);
    pendingMutationNodes.clear();

    for (let i = 0; i < nodesToProcess.length; i++) {
      const node = nodesToProcess[i];
      if (!node.isConnected) {
        continue;
      }
      applyBionicToRoot(node, settings.fixationPercent);
    }
  }

  function startMutationObserver() {
    if (mutationObserver || !document.body) {
      return;
    }

    mutationObserver = new MutationObserver((mutations) => {
      if (!settings.bionicEnabled || isMutatingDom) {
        return;
      }

      let queued = false;
      for (let i = 0; i < mutations.length; i++) {
        const mutation = mutations[i];
        if (mutation.type !== 'childList' || mutation.addedNodes.length === 0) {
          continue;
        }
        if (isInsideIgnoredElement(mutation.target)) {
          continue;
        }

        for (let j = 0; j < mutation.addedNodes.length; j++) {
          const added = mutation.addedNodes[j];
          if (added.nodeType === Node.ELEMENT_NODE) {
            if (!isInsideIgnoredElement(added)) {
              pendingMutationNodes.add(added);
              queued = true;
            }
          } else if (added.nodeType === Node.TEXT_NODE) {
            if (
              added.nodeValue &&
              HAS_LETTER_REGEX.test(added.nodeValue) &&
              !isInsideIgnoredElement(added)
            ) {
              pendingMutationNodes.add(added);
              queued = true;
            }
          }
        }
      }

      if (queued) {
        if (mutationDebounceTimer !== null) {
          clearTimeout(mutationDebounceTimer);
        }
        mutationDebounceTimer = setTimeout(flushPendingMutations, MUTATION_DEBOUNCE_MS);
      }
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  function stopMutationObserver() {
    if (mutationDebounceTimer !== null) {
      clearTimeout(mutationDebounceTimer);
      mutationDebounceTimer = null;
    }
    pendingMutationNodes.clear();
    if (mutationObserver) {
      mutationObserver.disconnect();
      mutationObserver = null;
    }
  }

  function setDimOpacityVar(value) {
    if (document.documentElement) {
      document.documentElement.style.setProperty('--br-dim-opacity', String(value));
    }
  }

  function removeDimOpacityVar() {
    if (document.documentElement) {
      document.documentElement.style.removeProperty('--br-dim-opacity');
    }
  }

  function enableBionic() {
    if (!document.body) {
      if (!pendingBodyInit) {
        pendingBodyInit = true;
        document.addEventListener(
          'DOMContentLoaded',
          () => {
            pendingBodyInit = false;
            if (settings.bionicEnabled) {
              enableBionic();
            }
          },
          { once: true }
        );
      }
      return;
    }

    setDimOpacityVar(settings.dimOpacity);
    applyBionicToRoot(document.body, settings.fixationPercent);
    startMutationObserver();
  }

  function disableBionic() {
    stopMutationObserver();
    removeDimOpacityVar();

    if (activeWrappers.size === 0) {
      return;
    }

    isMutatingDom = true;
    try {
      for (const wrapper of activeWrappers) {
        const originalText = originalTextMap.get(wrapper);
        if (wrapper.parentNode && typeof originalText === 'string') {
          wrapper.parentNode.replaceChild(document.createTextNode(originalText), wrapper);
        }
        originalTextMap.delete(wrapper);
      }
      activeWrappers.clear();
    } finally {
      isMutatingDom = false;
    }
  }

  // =========================================================================
  // Focus Ruler
  // =========================================================================

  function renderRulerPosition() {
    rulerRafId = 0;
    if (!rulerRoot) {
      return;
    }

    const halfHeight = settings.rulerHeight / 2;

    if (settings.rulerMode === 'highlight') {
      const top = lastMouseY - halfHeight;
      rulerHighlightEl.style.transform = `translate3d(0, ${top}px, 0)`;
    } else {
      const topHeight = Math.max(0, lastMouseY - halfHeight);
      const bottomTop = Math.max(0, lastMouseY + halfHeight);
      rulerFocusTopEl.style.height = `${topHeight}px`;
      rulerFocusBottomEl.style.top = `${bottomTop}px`;
    }
  }

  function updateRulerAppearance() {
    if (!rulerRoot) {
      return;
    }

    if (settings.rulerMode === 'highlight') {
      rulerHighlightEl.classList.remove('br-ext-ruler-hidden');
      rulerFocusTopEl.classList.add('br-ext-ruler-hidden');
      rulerFocusBottomEl.classList.add('br-ext-ruler-hidden');

      rulerHighlightEl.style.height = `${settings.rulerHeight}px`;
      rulerHighlightEl.style.backgroundColor = hexToRgba(
        settings.rulerColor,
        settings.rulerOpacity
      );
    } else {
      rulerHighlightEl.classList.add('br-ext-ruler-hidden');
      rulerFocusTopEl.classList.remove('br-ext-ruler-hidden');
      rulerFocusBottomEl.classList.remove('br-ext-ruler-hidden');

      const overlayColor = `rgba(0, 0, 0, ${settings.rulerOpacity})`;
      rulerFocusTopEl.style.backgroundColor = overlayColor;
      rulerFocusBottomEl.style.backgroundColor = overlayColor;
    }

    renderRulerPosition();
  }

  function onMouseMove(event) {
    lastMouseY = event.clientY;
    if (!rulerRafId) {
      rulerRafId = window.requestAnimationFrame(renderRulerPosition);
    }
  }

  function enableRuler() {
    if (!rulerRoot) {
      const mountTarget = document.documentElement || document.body;
      if (!mountTarget) {
        return;
      }

      rulerRoot = document.createElement('div');
      rulerRoot.id = 'br-ext-ruler-root';
      rulerRoot.className = 'br-ext-ruler-root';
      rulerRoot.setAttribute('aria-hidden', 'true');

      rulerHighlightEl = document.createElement('div');
      rulerHighlightEl.className = 'br-ext-ruler-highlight';

      rulerFocusTopEl = document.createElement('div');
      rulerFocusTopEl.className = 'br-ext-ruler-focus-top';

      rulerFocusBottomEl = document.createElement('div');
      rulerFocusBottomEl.className = 'br-ext-ruler-focus-bottom';

      rulerRoot.appendChild(rulerHighlightEl);
      rulerRoot.appendChild(rulerFocusTopEl);
      rulerRoot.appendChild(rulerFocusBottomEl);

      isMutatingDom = true;
      try {
        mountTarget.appendChild(rulerRoot);
      } finally {
        isMutatingDom = false;
      }
    }

    if (!mouseListenerAttached) {
      window.addEventListener('mousemove', onMouseMove, { passive: true });
      mouseListenerAttached = true;
    }

    updateRulerAppearance();
  }

  function disableRuler() {
    if (mouseListenerAttached) {
      window.removeEventListener('mousemove', onMouseMove);
      mouseListenerAttached = false;
    }

    if (rulerRafId) {
      window.cancelAnimationFrame(rulerRafId);
      rulerRafId = 0;
    }

    if (rulerRoot) {
      isMutatingDom = true;
      try {
        if (rulerRoot.parentNode) {
          rulerRoot.parentNode.removeChild(rulerRoot);
        }
      } finally {
        isMutatingDom = false;
      }
      rulerRoot = null;
      rulerHighlightEl = null;
      rulerFocusTopEl = null;
      rulerFocusBottomEl = null;
    }
  }

  // =========================================================================
  // Settings Application
  // =========================================================================

  function applySettings(nextRaw) {
    const prev = settings;
    const next = normalizeSettings(nextRaw);
    settings = next;

    // Bionic Reading transitions
    if (next.bionicEnabled && !prev.bionicEnabled) {
      enableBionic();
    } else if (!next.bionicEnabled && prev.bionicEnabled) {
      disableBionic();
    } else if (next.bionicEnabled) {
      if (next.fixationPercent !== prev.fixationPercent) {
        updateBionicPercent(next.fixationPercent);
      }
      if (next.dimOpacity !== prev.dimOpacity) {
        setDimOpacityVar(next.dimOpacity);
      }
    }

    // Focus Ruler transitions
    if (next.rulerEnabled && !prev.rulerEnabled) {
      enableRuler();
    } else if (!next.rulerEnabled && prev.rulerEnabled) {
      disableRuler();
    } else if (
      next.rulerEnabled &&
      (next.rulerMode !== prev.rulerMode ||
        next.rulerColor !== prev.rulerColor ||
        next.rulerHeight !== prev.rulerHeight ||
        next.rulerOpacity !== prev.rulerOpacity)
    ) {
      updateRulerAppearance();
    }
  }

  // =========================================================================
  // Configurable Keyboard Shortcut
  // =========================================================================

  function isEditableTarget(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) {
      return false;
    }
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    return Boolean(el.isContentEditable);
  }

  function onKeyDown(event) {
    if (settings.shortcutKey === 'none') {
      return;
    }

    const combo = SHORTCUT_MAP[settings.shortcutKey];
    if (!combo) {
      return;
    }

    if (
      event.altKey !== combo.alt ||
      event.ctrlKey !== combo.ctrl ||
      event.shiftKey !== combo.shift ||
      event.metaKey ||
      event.code !== combo.code
    ) {
      return;
    }

    if (isEditableTarget(document.activeElement) || isEditableTarget(event.target)) {
      return;
    }

    event.preventDefault();

    let patch;
    if (settings.bionicEnabled || settings.rulerEnabled) {
      lastActivePair = {
        bionicEnabled: settings.bionicEnabled,
        rulerEnabled: settings.rulerEnabled
      };
      patch = {
        bionicEnabled: false,
        rulerEnabled: false
      };
    } else {
      patch = lastActivePair
        ? { ...lastActivePair }
        : { bionicEnabled: true, rulerEnabled: false };
    }

    applySettings({ ...settings, ...patch });

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      try {
        chrome.storage.sync.set(patch);
      } catch (_) {
        // Ignore storage errors if extension context was invalidated
      }
    }
  }

  window.addEventListener('keydown', onKeyDown, false);

  // =========================================================================
  // Chrome Storage & Runtime Messaging
  // =========================================================================

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync' || !changes) {
        return;
      }

      const next = { ...settings };
      let changed = false;
      const keys = Object.keys(DEFAULT_SETTINGS);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (Object.prototype.hasOwnProperty.call(changes, key)) {
          next[key] = changes[key].newValue;
          changed = true;
        }
      }

      if (changed) {
        applySettings(next);
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'SETTINGS_UPDATED' && msg.settings) {
        applySettings({ ...settings, ...msg.settings });
      }
    });
  }

  // Initial load: stay completely idle if both features are disabled
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    try {
      chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          return;
        }
        const initial = normalizeSettings(items);
        if (initial.bionicEnabled || initial.rulerEnabled) {
          applySettings(initial);
        } else {
          settings = initial;
        }
      });
    } catch (_) {
      // Ignore if extension context is unavailable
    }
  }
})();
