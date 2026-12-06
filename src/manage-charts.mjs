// File > Manage charts: a folder tree like a file manager's. Folders come first and open to show their
// charts; charts in no folder follow. Click, Ctrl-click, Shift-click, or tick checkboxes to select,
// double-click a name to rename it, and drag charts onto a folder to move them.
import { makeId } from "./model.mjs";
import { chartGroups, createFolder, deleteFolder, moveChartToFolder, renameFolder, shiftChart, shiftFolder } from "./folders.mjs";
import { elements, showToast } from "./dom.mjs";
import { persist, resetHistory, workspace } from "./state.mjs";
import { renderEverything } from "./panels.mjs";
import { fitData } from "./render.mjs";

// Selected rows as "folder:<id>" / "chart:<id>". Closed folders are remembered while Chartroom runs.
const selected = new Set();
const closedFolders = new Set();
let anchorKey = null;
let focusKey = null;
let renaming = null;

function keyOf(kind, id) {
  return `${kind}:${id}`;
}

function parseKey(key) {
  if (!key) return null;
  const separator = key.indexOf(":");
  if (separator <= 0) return null;
  return { kind: key.slice(0, separator), id: key.slice(separator + 1) };
}

function existsKey(key) {
  const item = parseKey(key);
  if (!item) return false;
  return (item.kind === "folder" ? workspace.folders : workspace.charts).some((entry) => entry.id === item.id);
}

function visibleRows() {
  const rows = [];
  for (const { folder, charts } of chartGroups(workspace)) {
    if (folder) {
      rows.push({ kind: "folder", id: folder.id, key: keyOf("folder", folder.id) });
      if (!closedFolders.has(folder.id)) {
        for (const chart of charts) rows.push({ kind: "chart", id: chart.id, key: keyOf("chart", chart.id) });
      }
    } else {
      for (const chart of charts) rows.push({ kind: "chart", id: chart.id, key: keyOf("chart", chart.id) });
    }
  }
  return rows;
}

function selectedItems() {
  const folders = workspace.folders.filter((folder) => selected.has(keyOf("folder", folder.id)));
  const charts = workspace.charts.filter((chart) => selected.has(keyOf("chart", chart.id)));
  return { folders, charts };
}

function singleSelected() {
  if (selected.size !== 1) return null;
  return parseKey([...selected][0]);
}

function setSingleSelection(kind, id) {
  const key = keyOf(kind, id);
  selected.clear();
  selected.add(key);
  anchorKey = key;
  focusKey = key;
}

function toggleKey(key) {
  if (selected.has(key)) selected.delete(key);
  else selected.add(key);
}

function selectRange(fromKey, toKey) {
  const rows = visibleRows();
  const fromIndex = rows.findIndex((row) => row.key === fromKey);
  const toIndex = rows.findIndex((row) => row.key === toKey);
  if (fromIndex < 0 || toIndex < 0) {
    selected.clear();
    selected.add(toKey);
    return;
  }
  const start = Math.min(fromIndex, toIndex);
  const end = Math.max(fromIndex, toIndex);
  selected.clear();
  for (let index = start; index <= end; index += 1) selected.add(rows[index].key);
}

export function initManageCharts() {
  elements["manage-charts"].addEventListener("click", () => {
    setSingleSelection("chart", workspace.activeChartId);
    renaming = null;
    // The open chart is selected, so its folder opens to show it.
    const folderId = workspace.charts.find((chart) => chart.id === workspace.activeChartId)?.folderId;
    if (folderId) closedFolders.delete(folderId);
    renderManageCharts();
    elements["manage-dialog"].showModal();
    focusRowElement(focusKey);
  });
  elements["manage-new-folder"].addEventListener("click", () => {
    const folder = createFolder(workspace, "New folder", makeId("folder"));
    setSingleSelection("folder", folder.id);
    renaming = { kind: "folder", id: folder.id };
    changed();
  });
  elements["manage-open"].addEventListener("click", () => {
    const { folders, charts } = selectedItems();
    if (charts.length === 1 && !folders.length) openChart(charts[0].id);
  });
  elements["manage-rename"].addEventListener("click", () => {
    const item = singleSelected();
    if (!item) return;
    renaming = item;
    renderManageCharts();
  });
  elements["manage-move"].addEventListener("change", (event) => {
    const target = event.target.value;
    if (target === "__mixed__") return;
    const { folders, charts } = selectedItems();
    if (!charts.length || folders.length) return;
    for (const chart of charts) moveChartToFolder(workspace, chart.id, target);
    if (target) closedFolders.delete(target);
    changed();
  });
  elements["manage-up"].addEventListener("click", () => shift(-1));
  elements["manage-down"].addEventListener("click", () => shift(1));
  elements["manage-delete"].addEventListener("click", removeSelected);
  // Charts dropped on the empty space below the tree leave their folder.
  const tree = elements["manage-list"];
  tree.addEventListener("dragover", (event) => {
    if (event.target === tree) event.preventDefault();
  });
  tree.addEventListener("drop", (event) => {
    if (event.target !== tree) return;
    event.preventDefault();
    dropChart(event, "");
  });
  tree.addEventListener("keydown", handleTreeKeydown);
}

function handleTreeKeydown(event) {
  if (renaming) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const rows = visibleRows();
    if (!rows.length) return;
    const currentKey = focusKey ?? [...selected][0] ?? null;
    const currentIndex = rows.findIndex((row) => row.key === currentKey);
    const step = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = currentIndex < 0
      ? (step > 0 ? 0 : rows.length - 1)
      : Math.max(0, Math.min(rows.length - 1, currentIndex + step));
    const next = rows[nextIndex];
    if (event.shiftKey) {
      const anchor = anchorKey && rows.some((row) => row.key === anchorKey) ? anchorKey : (currentKey ?? next.key);
      anchorKey = anchor;
      selectRange(anchor, next.key);
      focusKey = next.key;
    } else {
      setSingleSelection(next.kind, next.id);
    }
    syncSelectionDom();
    renderToolbar();
    focusRowElement(next.key);
    return;
  }
  if (event.key === "ArrowRight") {
    const target = parseKey(focusKey) ?? singleSelected();
    if (target?.kind === "folder" && closedFolders.has(target.id)) {
      event.preventDefault();
      closedFolders.delete(target.id);
      renderManageCharts({ focusRow: true });
    }
    return;
  }
  if (event.key === "ArrowLeft") {
    const target = parseKey(focusKey) ?? singleSelected();
    if (!target) return;
    if (target.kind === "folder" && !closedFolders.has(target.id)) {
      event.preventDefault();
      closeFolder(target.id);
      renderManageCharts({ focusRow: true });
    } else if (target.kind === "chart") {
      const chart = workspace.charts.find((item) => item.id === target.id);
      if (chart?.folderId) {
        event.preventDefault();
        setSingleSelection("folder", chart.folderId);
        syncSelectionDom();
        renderToolbar();
        focusRowElement(focusKey);
      }
    }
    return;
  }
  if (event.key === "Enter") {
    if (event.target.closest("button")) return;
    const item = singleSelected();
    if (!item) return;
    event.preventDefault();
    if (item.kind === "chart") openChart(item.id);
    else {
      if (closedFolders.has(item.id)) closedFolders.delete(item.id);
      else closeFolder(item.id);
      renderManageCharts({ focusRow: true });
    }
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
    event.preventDefault();
    const chartRows = visibleRows().filter((row) => row.kind === "chart");
    selected.clear();
    for (const row of chartRows) selected.add(row.key);
    if (chartRows.length) {
      anchorKey = chartRows[0].key;
      focusKey = chartRows.at(-1).key;
    }
    syncSelectionDom();
    renderToolbar();
    return;
  }
  if (event.key === "F2" && selected.size === 1) elements["manage-rename"].click();
  if (event.key === "Delete") removeSelected();
}

function openChart(chartId) {
  if (chartId && chartId !== workspace.activeChartId) {
    workspace.activeChartId = chartId;
    resetHistory();
    persist();
    renderEverything();
  }
  elements["manage-dialog"].close();
}

function closeFolder(folderId) {
  closedFolders.add(folderId);
  const folderKey = keyOf("folder", folderId);
  const hiddenCharts = new Set(
    workspace.charts.filter((chart) => chart.folderId === folderId).map((chart) => keyOf("chart", chart.id))
  );
  let removedSelected = false;
  for (const key of [...selected]) {
    if (hiddenCharts.has(key)) {
      selected.delete(key);
      removedSelected = true;
    }
  }
  if (removedSelected && !selected.size) selected.add(folderKey);
  if (hiddenCharts.has(focusKey)) focusKey = folderKey;
  if (hiddenCharts.has(anchorKey)) anchorKey = folderKey;
}

function changed(options) {
  persist();
  renderEverything();
  renderManageCharts(options);
}

function shift(direction) {
  const item = singleSelected();
  if (!item) return;
  if (item.kind === "folder") shiftFolder(workspace, item.id, direction);
  else shiftChart(workspace, item.id, direction);
  changed();
}

function folderName(id) {
  return workspace.folders.find((folder) => folder.id === id)?.name ?? "";
}

function rowElementForKey(key) {
  const item = parseKey(key);
  if (!item) return null;
  const selector = item.kind === "folder" ? `[data-folder="${CSS.escape(item.id)}"]` : `[data-chart="${CSS.escape(item.id)}"]`;
  return elements["manage-list"].querySelector(selector);
}

function focusRowElement(key) {
  const element = rowElementForKey(key);
  if (!element) return;
  element.focus();
  element.scrollIntoView({ block: "nearest" });
}

function renderManageCharts({ focusRow = false } = {}) {
  const list = elements["manage-list"];
  const scrollTop = list.scrollTop;
  const hadListFocus = list.contains(document.activeElement);
  for (const key of [...selected]) {
    if (!existsKey(key)) selected.delete(key);
  }
  if (!existsKey(anchorKey)) anchorKey = null;
  if (!existsKey(focusKey)) focusKey = null;

  const groups = chartGroups(workspace);
  const rows = [];
  for (const { folder, charts } of groups) {
    if (folder) {
      rows.push(folderRow(folder, charts.length));
      if (!closedFolders.has(folder.id)) rows.push(...charts.map((chart) => chartRow(chart, 1)));
    } else {
      rows.push(...charts.map((chart) => chartRow(chart, 0)));
    }
  }
  list.replaceChildren(...rows);
  list.scrollTop = scrollTop;
  renderToolbar();
  list.querySelector(".manage-rename-input")?.select();
  if (!renaming && (focusRow || hadListFocus) && elements["manage-dialog"].open && focusKey) focusRowElement(focusKey);
}

function syncCheckButton(button, isSelected, name) {
  button.classList.toggle("is-checked", isSelected);
  button.textContent = isSelected ? "✓" : "";
  button.setAttribute("aria-pressed", String(isSelected));
  button.setAttribute("aria-label", isSelected ? `Deselect ${name}` : `Select ${name}`);
}

function syncSelectionDom() {
  for (const element of elements["manage-list"].querySelectorAll(".manage-row")) {
    const kind = element.dataset.folder ? "folder" : "chart";
    const id = element.dataset.folder || element.dataset.chart;
    const isSelected = selected.has(keyOf(kind, id));
    element.classList.toggle("is-selected", isSelected);
    element.setAttribute("aria-selected", String(isSelected));
    const check = element.querySelector(".manage-check");
    if (check) {
      const chartName = workspace.charts.find((chart) => chart.id === id)?.name ?? "chart";
      syncCheckButton(check, isSelected, chartName);
    }
  }
}

function selectionSummary(folders, charts) {
  if (charts.length === 1 && !folders.length) {
    const chart = charts[0];
    return `${chart.folderId ? `${folderName(chart.folderId)} › ` : ""}${chart.name}${chart.id === workspace.activeChartId ? " (open)" : ""}`;
  }
  if (folders.length === 1 && !charts.length) {
    const folder = folders[0];
    return `${folder.name} · ${workspace.charts.filter((item) => item.folderId === folder.id).length} charts`;
  }
  const parts = [];
  if (charts.length) parts.push(`${charts.length} chart${charts.length === 1 ? "" : "s"}`);
  if (folders.length) parts.push(`${folders.length} folder${folders.length === 1 ? "" : "s"}`);
  return parts.length ? `${parts.join(", ")} selected` : "";
}

function renderToolbar() {
  const { folders, charts } = selectedItems();
  const totalSelected = folders.length + charts.length;
  const single = singleSelected();
  const singleChart = single?.kind === "chart" ? charts[0] : null;
  const singleFolder = single?.kind === "folder" ? folders[0] : null;

  elements["manage-open"].disabled = !(charts.length === 1 && !folders.length && charts[0].id !== workspace.activeChartId);
  elements["manage-rename"].disabled = totalSelected !== 1;
  elements["manage-delete"].disabled = totalSelected === 0;
  elements["manage-delete"].textContent = totalSelected > 1 ? `Delete (${totalSelected})` : "Delete";

  const move = elements["manage-move"];
  const canMoveCharts = charts.length >= 1 && !folders.length;
  move.disabled = !canMoveCharts;
  const folderOptions = [new Option("No folder", ""), ...workspace.folders.map((entry) => new Option(entry.name, entry.id))];
  if (canMoveCharts) {
    const folderIds = new Set(charts.map((chart) => chart.folderId ?? ""));
    if (folderIds.size === 1) {
      move.replaceChildren(...folderOptions);
      move.value = [...folderIds][0];
    } else {
      const mixed = new Option("Mixed folders…", "__mixed__");
      mixed.disabled = true;
      move.replaceChildren(mixed, ...folderOptions);
      move.value = "__mixed__";
    }
  } else {
    move.replaceChildren(...folderOptions);
    move.value = "";
  }

  // Up and down move within a single item's own list: folders among folders, charts among the charts beside them.
  const siblings = singleFolder
    ? workspace.folders
    : singleChart
      ? workspace.charts.filter((item) => (item.folderId ?? "") === (singleChart.folderId ?? ""))
      : [];
  const index = siblings.indexOf(singleFolder ?? singleChart);
  elements["manage-up"].disabled = index <= 0;
  elements["manage-down"].disabled = index < 0 || index === siblings.length - 1;
  elements["manage-path"].textContent = selectionSummary(folders, charts);
}

function row(kind, id, depth) {
  const element = document.createElement("div");
  element.className = `manage-row ${kind}-row`;
  element.dataset[kind] = id;
  element.style.setProperty("--depth", String(depth));
  element.tabIndex = -1;
  element.setAttribute("role", "treeitem");
  const key = keyOf(kind, id);
  const isSelected = selected.has(key);
  element.classList.toggle("is-selected", isSelected);
  element.setAttribute("aria-selected", String(isSelected));
  // Selecting only restyles the rows, so the row stays in place for a double-click.
  element.addEventListener("click", (event) => {
    if (renaming) return;
    if (event.target.closest(".manage-twisty, .manage-check")) return;
    if (event.shiftKey) {
      const anchor = anchorKey && visibleRows().some((item) => item.key === anchorKey) ? anchorKey : (focusKey ?? key);
      anchorKey = anchor;
      selectRange(anchor, key);
      focusKey = key;
    } else if (event.ctrlKey || event.metaKey) {
      toggleKey(key);
      anchorKey = key;
      focusKey = key;
    } else {
      setSingleSelection(kind, id);
    }
    syncSelectionDom();
    renderToolbar();
    element.focus();
  });
  element.addEventListener("dblclick", (event) => {
    if (event.target.closest(".manage-twisty, .manage-check")) return;
    setSingleSelection(kind, id);
    renaming = { kind, id };
    renderManageCharts();
  });
  return element;
}

function nameField(kind, id, value, rename) {
  if (renaming?.kind !== kind || renaming.id !== id) return Object.assign(document.createElement("span"), { className: "manage-name", textContent: value });
  const input = Object.assign(document.createElement("input"), { className: "manage-rename-input", value, maxLength: 80 });
  input.setAttribute("aria-label", kind === "folder" ? "Folder name" : "Chart name");
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    renaming = null;
    if (save) rename(input.value);
    changed();
  };
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") finish(true);
    if (event.key === "Escape") {
      event.preventDefault();
      finish(false);
    }
  });
  input.addEventListener("blur", () => finish(true));
  return input;
}

function folderRow(folder, count) {
  const element = row("folder", folder.id, 0);
  const open = !closedFolders.has(folder.id);
  element.setAttribute("aria-expanded", String(open));
  const twisty = Object.assign(document.createElement("button"), { type: "button", className: "manage-twisty", textContent: open ? "▾" : "▸" });
  twisty.setAttribute("aria-label", open ? "Close folder" : "Open folder");
  twisty.addEventListener("click", (event) => {
    event.stopPropagation();
    if (open) closeFolder(folder.id); else closedFolders.delete(folder.id);
    renderManageCharts();
  });
  element.append(twisty, Object.assign(document.createElement("span"), { className: "manage-icon", textContent: open ? "📂" : "📁" }),
    nameField("folder", folder.id, folder.name, (name) => renameFolder(workspace, folder.id, name)),
    Object.assign(document.createElement("span"), { className: "manage-count", textContent: String(count) }));
  element.addEventListener("dragover", (event) => {
    event.preventDefault();
    element.classList.add("drop-target");
  });
  element.addEventListener("dragleave", () => element.classList.remove("drop-target"));
  element.addEventListener("drop", (event) => {
    event.preventDefault();
    closedFolders.delete(folder.id);
    dropChart(event, folder.id);
  });
  return element;
}

function chartRow(chart, depth) {
  const element = row("chart", chart.id, depth);
  const key = keyOf("chart", chart.id);
  const isSelected = selected.has(key);
  element.draggable = renaming?.id !== chart.id;
  element.classList.toggle("is-open", chart.id === workspace.activeChartId);
  element.addEventListener("dragstart", (event) => {
    const draggedIds = selected.has(key)
      ? workspace.charts.filter((item) => selected.has(keyOf("chart", item.id))).map((item) => item.id)
      : [chart.id];
    event.dataTransfer.setData("text/x-chartroom-charts", JSON.stringify(draggedIds));
    event.dataTransfer.setData("text/x-chartroom-chart", chart.id);
    event.dataTransfer.effectAllowed = "move";
  });
  const check = Object.assign(document.createElement("button"), { type: "button", className: "manage-check" });
  syncCheckButton(check, isSelected, chart.name);
  check.addEventListener("click", (event) => {
    event.stopPropagation();
    if (renaming) return;
    toggleKey(key);
    anchorKey = key;
    focusKey = key;
    syncSelectionDom();
    renderToolbar();
    element.focus();
  });
  element.append(Object.assign(document.createElement("span"), { className: "manage-twisty-space" }),
    check,
    Object.assign(document.createElement("span"), { className: "manage-icon", textContent: "🗺" }),
    nameField("chart", chart.id, chart.name, (name) => { chart.name = name.trim().slice(0, 80) || chart.name; }),
    Object.assign(document.createElement("span"), { className: "manage-count", textContent: chart.id === workspace.activeChartId ? "Open" : "" }));
  return element;
}

function dropChart(event, folderId) {
  let ids = [];
  const rawList = event.dataTransfer.getData("text/x-chartroom-charts");
  if (rawList) {
    try {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) ids = parsed.filter((id) => typeof id === "string" && id);
    } catch {}
  }
  if (!ids.length) {
    const singleId = event.dataTransfer.getData("text/x-chartroom-chart");
    if (singleId) ids = [singleId];
  }
  const existing = workspace.charts.filter((chart) => ids.includes(chart.id));
  if (!existing.length) return;
  selected.clear();
  for (const chart of existing) {
    moveChartToFolder(workspace, chart.id, folderId);
    selected.add(keyOf("chart", chart.id));
  }
  anchorKey = keyOf("chart", existing[0].id);
  focusKey = keyOf("chart", existing.at(-1).id);
  changed();
}

function confirmRemoval(folders, charts) {
  if (folders.length === 1 && !charts.length) {
    const count = workspace.charts.filter((chart) => chart.folderId === folders[0].id).length;
    if (!count) return true;
    return window.confirm(`Delete the folder “${folders[0].name}”? Its ${count} chart${count === 1 ? "" : "s"} will be kept, outside any folder.`);
  }
  if (charts.length === 1 && !folders.length) {
    return window.confirm(`Delete “${charts[0].name}” from Chartroom? Export it first if you may need it later.`);
  }
  if (folders.length > 1 && !charts.length) {
    const folderIds = new Set(folders.map((folder) => folder.id));
    const count = workspace.charts.filter((chart) => folderIds.has(chart.folderId)).length;
    const tail = count ? "Their charts will be kept, outside any folder." : "They are empty.";
    return window.confirm(`Delete ${folders.length} folders? ${tail}`);
  }
  if (charts.length > 1 && !folders.length) {
    return window.confirm(`Delete ${charts.length} charts from Chartroom? Export them first if you may need them later.`);
  }
  return window.confirm(`Delete ${charts.length} chart${charts.length === 1 ? "" : "s"} and ${folders.length} folder${folders.length === 1 ? "" : "s"}? Any remaining charts in those folders will be kept, outside any folder.`);
}

function removeSelected() {
  const { folders, charts } = selectedItems();
  if (!folders.length && !charts.length) return;
  if (charts.length > 0 && charts.length >= workspace.charts.length) {
    showToast("Keep at least one chart. Clear its contents instead.", true);
    return;
  }
  if (!confirmRemoval(folders, charts)) return;

  const priorRows = visibleRows();
  const firstIndex = priorRows.findIndex((row) => selected.has(row.key));
  const deletedKeys = new Set(selected);

  for (const folder of folders) deleteFolder(workspace, folder.id);
  const deleteIds = new Set(charts.map((chart) => chart.id));
  const wasActive = deleteIds.has(workspace.activeChartId);
  if (deleteIds.size) workspace.charts = workspace.charts.filter((candidate) => !deleteIds.has(candidate.id));

  // The active chart's history goes with it; another chart opens in its place.
  if (wasActive) {
    workspace.activeChartId = chartGroups(workspace).flatMap((group) => group.charts)[0].id;
    resetHistory();
  }

  let nextKey = null;
  if (firstIndex >= 0) {
    for (let index = firstIndex + 1; index < priorRows.length; index += 1) {
      const candidate = priorRows[index].key;
      if (!deletedKeys.has(candidate) && existsKey(candidate)) {
        nextKey = candidate;
        break;
      }
    }
    if (!nextKey) {
      for (let index = firstIndex - 1; index >= 0; index -= 1) {
        const candidate = priorRows[index].key;
        if (!deletedKeys.has(candidate) && existsKey(candidate)) {
          nextKey = candidate;
          break;
        }
      }
    }
  }
  if (!nextKey && workspace.activeChartId) nextKey = keyOf("chart", workspace.activeChartId);

  selected.clear();
  if (nextKey) selected.add(nextKey);
  anchorKey = nextKey;
  focusKey = nextKey;

  changed({ focusRow: true });
  if (wasActive) fitData();
}
