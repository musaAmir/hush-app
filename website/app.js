// Hush website — buildless vanilla JS powering the live macOS desktop demo,
// 2-way synced Settings controls, cursor shake, Shift-peek, and scroll craft.

document.documentElement.classList.add("js");

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const TINTS = {
  neutral: { label: "Neutral", rgb: "0, 0, 0", glow: "rgba(180, 195, 185, 0.14)" },
  forest: { label: "Forest", rgb: "20, 66, 51", glow: "rgba(110, 174, 120, 0.24)" },
  indigo: { label: "Indigo", rgb: "43, 48, 99", glow: "rgba(112, 128, 214, 0.24)" },
  amber: { label: "Amber", rgb: "92, 56, 23", glow: "rgba(218, 152, 82, 0.22)" },
};

const SENSITIVITY_SWEEP = { low: 70, medium: 46, high: 28 };

const state = {
  enabled: true,
  effect: "blur",      // "dim" | "blur"
  tint: "forest",      // "neutral" | "forest" | "indigo" | "amber"
  darkness: 48,        // 5..85 (%)
  blur: 68,            // 0..100 (%)
  grain: 18,           // 0..100 (%)
  fade: 0.5,           // 0.05..2.0 (s)
  peeking: false,
  pausedMinutes: 0,
  pausedUntilText: "",
  shakeEnabled: true,
  peekEnabled: true,
  sensitivity: "medium",
  frontApp: "Notes",
  excludedApps: new Set(),
};

// ===== Topbar Frost & Sticky CTA Reveal =====
const heroSentinel = document.getElementById("hero-cta-sentinel");
function updateTopbarFloat() {
  document.body.classList.toggle("is-float", window.scrollY > 8);
}
window.addEventListener("scroll", updateTopbarFloat, { passive: true });
updateTopbarFloat();

if (heroSentinel && "IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    document.body.classList.toggle("is-past-cta", !entry.isIntersecting && entry.boundingClientRect.top < 80);
  }, { threshold: 0 }).observe(heroSentinel);
}

// ===== Rotating Hero Subline =====
const turnLines = [...document.querySelectorAll(".turn-line")];
if (turnLines.length > 1 && !reduceMotion) {
  let turnIndex = 0;
  setInterval(() => {
    const prev = turnLines[turnIndex];
    turnIndex = (turnIndex + 1) % turnLines.length;
    const next = turnLines[turnIndex];
    prev.classList.remove("is-active");
    prev.classList.add("is-leaving");
    setTimeout(() => prev.classList.remove("is-leaving"), 700);
    next.classList.add("is-active");
  }, 3800);
}

// ===== Desktop Scaling =====
const screenEl = document.getElementById("screen");
const screenStage = document.querySelector(".screen-stage");
const deskSection = document.getElementById("try");
const desktop = document.getElementById("desktop");
const ambientGlow = document.getElementById("ambient-glow");
const miniDesk = document.getElementById("mini-desk");
const miniSummary = document.getElementById("mini-summary");

let desktopScale = 1;
if (screenEl && desktop) {
  new ResizeObserver(([entry]) => {
    desktopScale = entry.contentRect.width / 1280;
    desktop.style.setProperty("--scale", desktopScale);
  }).observe(screenEl);
}

// ===== Toast Helper inside Desktop =====
const toastEl = document.getElementById("desk-toast");
let toastTimer;
function showToast(text) {
  if (!toastEl) return;
  toastEl.textContent = text;
  toastEl.classList.add("is-shown");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-shown"), 1700);
}

// ===== UI Elements for 2-Way Sync =====
const liveStatus = document.getElementById("live-status");
const liveStatusText = document.getElementById("live-status-text");
const quickToggle = document.getElementById("quick-toggle");
const quickStrength = document.getElementById("quick-strength");
const quickEffectBtns = [...document.querySelectorAll("[data-quick-effect]")];
const peekBtn = document.getElementById("peek-btn");

const panel = document.getElementById("hush-panel");
const menubarBtn = document.getElementById("menubar-hush-btn");
const hpStatusCard = document.getElementById("hp-status-card");
const hpStatusTitle = document.getElementById("hp-status-title");
const hpStatusSub = document.getElementById("hp-status-sub");
const hpMiniIllus = document.getElementById("hp-mini-illus");
const hpSwitch = document.getElementById("hp-switch");
const hpEffectBtns = [...document.querySelectorAll("[data-panel-effect]")];
const hpDarkness = document.getElementById("hp-darkness");
const hpDarknessOut = document.getElementById("hp-darkness-out");
const hpBlur = document.getElementById("hp-blur");
const hpBlurOut = document.getElementById("hp-blur-out");
const hpBlurRow = document.getElementById("hp-blur-row");
const hpGrain = document.getElementById("hp-grain");
const hpGrainOut = document.getElementById("hp-grain-out");
const hpPauseToggle = document.getElementById("hp-pause-toggle");
const hpPauseChoices = document.getElementById("hp-pause-choices");
const hpResumeBtn = document.getElementById("hp-resume-btn");
const hpMoreBtn = document.getElementById("hp-more-btn");
const hpMoreMenu = document.getElementById("hp-more-menu");
const hpExcludeFront = document.getElementById("hp-exclude-front");

const syncEffectCards = [...document.querySelectorAll("[data-sync-effect]")];
const syncDarkness = document.getElementById("sync-darkness");
const syncDarknessOut = document.getElementById("sync-darkness-out");
const syncBlur = document.getElementById("sync-blur");
const syncBlurOut = document.getElementById("sync-blur-out");
const syncBlurRow = document.getElementById("sync-blur-row");
const syncGrain = document.getElementById("sync-grain");
const syncGrainOut = document.getElementById("sync-grain-out");
const syncFade = document.getElementById("sync-fade");
const syncFadeOut = document.getElementById("sync-fade-out");
const tintChips = [...document.querySelectorAll("[data-tint]")];
const excChips = [...document.querySelectorAll("[data-exc-app]")];
const toggleShakeBtn = document.getElementById("toggle-shake");
const togglePeekBtn = document.getElementById("toggle-peek");
const sensBtns = [...document.querySelectorAll("[data-sens]")];

function isEffectActive() {
  if (!state.enabled) return false;
  if (state.pausedMinutes > 0) return false;
  if (state.peeking) return false;
  if (state.excludedApps.has(state.frontApp)) return false;
  return true;
}

function renderAll() {
  const active = isEffectActive();
  const frontExcluded = state.excludedApps.has(state.frontApp);
  const tintInfo = TINTS[state.tint] || TINTS.forest;
  const blurPx = Math.round((state.blur / 100) * 24);
  const fadeCss = reduceMotion ? "0s" : `${state.fade.toFixed(2)}s`;

  // Desktop CSS variables & dataset
  desktop.dataset.state = active ? "on" : "off";
  desktop.dataset.effect = state.effect;
  desktop.dataset.tint = state.tint;
  desktop.style.setProperty("--dim", (state.darkness / 100).toFixed(2));
  desktop.style.setProperty("--blur-px", `${blurPx}px`);
  desktop.style.setProperty("--grain", (state.grain / 100).toFixed(2));
  desktop.style.setProperty("--fade", fadeCss);
  desktop.style.setProperty("--tint-rgb", tintInfo.rgb);

  if (screenStage) screenStage.classList.toggle("is-off", !active);
  if (ambientGlow) {
    ambientGlow.style.background = `radial-gradient(62% 55% at 50% 50%, ${tintInfo.glow}, rgba(${tintInfo.rgb}, 0.14) 54%, transparent 78%)`;
  }

  // Mini preview sync
  if (miniDesk) {
    miniDesk.dataset.effect = state.effect;
    miniDesk.style.setProperty("--dim", (state.darkness / 100).toFixed(2));
    miniDesk.style.setProperty("--blur-px", `${blurPx}px`);
    miniDesk.style.setProperty("--grain", (state.grain / 100).toFixed(2));
    miniDesk.style.setProperty("--tint-rgb", tintInfo.rgb);
  }
  if (miniSummary) {
    const modeLabel = state.effect === "blur" ? `Blur · ${state.blur}% blur` : "Dim";
    miniSummary.textContent = `${modeLabel} · ${tintInfo.label} · ${state.darkness}% darkness`;
  }

  // Status labels
  let modeClass = "";
  let statusTitle = state.effect === "blur" ? "Blur on" : "Dimming on";
  let statusSub = "Your active window stays clear.";
  let barText = `${statusTitle} · ${tintInfo.label} · ${state.darkness}%`;

  if (state.peeking) {
    modeClass = "is-peeking";
    statusTitle = "Peeking";
    statusSub = "Release Shift to restore the effect.";
    barText = "Peeking · release to restore";
  } else if (state.pausedMinutes > 0) {
    modeClass = "is-paused";
    statusTitle = "Hush is paused";
    statusSub = `Resumes at ${state.pausedUntilText}.`;
    barText = `Paused for ${state.pausedMinutes === 60 ? "1 hour" : `${state.pausedMinutes} min`}`;
  } else if (frontExcluded && state.enabled) {
    modeClass = "is-paused";
    statusTitle = `${state.frontApp} excluded`;
    statusSub = "Hush pauses while this app is active.";
    barText = `Paused · ${state.frontApp} is excluded`;
  } else if (!state.enabled) {
    modeClass = "is-off";
    statusTitle = "Hush is off";
    statusSub = "All windows stay clear.";
    barText = "Hush is off · all windows clear";
  }

  if (liveStatus) {
    liveStatus.classList.remove("is-off", "is-paused", "is-peeking");
    if (modeClass) liveStatus.classList.add(modeClass);
  }
  if (liveStatusText) liveStatusText.textContent = barText;

  if (hpStatusCard) {
    hpStatusCard.classList.remove("is-off", "is-paused", "is-peeking");
    if (modeClass) hpStatusCard.classList.add(modeClass);
  }
  if (hpStatusTitle) hpStatusTitle.textContent = statusTitle;
  if (hpStatusSub) hpStatusSub.textContent = statusSub;
  if (hpMiniIllus) {
    hpMiniIllus.classList.toggle("is-blur", active && state.effect === "blur");
    hpMiniIllus.classList.toggle("is-off", !active);
  }

  const switchOn = state.enabled && state.pausedMinutes === 0;
  if (hpSwitch) hpSwitch.setAttribute("aria-checked", String(switchOn));
  if (quickToggle) quickToggle.setAttribute("aria-checked", String(switchOn));
  if (peekBtn) peekBtn.classList.toggle("is-peeking", state.peeking);

  // Sync effect selectors
  quickEffectBtns.forEach((b) => {
    const on = b.dataset.quickEffect === state.effect;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-checked", String(on));
  });
  hpEffectBtns.forEach((b) => {
    const on = b.dataset.panelEffect === state.effect;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-checked", String(on));
  });
  syncEffectCards.forEach((b) => {
    const on = b.dataset.syncEffect === state.effect;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-checked", String(on));
  });

  // Sync sliders & outputs
  if (quickStrength) quickStrength.value = String(state.darkness);
  if (hpDarkness) hpDarkness.value = String(state.darkness);
  if (hpDarknessOut) hpDarknessOut.textContent = `${state.darkness}%`;
  if (syncDarkness) syncDarkness.value = String(state.darkness);
  if (syncDarknessOut) syncDarknessOut.textContent = `${state.darkness}%`;

  if (hpBlur) hpBlur.value = String(state.blur);
  if (hpBlurOut) hpBlurOut.textContent = `${state.blur}%`;
  if (syncBlur) syncBlur.value = String(state.blur);
  if (syncBlurOut) syncBlurOut.textContent = `${state.blur}%`;
  if (hpBlurRow) hpBlurRow.classList.toggle("is-disabled", state.effect !== "blur");
  if (syncBlurRow) syncBlurRow.classList.toggle("is-disabled", state.effect !== "blur");

  if (hpGrain) hpGrain.value = String(state.grain);
  if (hpGrainOut) hpGrainOut.textContent = `${state.grain}%`;
  if (syncGrain) syncGrain.value = String(state.grain);
  if (syncGrainOut) syncGrainOut.textContent = `${state.grain}%`;

  if (syncFade) syncFade.value = state.fade.toFixed(2);
  if (syncFadeOut) syncFadeOut.textContent = `${state.fade.toFixed(2)}s`;

  // Sync tints
  tintChips.forEach((c) => {
    const on = c.dataset.tint === state.tint;
    c.classList.toggle("is-on", on);
    c.setAttribute("aria-checked", String(on));
  });

  // Sync pause controls
  const isPaused = state.pausedMinutes > 0;
  if (hpPauseToggle) hpPauseToggle.hidden = isPaused;
  if (hpResumeBtn) hpResumeBtn.hidden = !isPaused;
  if (isPaused && hpPauseChoices) hpPauseChoices.hidden = true;

  // Sync app exceptions
  if (hpExcludeFront) {
    hpExcludeFront.textContent = frontExcluded ? `Include ${state.frontApp}` : `Exclude ${state.frontApp}`;
  }
  excChips.forEach((chip) => {
    const excluded = state.excludedApps.has(chip.dataset.excApp);
    chip.setAttribute("aria-pressed", String(excluded));
    const em = chip.querySelector("em");
    if (em) em.textContent = excluded ? "Excluded" : "Active";
  });

  // Sync gesture toggles
  if (toggleShakeBtn) toggleShakeBtn.setAttribute("aria-checked", String(state.shakeEnabled));
  if (togglePeekBtn) togglePeekBtn.setAttribute("aria-checked", String(state.peekEnabled));
  sensBtns.forEach((b) => {
    const on = b.dataset.sens === state.sensitivity;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-checked", String(on));
  });
}

function markInteracted() {
  if (deskSection) deskSection.classList.add("has-interacted");
}

function toggleEnabled(reason) {
  markInteracted();
  if (state.pausedMinutes > 0) {
    state.pausedMinutes = 0;
    state.enabled = true;
  } else {
    state.enabled = !state.enabled;
  }
  renderAll();
  if (reason) {
    const label = state.enabled ? (state.effect === "blur" ? "Blur on" : "Dimming on") : "Hush off";
    showToast(`${reason} · ${label}`);
  }
}

function setEffect(next) {
  markInteracted();
  state.effect = next;
  if (!state.enabled) state.enabled = true;
  state.pausedMinutes = 0;
  renderAll();
}

function pauseFor(minutes) {
  markInteracted();
  state.pausedMinutes = minutes;
  const until = new Date(Date.now() + minutes * 60000);
  state.pausedUntilText = until.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  renderAll();
  showToast(`Paused for ${minutes === 60 ? "1 hour" : `${minutes} minutes`}`);
}

function resumeHush() {
  markInteracted();
  state.pausedMinutes = 0;
  state.enabled = true;
  renderAll();
  showToast("Hush resumed");
}

function toggleExcludedApp(appName) {
  if (state.excludedApps.has(appName)) {
    state.excludedApps.delete(appName);
    showToast(`Included ${appName}`);
  } else {
    state.excludedApps.add(appName);
    showToast(`Excluded ${appName}`);
  }
  renderAll();
}

// ===== Window Focus + Subtle Rubber-Band Drag =====
const APP_MENUS = {
  Safari: ["File", "Edit", "View", "History", "Bookmarks", "Window"],
  Spotify: ["File", "Edit", "View", "Playback", "Account", "Window"],
  Finder: ["File", "Edit", "View", "Go", "Window", "Help"],
  Zoom: ["Meeting", "Edit", "View", "Window", "Help"],
  Messages: ["File", "Edit", "View", "Conversation", "Window"],
  Notes: ["File", "Edit", "Format", "View", "Window", "Help"],
};

const windows = [...document.querySelectorAll(".win")];
const frontAppEl = document.getElementById("front-app");
const mbMenusEl = document.getElementById("mb-menus");
let stackOrder = windows.filter((w) => !w.classList.contains("is-focused"));

function updateMenuBarMenus(appName) {
  if (!mbMenusEl) return;
  const items = APP_MENUS[appName] || APP_MENUS.Notes;
  mbMenusEl.innerHTML = items.map((label) => `<span>${label}</span>`).join("");
}

function focusWindow(next) {
  const current = document.querySelector(".win.is-focused");
  if (next === current) return;
  const nr = next.getBoundingClientRect();
  const cx = nr.left + nr.width / 2;
  const cy = nr.top + nr.height / 2;
  stackOrder = stackOrder.filter((w) => w !== next);
  if (current) {
    current.classList.remove("is-focused");
    stackOrder.push(current);
  }
  stackOrder.forEach((w, i) => {
    w.style.setProperty("--z", String(10 + i));
    const wr = w.getBoundingClientRect();
    const dist = Math.hypot(wr.left + wr.width / 2 - cx, wr.top + wr.height / 2 - cy);
    w.style.setProperty("--dl", `${Math.min(0.18, dist / 3400).toFixed(3)}s`);
  });
  next.style.setProperty("--dl", "0s");
  next.classList.add("is-focused");
  state.frontApp = next.dataset.app || "Notes";
  if (frontAppEl) frontAppEl.textContent = state.frontApp;
  updateMenuBarMenus(state.frontApp);
  renderAll();
}

// Rubber-band curve (gives smoothly, snaps gently back)
function give(px) {
  const sign = px < 0 ? -1 : 1;
  return sign * (1 - Math.exp(-Math.abs(px) / 72)) * 26;
}

windows.forEach((win) => {
  let dragStart = null;
  win.addEventListener("pointerdown", (e) => {
    closePanel();
    markInteracted();
    focusWindow(win);
    if (e.button !== 0 || reduceMotion) return;
    dragStart = { x: e.clientX, y: e.clientY };
    win.setPointerCapture(e.pointerId);
  });
  win.addEventListener("pointermove", (e) => {
    if (!dragStart) return;
    const dx = (e.clientX - dragStart.x) / (desktopScale || 1);
    const dy = (e.clientY - dragStart.y) / (desktopScale || 1);
    if (Math.hypot(dx, dy) > 4) {
      win.classList.add("is-dragging");
      win.style.transform = `translate3d(${give(dx).toFixed(1)}px, ${give(dy).toFixed(1)}px, 0)`;
    }
  });
  const endDrag = () => {
    if (!dragStart) return;
    dragStart = null;
    win.classList.remove("is-dragging");
    win.style.transform = "";
  };
  win.addEventListener("pointerup", endDrag);
  win.addEventListener("pointercancel", endDrag);
});

// ===== Menu Bar Control Panel Open / Close =====
function openPanel() {
  if (!panel) return;
  panel.hidden = false;
  if (menubarBtn) menubarBtn.setAttribute("aria-expanded", "true");
  desktop.classList.add("has-opened-panel");
  markInteracted();
}
function closePanel() {
  if (!panel) return;
  panel.hidden = true;
  if (menubarBtn) menubarBtn.setAttribute("aria-expanded", "false");
  if (hpMoreMenu) hpMoreMenu.hidden = true;
  if (hpMoreBtn) hpMoreBtn.setAttribute("aria-expanded", "false");
}

if (menubarBtn) {
  menubarBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (panel.hidden) openPanel();
    else closePanel();
  });
}
if (panel) panel.addEventListener("click", (e) => e.stopPropagation());
document.addEventListener("click", closePanel);

// ===== Wire All Controls =====
if (quickToggle) quickToggle.addEventListener("click", () => toggleEnabled());
if (hpSwitch) hpSwitch.addEventListener("click", () => toggleEnabled());

quickEffectBtns.forEach((b) => b.addEventListener("click", () => setEffect(b.dataset.quickEffect)));
hpEffectBtns.forEach((b) => b.addEventListener("click", () => setEffect(b.dataset.panelEffect)));
syncEffectCards.forEach((b) => b.addEventListener("click", () => setEffect(b.dataset.syncEffect)));

function bindLiveSlider(input, onChange) {
  if (!input) return;
  input.addEventListener("pointerdown", () => desktop.classList.add("is-tuning"));
  const stopTune = () => desktop.classList.remove("is-tuning");
  input.addEventListener("pointerup", stopTune);
  input.addEventListener("pointercancel", stopTune);
  input.addEventListener("change", stopTune);
  input.addEventListener("input", () => {
    markInteracted();
    onChange(Number(input.value));
    renderAll();
  });
}

bindLiveSlider(quickStrength, (v) => { state.darkness = v; });
bindLiveSlider(hpDarkness, (v) => { state.darkness = v; });
bindLiveSlider(syncDarkness, (v) => { state.darkness = v; });
bindLiveSlider(hpBlur, (v) => { state.blur = v; });
bindLiveSlider(syncBlur, (v) => { state.blur = v; });
bindLiveSlider(hpGrain, (v) => { state.grain = v; });
bindLiveSlider(syncGrain, (v) => { state.grain = v; });
bindLiveSlider(syncFade, (v) => { state.fade = v; });

tintChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    markInteracted();
    state.tint = chip.dataset.tint;
    renderAll();
  });
});

if (hpPauseToggle) {
  hpPauseToggle.addEventListener("click", () => {
    hpPauseChoices.hidden = !hpPauseChoices.hidden;
  });
}
document.querySelectorAll("[data-pause-min]").forEach((btn) => {
  btn.addEventListener("click", () => pauseFor(Number(btn.dataset.pauseMin)));
});
if (hpResumeBtn) hpResumeBtn.addEventListener("click", resumeHush);

if (hpMoreBtn) {
  hpMoreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = hpMoreMenu.hidden;
    hpMoreMenu.hidden = !open;
    hpMoreBtn.setAttribute("aria-expanded", String(open));
  });
}
if (hpExcludeFront) {
  hpExcludeFront.addEventListener("click", () => {
    toggleExcludedApp(state.frontApp);
    if (hpMoreMenu) hpMoreMenu.hidden = true;
  });
}
document.querySelectorAll('[data-panel-action="settings"]').forEach((btn) => {
  btn.addEventListener("click", () => {
    closePanel();
    const el = document.getElementById("fine-tune");
    if (el) el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  });
});
document.querySelectorAll('[data-panel-action="close"]').forEach((btn) => {
  btn.addEventListener("click", closePanel);
});

excChips.forEach((chip) => {
  chip.addEventListener("click", () => toggleExcludedApp(chip.dataset.excApp));
});

if (toggleShakeBtn) {
  toggleShakeBtn.addEventListener("click", () => {
    state.shakeEnabled = !state.shakeEnabled;
    renderAll();
  });
}
if (togglePeekBtn) {
  togglePeekBtn.addEventListener("click", () => {
    state.peekEnabled = !state.peekEnabled;
    renderAll();
  });
}
sensBtns.forEach((b) => {
  b.addEventListener("click", () => {
    state.sensitivity = b.dataset.sens;
    renderAll();
  });
});

// ===== Hold to Peek (Button + Shift Key) =====
function setPeeking(on) {
  if (!state.peekEnabled && on) return;
  if (state.peeking === on) return;
  state.peeking = on;
  renderAll();
}
if (peekBtn) {
  peekBtn.addEventListener("pointerdown", () => { markInteracted(); setPeeking(true); });
  peekBtn.addEventListener("pointerup", () => setPeeking(false));
  peekBtn.addEventListener("pointerleave", () => setPeeking(false));
  peekBtn.addEventListener("pointercancel", () => setPeeking(false));
  peekBtn.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); setPeeking(true); }
  });
  peekBtn.addEventListener("keyup", () => setPeeking(false));
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closePanel();
    closeLightbox();
  }
  if (e.key === "Shift" && state.peekEnabled && !e.repeat) {
    setPeeking(true);
  }
  if (e.ctrlKey && e.altKey && e.code === "KeyD") {
    e.preventDefault();
    toggleEnabled("Shortcut ⌃⌥D");
  }
});
window.addEventListener("keyup", (e) => {
  if (e.key === "Shift") setPeeking(false);
});
window.addEventListener("blur", () => setPeeking(false));

// ===== Real Cursor Shake Detector over the Mac Desktop =====
let lastX = null;
let dir = 0;
let sweep = 0;
let reversals = [];
let shakeCooldownUntil = 0;

if (screenEl) {
  screenEl.addEventListener("pointermove", (e) => {
    if (!state.shakeEnabled || e.pointerType !== "mouse") return;
    const now = performance.now();
    if (now < shakeCooldownUntil) {
      lastX = e.clientX;
      return;
    }
    if (lastX === null) {
      lastX = e.clientX;
      return;
    }
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    if (Math.abs(dx) < 2) return;

    const nextDir = dx > 0 ? 1 : -1;
    const minSweep = SENSITIVITY_SWEEP[state.sensitivity] || 46;

    if (dir === 0) {
      dir = nextDir;
      sweep = Math.abs(dx);
    } else if (nextDir === dir) {
      sweep += Math.abs(dx);
    } else {
      if (sweep >= minSweep) {
        reversals.push(now);
        reversals = reversals.filter((t) => now - t < 620);
        if (reversals.length >= 3) {
          reversals = [];
          shakeCooldownUntil = now + 700;
          toggleEnabled("Cursor shake");
        }
      }
      dir = nextDir;
      sweep = Math.abs(dx);
    }
  });
  screenEl.addEventListener("pointerleave", () => {
    lastX = null;
    dir = 0;
    sweep = 0;
    reversals = [];
  });
}

// Initial render — starts calmly active so visitors see Hush's focus immediately.
renderAll();

// ===== Bento Full-Size Lightbox =====
const lightbox = document.getElementById("bento-lightbox");
const openLightboxBtn = document.getElementById("open-bento-lightbox");
const bentoTrigger = document.getElementById("bento-trigger");
const closeLightboxBtn = document.getElementById("close-bento-lightbox");

function openLightbox() {
  if (!lightbox) return;
  lightbox.hidden = false;
  document.body.style.overflow = "hidden";
  if (closeLightboxBtn) closeLightboxBtn.focus();
}
function closeLightbox() {
  if (!lightbox || lightbox.hidden) return;
  lightbox.hidden = true;
  document.body.style.overflow = "";
}
if (openLightboxBtn) openLightboxBtn.addEventListener("click", openLightbox);
if (bentoTrigger) {
  bentoTrigger.addEventListener("click", openLightbox);
  bentoTrigger.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLightbox(); }
  });
}
if (closeLightboxBtn) closeLightboxBtn.addEventListener("click", closeLightbox);
if (lightbox) {
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });
}

// Lemon Squeezy checkout URL — paste your real product checkout URL once your store is approved.
// Example: "https://yourstore.lemonsqueezy.com/checkout/buy/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx?embed=1"
const LEMON_SQUEEZY_CHECKOUT_URL = "";

const checkoutNote = document.getElementById("checkout-note");
document.querySelectorAll("[data-checkout-link]").forEach((link) => {
  if (LEMON_SQUEEZY_CHECKOUT_URL) {
    link.href = LEMON_SQUEEZY_CHECKOUT_URL;
  } else {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      if (checkoutNote) {
        checkoutNote.textContent = "Hush Pro checkout is activating soon — download the 14-day free trial above to try every Pro feature now.";
        checkoutNote.hidden = false;
      }
      const pricing = document.getElementById("pricing");
      if (pricing) pricing.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    });
  }
});

// ===== Scroll Reveals =====
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      revealObserver.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -6% 0px" });

  document.querySelectorAll("section").forEach((section) => {
    section.querySelectorAll(".reveal").forEach((el, i) => {
      el.style.setProperty("--i", String(Math.min(i, 5)));
      revealObserver.observe(el);
    });
  });
}
