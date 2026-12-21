// First-run welcome prompt and guided spotlight tour of Chartroom's basics.
// Re-accessible anytime from Help > Quick tour.
import { elements } from "./dom.mjs";
import { host, persist, workspace } from "./state.mjs";

const STEPS = [
  {
    title: "The chart canvas",
    body: "Drag to pan and scroll to zoom. Feel free to test each highlighted control as you go. Live cursor coordinates and zoom stay in the bottom-left corner.",
    target: () => document.getElementById("chart-canvas"),
    placement: "center"
  },
  {
    title: "Chart tools",
    body: "Pick a tool here or press its shortcut. Add location (L), Measure (M), Plot route (R), Search area, Add DR, Draw and Add Art cover charting, navigation and custom artwork.",
    target: () => document.querySelector(".left-panel .tool-grid"),
    placement: "right"
  },
  {
    title: "Routes and passage estimates",
    body: "Click waypoints with Plot route (R) to see distance and estimated passage time in the Route panel. Save routes to keep them for later.",
    target: () => document.getElementById("show-route-panel"),
    placement: "bottom"
  },
  {
    title: "Chart items",
    body: "Everything you place or record is listed here by type. Click a heading to fold its group, or any item to inspect, edit, hide or lock it. Shift-drag selects several items at once.",
    target: () => document.querySelector(".right-panel"),
    placement: "left"
  },
  {
    title: "Sharing, mobile and Game link",
    body: "Open File to manage charts, import or export editable chart and drawing PNGs, pair a phone or tablet with Mobile device link, or sync live with Chartroom at Sea via Game link.",
    target: () => document.querySelector('.app-menu[data-menu="file"] > summary'),
    placement: "bottom"
  },
  {
    title: "View and Map",
    body: "Open View to toggle chart marks, drawings, island outlines and tracks. Map reveals Sailwind's islands, mod islands, trade winds and Climate's seasonal winds whenever you want reference.",
    target: () => [
      document.querySelector('.app-menu[data-menu="view"] > summary'),
      document.querySelector('.app-menu[data-menu="map"] > summary')
    ],
    placement: "bottom"
  },
  {
    title: "Live tracking and Voyages",
    body: "Use Voyage to follow your boat live with Voyage Recorder or Coordinate Viewer, compare saved voyages, or share voyages and races on Chartroom Voyages.",
    target: () => document.querySelector('.app-menu[data-menu="voyage"] > summary'),
    placement: "bottom"
  },
  {
    title: "You're ready to chart",
    body: "Open Help > Help and shortcuts anytime for the full shortcut list, or File > Settings for themes and preferences. Replay this tour from Help > Tutorial.",
    target: () => document.querySelector('.app-menu[data-menu="help"] > summary'),
    placement: "bottom"
  }
];

let overlayEl = null;
let spotlightEl = null;
let cardEl = null;
let stepIndex = -1;

export function initTutorial() {
  elements.tutorial?.addEventListener("click", () => startTutorial());
  elements["tutorial-welcome-start"]?.addEventListener("click", () => {
    hideWelcome();
    startTutorial();
  });
  elements["tutorial-welcome-dismiss"]?.addEventListener("click", () => {
    hideWelcome();
    markSeen();
  });
  elements["tutorial-welcome"]?.addEventListener("cancel", () => {
    markSeen();
  });
  if (!workspace.settings.tutorialSeen && !host.device && !window.__skipFirstRunTutorial && elements["tutorial-welcome"]) {
    elements["tutorial-welcome"].showModal();
  }
}

function markSeen() {
  if (workspace.settings.tutorialSeen) return;
  workspace.settings.tutorialSeen = true;
  persist();
}

function hideWelcome() {
  if (elements["tutorial-welcome"]?.open) elements["tutorial-welcome"].close();
}

export function startTutorial() {
  hideWelcome();
  if (!overlayEl) buildOverlay();
  stepIndex = 0;
  renderStep();
}

function closeTutorial() {
  if (!overlayEl) return;
  window.removeEventListener("resize", positionStep);
  window.removeEventListener("keydown", onTutorialKey, true);
  overlayEl.remove();
  overlayEl = null;
  spotlightEl = null;
  cardEl = null;
  stepIndex = -1;
  markSeen();
}

function buildOverlay() {
  const overlay = document.createElement("div");
  overlay.id = "tutorial-overlay";
  overlay.className = "tutorial-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Sailwind Chartroom tutorial");

  const spotlight = document.createElement("div");
  spotlight.className = "tutorial-spotlight";

  const card = document.createElement("div");
  card.className = "tutorial-card";
  card.innerHTML = `
    <div class="tutorial-card-head">
      <span class="tutorial-step-count"></span>
      <button type="button" class="tutorial-close" aria-label="Skip tutorial">Skip</button>
    </div>
    <h3 class="tutorial-title"></h3>
    <p class="tutorial-body"></p>
    <div class="tutorial-nav">
      <button type="button" data-tutorial-back>Back</button>
      <button type="button" class="primary" data-tutorial-next>Next</button>
    </div>
  `;

  card.querySelector(".tutorial-close").addEventListener("click", closeTutorial);
  card.querySelector("[data-tutorial-back]").addEventListener("click", () => {
    if (stepIndex > 0) {
      stepIndex -= 1;
      renderStep();
    }
  });
  card.querySelector("[data-tutorial-next]").addEventListener("click", () => {
    if (stepIndex < STEPS.length - 1) {
      stepIndex += 1;
      renderStep();
    } else {
      closeTutorial();
    }
  });

  overlay.append(spotlight, card);
  document.body.appendChild(overlay);
  overlayEl = overlay;
  spotlightEl = spotlight;
  cardEl = card;
  window.addEventListener("resize", positionStep);
  window.addEventListener("keydown", onTutorialKey, true);
}

function onTutorialKey(event) {
  if (!overlayEl) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeTutorial();
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (stepIndex < STEPS.length - 1) {
      stepIndex += 1;
      renderStep();
    } else {
      closeTutorial();
    }
  } else if (event.key === "ArrowLeft" && stepIndex > 0) {
    event.preventDefault();
    event.stopImmediatePropagation();
    stepIndex -= 1;
    renderStep();
  }
}

function renderStep() {
  if (!overlayEl || stepIndex < 0 || stepIndex >= STEPS.length) return;
  const step = STEPS[stepIndex];
  cardEl.querySelector(".tutorial-step-count").textContent = `Step ${stepIndex + 1} of ${STEPS.length}`;
  cardEl.querySelector(".tutorial-title").textContent = step.title;
  cardEl.querySelector(".tutorial-body").textContent = step.body;
  const backBtn = cardEl.querySelector("[data-tutorial-back]");
  const nextBtn = cardEl.querySelector("[data-tutorial-next]");
  backBtn.disabled = stepIndex === 0;
  nextBtn.textContent = stepIndex === STEPS.length - 1 ? "Done" : "Next";
  positionStep();
  nextBtn.focus();
}

function visibleRect(target) {
  if (!target) return null;
  if (Array.isArray(target)) {
    const rects = target.map((el) => visibleRect(el)).filter(Boolean);
    if (!rects.length) return null;
    const left = Math.min(...rects.map((r) => r.left));
    const top = Math.min(...rects.map((r) => r.top));
    const right = Math.max(...rects.map((r) => r.right));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }
  const rect = target.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return null;
  if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= window.innerWidth || rect.top >= window.innerHeight) return null;
  return rect;
}

function positionStep() {
  if (!overlayEl || stepIndex < 0) return;
  const step = STEPS[stepIndex];
  const rect = visibleRect(step.target?.());
  const pad = 6;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (rect && step.placement !== "center") {
    spotlightEl.hidden = false;
    spotlightEl.style.left = `${Math.max(2, rect.left - pad)}px`;
    spotlightEl.style.top = `${Math.max(2, rect.top - pad)}px`;
    spotlightEl.style.width = `${Math.min(vw - 4, rect.width + pad * 2)}px`;
    spotlightEl.style.height = `${Math.min(vh - 4, rect.height + pad * 2)}px`;
  } else if (rect) {
    spotlightEl.hidden = false;
    spotlightEl.style.left = `${rect.left}px`;
    spotlightEl.style.top = `${rect.top}px`;
    spotlightEl.style.width = `${rect.width}px`;
    spotlightEl.style.height = `${rect.height}px`;
  } else {
    spotlightEl.hidden = true;
  }

  const cardRect = cardEl.getBoundingClientRect();
  const margin = 16;
  const gap = 14;
  let left = (vw - cardRect.width) / 2;
  let top = (vh - cardRect.height) / 2;

  if (rect && step.placement !== "center" && vw >= 640) {
    if (step.placement === "right" && rect.right + gap + cardRect.width + margin <= vw) {
      left = rect.right + gap;
      top = rect.top;
    } else if (step.placement === "left" && rect.left - gap - cardRect.width - margin >= 0) {
      left = rect.left - gap - cardRect.width;
      top = rect.top;
    } else if (step.placement === "bottom" && rect.bottom + gap + cardRect.height + margin <= vh) {
      left = rect.left;
      top = rect.bottom + gap;
    }
  }

  left = Math.max(margin, Math.min(vw - cardRect.width - margin, left));
  top = Math.max(margin, Math.min(vh - cardRect.height - margin, top));
  cardEl.style.left = `${Math.round(left)}px`;
  cardEl.style.top = `${Math.round(top)}px`;
}
