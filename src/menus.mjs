// Makes the File, Edit, View, Voyage and Help menus behave like one desktop menu bar.

const appMenus = [...document.querySelectorAll(".app-menu")];
const submenus = [...document.querySelectorAll(".menu-sub")];
const submenuCloseTimers = new WeakMap();

function isPhoneLayout() {
  return document.body.classList.contains("phone");
}

function cancelSubmenuClose(submenu) {
  const timer = submenuCloseTimers.get(submenu);
  if (timer) {
    clearTimeout(timer);
    submenuCloseTimers.delete(submenu);
  }
}

function positionSubmenu(submenu) {
  if (!submenu.open || isPhoneLayout()) return;
  const summary = submenu.querySelector(":scope > summary");
  const panel = submenu.querySelector(":scope > .menu-sub-items");
  const popover = submenu.closest(".menu-popover");
  if (!summary || !panel || !popover) return;
  const rect = summary.getBoundingClientRect();
  const popoverRect = popover.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  let left = popoverRect.right - 2;
  if (left + panelRect.width > window.innerWidth - 8) {
    left = Math.max(8, popoverRect.left - panelRect.width + 2);
  }
  const top = Math.max(8, Math.min(rect.top - 8, window.innerHeight - panelRect.height - 8));
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

function closeSiblingSubmenus(popover, except = null) {
  if (!popover) return;
  for (const other of popover.querySelectorAll(".menu-sub")) {
    if (other !== except) {
      cancelSubmenuClose(other);
      other.open = false;
    }
  }
}

function closeAppMenus({ restoreFocus = false } = {}) {
  const openMenu = appMenus.find((menu) => menu.open);
  // On a phone the menus are one sheet, which closes with them.
  document.body.classList.remove("menu-open");
  document.getElementById("touch-menu")?.setAttribute("aria-expanded", "false");
  for (const menu of appMenus) {
    menu.open = false;
    menu.querySelector("summary").setAttribute("aria-expanded", "false");
  }
  // Submenus start folded the next time their menu opens.
  for (const submenu of submenus) {
    cancelSubmenuClose(submenu);
    submenu.open = false;
  }
  if (restoreFocus) openMenu?.querySelector("summary").focus();
}

function openAppMenu(menu, { focusFirst = false } = {}) {
  for (const other of appMenus) {
    const open = other === menu;
    other.open = open;
    other.querySelector("summary").setAttribute("aria-expanded", String(open));
  }
  if (focusFirst) {
    menu.querySelector('.menu-popover button:not([hidden]), .menu-popover select, .menu-popover input:not([type="hidden"])')?.focus();
  }
}

for (const menu of appMenus) {
  const summary = menu.querySelector("summary");
  menu.addEventListener("toggle", () => {
    summary.setAttribute("aria-expanded", String(menu.open));
    // On a phone every menu is open at once, as sections of one sheet (touch.mjs).
    if (menu.open && !document.body.classList.contains("menu-open")) for (const other of appMenus) if (other !== menu) other.open = false;
  });
  menu.addEventListener("pointerenter", () => {
    if (appMenus.some((candidate) => candidate.open) && !menu.open) openAppMenu(menu);
  });
  summary.addEventListener("keydown", (event) => {
    const index = appMenus.indexOf(menu);
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const offset = event.key === "ArrowRight" ? 1 : -1;
      const next = appMenus[(index + offset + appMenus.length) % appMenus.length];
      if (appMenus.some((candidate) => candidate.open)) openAppMenu(next);
      next.querySelector("summary").focus();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      openAppMenu(menu, { focusFirst: true });
    }
  });
  menu.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => closeAppMenus()));
  // Checkboxes leave the menu open, so several layers can be switched in one visit.
  menu.querySelectorAll("select").forEach((control) => control.addEventListener("change", () => closeAppMenus()));
  const popover = menu.querySelector(".menu-popover");
  popover?.addEventListener("scroll", () => {
    if (isPhoneLayout()) return;
    const popoverRect = popover.getBoundingClientRect();
    for (const submenu of popover.querySelectorAll(".menu-sub[open]")) {
      const rect = submenu.querySelector(":scope > summary")?.getBoundingClientRect();
      if (!rect || rect.bottom < popoverRect.top || rect.top > popoverRect.bottom) submenu.open = false;
      else positionSubmenu(submenu);
    }
  });
  popover?.addEventListener("pointermove", (event) => {
    if (isPhoneLayout() || event.target.closest(".menu-sub")) return;
    if (event.target.closest("button, .menu-check, .menu-field")) closeSiblingSubmenus(popover);
  });
}

for (const submenu of submenus) {
  const summary = submenu.querySelector(":scope > summary");
  const panel = submenu.querySelector(":scope > .menu-sub-items");
  const popover = submenu.closest(".menu-popover");
  submenu.addEventListener("toggle", () => {
    if (submenu.open && !isPhoneLayout()) {
      closeSiblingSubmenus(popover, submenu);
      positionSubmenu(submenu);
    }
  });
  submenu.addEventListener("pointerenter", () => {
    if (isPhoneLayout()) return;
    cancelSubmenuClose(submenu);
    closeSiblingSubmenus(popover, submenu);
    if (!submenu.open) submenu.open = true;
    positionSubmenu(submenu);
  });
  submenu.addEventListener("pointerleave", () => {
    if (isPhoneLayout()) return;
    cancelSubmenuClose(submenu);
    submenuCloseTimers.set(submenu, setTimeout(() => {
      submenu.open = false;
      submenuCloseTimers.delete(submenu);
    }, 400));
  });
  summary?.addEventListener("keydown", (event) => {
    if (isPhoneLayout() || event.key !== "ArrowRight") return;
    event.preventDefault();
    closeSiblingSubmenus(popover, submenu);
    submenu.open = true;
    positionSubmenu(submenu);
    panel?.querySelector('button:not([hidden]), input:not([disabled]):not([type="hidden"])')?.focus();
  });
  panel?.addEventListener("keydown", (event) => {
    if (isPhoneLayout() || (event.key !== "ArrowLeft" && event.key !== "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    submenu.open = false;
    summary?.focus();
  });
}
// Escape closes an open menu wherever focus is, before anything else sees the key: Safari's engine, which
// the macOS app uses, doesn't focus a checkbox when it's clicked, so focus is often outside the menu.
window.addEventListener("keydown", (event) => {
  // A dialog opened over the chart keeps its own Escape.
  if (event.key !== "Escape" || !appMenus.some((menu) => menu.open) || document.querySelector("dialog:modal")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  closeAppMenus({ restoreFocus: Boolean(document.activeElement?.closest(".app-menu")) });
}, true);
document.addEventListener("pointerdown", (event) => {
  if (event.target.closest(".app-menu, #touch-menu") || (document.body.classList.contains("menu-open") && event.target.closest(".menu-bar"))) return;
  closeAppMenus();
});
