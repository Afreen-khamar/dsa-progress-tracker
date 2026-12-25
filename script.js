/* DSA Progress Tracker
   ------------------
   1. Constants and state
   2. Storage
   3. Helpers
   4. Drawing the page
   5. Add, edit, delete, import, export
   6. Events and startup

   Problems are kept in localStorage under STORAGE_KEY.
   Opening the page only reads that data. It does not write,
   so a refresh cannot wipe a saved list.
*/

const STORAGE_KEY = "dsaProgressTracker.problems";
const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const PATTERNS = [
  "Arrays",
  "Hashing",
  "Two Pointers",
  "Sliding Window",
  "Binary Search",
  "Stack",
  "Queue",
  "Linked List",
  "Trees",
  "Graphs",
  "Dynamic Programming",
  "Greedy",
  "Backtracking",
  "Other"
];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STAR_SVG = '<svg viewBox="0 0 24 24" class="icon-star" aria-hidden="true"><path d="m12 3.4 2.5 5.1 5.6.8-4 3.9.9 5.6L12 16.2 6.9 18.8l1-5.6-4.1-3.9 5.6-.8Z"></path></svg>';

let problems = [];
let writeBlocked = false;
let editingId = null;
let openDetailId = null;
let pendingDeleteId = null;
let pendingImport = null;
let selectedDate = "";
let collapsedDays = new Set();
let calendarYear = new Date().getFullYear();
let calendarMonthIndex = new Date().getMonth();
let focusStack = [];
let filters = { query: "", difficulty: "all", pattern: "all", favoritesOnly: false };
let favoriteFilters = { difficulty: "all", pattern: "all" };

function loadProblems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null || raw.trim() === "") {
      writeBlocked = false;
      return { problems: [], warning: "" };
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      writeBlocked = true;
      return {
        problems: [],
        warning: "Saved data was not a list, so it was left untouched."
      };
    }
    writeBlocked = false;
    const clean = [];
    let skipped = 0;
    parsed.forEach(function (item) {
      const problem = normalizeProblem(item);
      if (problem) clean.push(problem);
      else skipped += 1;
    });
    const warning = skipped
      ? "Skipped " + plural(skipped, "saved record") + " with no problem name. Storage was not rewritten."
      : "";
    return { problems: dedupeById(clean), warning: warning };
  } catch (error) {
    writeBlocked = true;
    console.warn("Could not read saved problems.", error);
    return {
      problems: [],
      warning: "Saved data could not be read, so nothing was overwritten."
    };
  }
}

function persist() {
  if (writeBlocked) {
    toast("Existing saved data could not be read, so nothing was overwritten.", "error");
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(problems));
    return true;
  } catch (error) {
    console.warn("Could not save problems.", error);
    toast("Could not save. Browser storage may be full or blocked.", "error");
    return false;
  }
}

function saveProblems(next) {
  const previous = problems;
  problems = next;
  if (!persist()) {
    problems = previous;
    return false;
  }
  renderAll();
  return true;
}

function normalizeProblem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name == null ? "" : raw.name).trim();
  if (!name) return null;
  const difficulty = DIFFICULTIES.indexOf(raw.difficulty) !== -1 ? raw.difficulty : "Easy";
  const pattern = PATTERNS.indexOf(raw.pattern) !== -1 ? raw.pattern : "Other";
  const dateSolved = isValidISODate(raw.dateSolved) ? raw.dateSolved : todayISO();
  let id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id || id.length > 100) {
    id = stableId([name, dateSolved, difficulty, pattern, String(raw.solution || "")].join("|"));
  }
  return {
    id: id,
    name: name.slice(0, 140),
    url: typeof raw.url === "string" ? raw.url.trim().slice(0, 500) : "",
    difficulty: difficulty,
    pattern: pattern,
    dateSolved: dateSolved,
    solution: typeof raw.solution === "string" ? raw.solution.slice(0, 100000) : "",
    favorite: raw.favorite === true || raw.favorite === "true" || raw.favorite === 1,
    note: typeof raw.note === "string" ? raw.note.trim().slice(0, 4000) : "",
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt)
  };
}

function timestamp(value) {
  const number = Number(value);
  if (!isFinite(number) || number <= 0) return 0;
  return number;
}

function stableId(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return "p_" + (hash >>> 0).toString(16);
}

function createId() {
  return "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

function dedupeById(list) {
  const map = new Map();
  list.forEach(function (item) { map.set(item.id, item); });
  return Array.from(map.values());
}

function todayISO() {
  return toISO(new Date());
}

function toISO(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

function isValidISODate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split("-").map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.getFullYear() === parts[0] && date.getMonth() === parts[1] - 1 && date.getDate() === parts[2];
}

function formatLongDate(iso) {
  const parts = iso.split("-").map(Number);
  return MONTHS[parts[1] - 1] + " " + parts[2] + ", " + parts[0];
}

function formatWeekday(iso) {
  const parts = iso.split("-").map(Number);
  return WEEKDAYS[new Date(parts[0], parts[1] - 1, parts[2]).getDay()];
}

function formatShortDate(iso) {
  const parts = iso.split("-");
  return Number(parts[1]) + "/" + Number(parts[2]);
}

function formatMonth(year, monthIndex) {
  return MONTHS[monthIndex] + " " + year;
}

function plural(count, word) {
  return count + " " + word + (count === 1 ? "" : "s");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch (error) {
    return false;
  }
}

function isTypingTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function isMobileNav() {
  return window.matchMedia("(max-width: 860px)").matches;
}

function compareRecent(a, b) {
  if (a.dateSolved !== b.dateSolved) return a.dateSolved < b.dateSolved ? 1 : -1;
  return (b.createdAt || 0) - (a.createdAt || 0);
}

function compareAdded(a, b) {
  return (a.createdAt || 0) - (b.createdAt || 0);
}

function lastNDays(count) {
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    days.push(toISO(date));
  }
  return days;
}

function difficultyClass(difficulty) {
  const name = String(difficulty || "").toLowerCase();
  if (name === "easy" || name === "medium" || name === "hard") return name;
  return "medium";
}

function matchesFilters(problem, source) {
  const query = source.query.trim().toLowerCase();
  if (query && problem.name.toLowerCase().indexOf(query) === -1) return false;
  if (source.difficulty !== "all" && problem.difficulty !== source.difficulty) return false;
  if (source.pattern !== "all" && problem.pattern !== source.pattern) return false;
  if (source.favoritesOnly && !problem.favorite) return false;
  return true;
}

function getFilteredProblems() {
  return problems.filter(function (problem) { return matchesFilters(problem, filters); });
}

function buildDayNumbers() {
  const dates = Array.from(new Set(problems.map(function (problem) { return problem.dateSolved; }))).sort();
  const map = new Map();
  dates.forEach(function (date, index) { map.set(date, index + 1); });
  return map;
}

function findProblem(id) {
  for (let index = 0; index < problems.length; index += 1) {
    if (problems[index].id === id) return problems[index];
  }
  return null;
}

function toast(message, type) {
  const region = document.getElementById("toasts");
  if (!region) return;
  const node = document.createElement("div");
  node.className = "toast toast-" + (type || "success");
  node.textContent = message;
  region.appendChild(node);
  while (region.children.length > 4) region.removeChild(region.firstElementChild);
  setTimeout(function () {
    node.classList.add("is-leaving");
    setTimeout(function () { node.remove(); }, 180);
  }, 3200);
}

function emptyJourneyHtml() {
  return ''
    + '<div class="empty-card">'
    + '<div class="empty-mark" aria-hidden="true">★</div>'
    + '<h2>Your DSA journey starts here.</h2>'
    + '<p>Add the first problem you solve and it will stay in this browser.</p>'
    + '<button type="button" class="btn btn-primary js-add">Add Your First Problem</button>'
    + '</div>';
}

function emptyFilterHtml(action) {
  return ''
    + '<div class="empty-card">'
    + '<h2>No problems match your filters.</h2>'
    + '<p>Try a different name, difficulty, or pattern.</p>'
    + '<button type="button" class="btn btn-ghost" data-action="' + action + '">Clear filters</button>'
    + '</div>';
}

function tagsHtml(problem) {
  return ''
    + '<span class="badge badge-' + difficultyClass(problem.difficulty) + '">' + escapeHtml(problem.difficulty) + '</span>'
    + '<span class="badge badge-pattern">' + escapeHtml(problem.pattern) + '</span>';
}

function starButton(problem) {
  const id = escapeHtml(problem.id);
  const favorite = problem.favorite;
  const label = (favorite ? "Remove from favorites" : "Add to favorites") + ": " + escapeHtml(problem.name);
  return '<button type="button" class="star-btn' + (favorite ? " is-favorite" : "") + '" data-action="favorite" data-id="' + id + '" aria-pressed="' + (favorite ? "true" : "false") + '" aria-label="' + label + '">' + STAR_SVG + '</button>';
}

function actionButtons(id) {
  return ''
    + '<div class="row-actions">'
    + '<button type="button" class="btn btn-small" data-action="edit" data-id="' + id + '">Edit</button>'
    + '<button type="button" class="btn btn-small btn-danger" data-action="delete" data-id="' + id + '">Delete</button>'
    + '</div>';
}

function problemCardHtml(problem) {
  const id = escapeHtml(problem.id);
  const solutionMark = problem.solution.trim() ? '<span class="meta-code">Solution saved</span>' : '';
  return ''
    + '<article class="problem-card">'
    + starButton(problem)
    + '<button type="button" class="problem-open" data-action="view" data-id="' + id + '">'
    + '<span class="problem-name">' + escapeHtml(problem.name) + '</span>'
    + '<span class="tag-row">' + tagsHtml(problem) + '<span class="meta-date">' + escapeHtml(formatLongDate(problem.dateSolved)) + '</span>' + solutionMark + '</span>'
    + '</button>'
    + '<div class="card-actions">' + actionButtons(id) + '</div>'
    + '</article>';
}

function historyRowHtml(problem) {
  const id = escapeHtml(problem.id);
  return ''
    + '<div class="history-row">'
    + starButton(problem)
    + '<button type="button" class="history-open" data-action="view" data-id="' + id + '">'
    + '<span class="problem-name">' + escapeHtml(problem.name) + '</span>'
    + '<span class="tag-row">' + tagsHtml(problem) + '</span>'
    + '</button>'
    + actionButtons(id)
    + '</div>';
}

function renderAll() {
  renderStats();
  renderRecent();
  renderDistribution();
  renderActivity();
  renderCalendar();
  renderHistory();
  renderProblems();
  renderFavorites();
  renderNavCounts();
  if (openDetailId) {
    const stillThere = findProblem(openDetailId);
    if (stillThere) fillDetail(stillThere);
    else closeModal("detail");
  }
}

function renderNavCounts() {
  const favoriteCount = problems.filter(function (problem) { return problem.favorite; }).length;
  document.getElementById("nav-count-problems").textContent = String(problems.length);
  document.getElementById("nav-count-favorites").textContent = String(favoriteCount);
}

function renderStats() {
  const counts = { Easy: 0, Medium: 0, Hard: 0, favorites: 0 };
  const days = new Set();
  problems.forEach(function (problem) {
    counts[problem.difficulty] += 1;
    if (problem.favorite) counts.favorites += 1;
    days.add(problem.dateSolved);
  });
  document.getElementById("stat-total").textContent = String(problems.length);
  document.getElementById("stat-easy").textContent = String(counts.Easy);
  document.getElementById("stat-medium").textContent = String(counts.Medium);
  document.getElementById("stat-hard").textContent = String(counts.Hard);
  document.getElementById("stat-favorites").textContent = String(counts.favorites);
  document.getElementById("stat-days").textContent = String(days.size);
  document.getElementById("empty-hero").hidden = problems.length !== 0;
}

function renderRecent() {
  const container = document.getElementById("recent-list");
  if (problems.length === 0) {
    container.innerHTML = '<p class="muted">Problems you save will show up here.</p>';
    return;
  }
  const recent = problems.slice().sort(compareRecent).slice(0, 5);
  container.innerHTML = recent.map(function (problem) {
    return ''
      + '<button type="button" class="recent-row" data-action="view" data-id="' + escapeHtml(problem.id) + '">'
      + '<span class="problem-name">' + escapeHtml(problem.name) + '</span>'
      + '<span class="tag-row">' + tagsHtml(problem) + '<span class="meta-date">' + escapeHtml(formatLongDate(problem.dateSolved)) + '</span></span>'
      + '</button>';
  }).join("");
}

function renderDistribution() {
  const counts = { Easy: 0, Medium: 0, Hard: 0 };
  problems.forEach(function (problem) { counts[problem.difficulty] += 1; });
  const total = problems.length;
  document.getElementById("distribution").innerHTML = DIFFICULTIES.map(function (level) {
    const count = counts[level];
    const percent = total === 0 ? 0 : Math.round((count / total) * 100);
    return ''
      + '<div class="dist-row">'
      + '<div class="dist-label"><span>' + level + '</span><span>' + count + ' · ' + percent + '%</span></div>'
      + '<div class="dist-track"><div class="dist-fill dist-' + level.toLowerCase() + '" style="width:' + percent + '%"></div></div>'
      + '</div>';
  }).join("") + (total === 0 ? '<p class="muted" style="margin-top:12px">Add a problem to see the split.</p>' : "");
}

function renderActivity() {
  const days = lastNDays(14);
  const counts = days.map(function (day) {
    return problems.filter(function (problem) { return problem.dateSolved === day; }).length;
  });
  const max = Math.max.apply(null, counts.concat([1]));
  document.getElementById("activity-chart").innerHTML = days.map(function (day, index) {
    const count = counts[index];
    const height = count === 0 ? 0 : Math.max(8, Math.round((count / max) * 100));
    const label = escapeHtml(formatLongDate(day)) + ": " + plural(count, "problem");
    return ''
      + '<button type="button" class="bar-col" data-action="calendar-day" data-date="' + day + '" title="' + label + '">'
      + '<span class="bar-value">' + count + '</span>'
      + '<span class="bar-track"><span class="bar' + (count === 0 ? " is-empty" : "") + '" style="height:' + height + '%"></span></span>'
      + '<span class="bar-label">' + formatShortDate(day) + '</span>'
      + '</button>';
  }).join("");
}

function renderCalendar() {
  document.getElementById("cal-label").textContent = formatMonth(calendarYear, calendarMonthIndex);
  const counts = new Map();
  problems.forEach(function (problem) {
    counts.set(problem.dateSolved, (counts.get(problem.dateSolved) || 0) + 1);
  });
  const firstWeekday = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const mondayOffset = (firstWeekday + 6) % 7;
  const start = new Date(calendarYear, calendarMonthIndex, 1 - mondayOffset);
  const today = todayISO();
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  let html = weekdays.map(function (day) { return '<div class="cal-dow">' + day + '</div>'; }).join("");
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const iso = toISO(date);
    const count = counts.get(iso) || 0;
    const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3;
    const classes = ["cal-day"];
    if (date.getMonth() !== calendarMonthIndex) classes.push("is-outside");
    if (iso === today) classes.push("is-today");
    if (level) classes.push("level-" + level);
    html += ''
      + '<button type="button" class="' + classes.join(" ") + '" data-action="calendar-day" data-date="' + iso + '" aria-label="' + escapeHtml(formatLongDate(iso)) + ": " + plural(count, "problem") + '">'
      + '<span>' + date.getDate() + '</span>'
      + (count ? '<span class="cal-count">' + count + '</span>' : "")
      + '</button>';
  }
  document.getElementById("calendar").innerHTML = '<div class="calendar-grid">' + html + '</div>';
}

function renderHistory() {
  const container = document.getElementById("history-list");
  const summary = document.getElementById("history-summary");
  if (problems.length === 0) {
    summary.textContent = "";
    container.innerHTML = emptyJourneyHtml();
    return;
  }
  const filtered = getFilteredProblems();
  const dayNumbers = buildDayNumbers();
  const groups = new Map();
  filtered.forEach(function (problem) {
    if (!groups.has(problem.dateSolved)) groups.set(problem.dateSolved, []);
    groups.get(problem.dateSolved).push(problem);
  });
  const dates = Array.from(groups.keys()).sort(function (a, b) { return a < b ? 1 : -1; });
  summary.textContent = "Showing " + plural(filtered.length, "problem") + " across " + plural(dates.length, "day") + ".";
  if (dates.length === 0) {
    container.innerHTML = emptyFilterHtml("clear-filters");
    return;
  }
  container.innerHTML = dates.map(function (date) {
    const items = groups.get(date).slice().sort(compareAdded);
    const collapsed = collapsedDays.has(date);
    const selected = selectedDate === date ? " is-selected" : "";
    return ''
      + '<section class="day-group' + (collapsed ? " is-collapsed" : "") + selected + '" id="day-' + date + '">'
      + '<button type="button" class="day-toggle" data-action="toggle-day" data-date="' + date + '" aria-expanded="' + (collapsed ? "false" : "true") + '">'
      + '<span class="day-heading">'
      + '<span class="day-kicker">Day ' + dayNumbers.get(date) + " · " + formatWeekday(date) + '</span>'
      + '<span class="day-date">' + escapeHtml(formatLongDate(date)) + '</span>'
      + '</span>'
      + '<span class="day-count">' + plural(items.length, "problem") + '</span>'
      + '<span class="chevron" aria-hidden="true"></span>'
      + '</button>'
      + '<div class="day-body">' + items.map(historyRowHtml).join("") + '</div>'
      + '</section>';
  }).join("");
}

function renderProblems() {
  const container = document.getElementById("problems-list");
  const summary = document.getElementById("problems-summary");
  if (problems.length === 0) {
    summary.textContent = "";
    container.innerHTML = emptyJourneyHtml();
    return;
  }
  const filtered = getFilteredProblems().sort(compareRecent);
  summary.textContent = "Showing " + filtered.length + " of " + problems.length + " problems.";
  container.innerHTML = filtered.length
    ? filtered.map(problemCardHtml).join("")
    : emptyFilterHtml("clear-filters");
}

function renderFavorites() {
  const container = document.getElementById("favorites-list");
  const summary = document.getElementById("favorites-summary");
  const allFavorites = problems.filter(function (problem) { return problem.favorite; });
  if (allFavorites.length === 0) {
    summary.textContent = "";
    container.innerHTML = ''
      + '<div class="empty-card">'
      + '<div class="empty-mark" aria-hidden="true">★</div>'
      + '<h2>No favorites yet.</h2>'
      + '<p>Star a problem and it will stay in this list after you refresh.</p>'
      + '</div>';
    return;
  }
  const visible = allFavorites.filter(function (problem) {
    if (favoriteFilters.difficulty !== "all" && problem.difficulty !== favoriteFilters.difficulty) return false;
    if (favoriteFilters.pattern !== "all" && problem.pattern !== favoriteFilters.pattern) return false;
    return true;
  }).sort(compareRecent);
  summary.textContent = "Showing " + visible.length + " of " + allFavorites.length + " favorites.";
  container.innerHTML = visible.length
    ? visible.map(problemCardHtml).join("")
    : emptyFilterHtml("clear-fav-filters");
}

function renderFilteredViews() {
  renderHistory();
  renderProblems();
}

function setSidebar(open) {
  document.getElementById("sidebar").classList.toggle("is-open", open);
  document.getElementById("sidebar-backdrop").hidden = !open;
  document.getElementById("menu-btn").setAttribute("aria-expanded", String(open));
}

function setView(view) {
  document.querySelectorAll(".view").forEach(function (section) {
    section.hidden = section.dataset.view !== view;
  });
  document.querySelectorAll(".nav-btn").forEach(function (button) {
    const active = button.dataset.view === view;
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.getElementById("global-filters").hidden = !(view === "history" || view === "problems");
  if (isMobileNav()) setSidebar(false);
}

function anyModalOpen() {
  return ["form-modal", "detail-modal", "delete-modal", "import-modal"].some(function (id) {
    return !document.getElementById(id).hidden;
  });
}

function openModal(name) {
  focusStack.push(document.activeElement);
  const modal = document.getElementById(name + "-modal");
  modal.hidden = false;
  document.body.classList.add("modal-open");
  const focusTarget = modal.querySelector("[data-autofocus]");
  if (focusTarget) focusTarget.focus();
}

function closeModal(name) {
  const modal = document.getElementById(name + "-modal");
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if (name === "form") editingId = null;
  if (name === "delete") pendingDeleteId = null;
  if (name === "import") pendingImport = null;
  if (name === "detail") openDetailId = null;
  if (!anyModalOpen()) document.body.classList.remove("modal-open");
  const previous = focusStack.pop();
  if (previous && typeof previous.focus === "function") previous.focus();
}

function closeTopModal() {
  if (!document.getElementById("delete-modal").hidden) return closeModal("delete");
  if (!document.getElementById("import-modal").hidden) return closeModal("import");
  if (!document.getElementById("form-modal").hidden) return closeModal("form");
  if (!document.getElementById("detail-modal").hidden) return closeModal("detail");
  setSidebar(false);
}

function populateSelect(select, values, allLabel) {
  select.innerHTML = "";
  if (allLabel) {
    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = allLabel;
    select.appendChild(allOption);
  }
  values.forEach(function (value) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
}

function showFormError(message) {
  const node = document.getElementById("form-error");
  node.textContent = message;
  node.hidden = false;
}

function resetForm() {
  document.getElementById("problem-form").reset();
  document.getElementById("form-error").hidden = true;
}

function fillForm(problem) {
  document.getElementById("problem-name").value = problem.name;
  document.getElementById("problem-url").value = problem.url;
  document.getElementById("problem-difficulty").value = problem.difficulty;
  document.getElementById("problem-pattern").value = problem.pattern;
  document.getElementById("problem-date").value = problem.dateSolved;
  document.getElementById("problem-solution").value = problem.solution;
  document.getElementById("problem-favorite").checked = problem.favorite;
  document.getElementById("problem-note").value = problem.note;
}

function openForm(id) {
  resetForm();
  editingId = id || null;
  const title = document.getElementById("form-title");
  const submit = document.getElementById("form-submit");
  if (id) {
    const problem = findProblem(id);
    if (!problem) {
      toast("That problem could not be found.", "error");
      return;
    }
    title.textContent = "Edit Problem";
    submit.textContent = "Save Changes";
    fillForm(problem);
  } else {
    title.textContent = "Add Problem";
    submit.textContent = "Save Problem";
    document.getElementById("problem-date").value = todayISO();
    document.getElementById("problem-difficulty").value = "Easy";
    document.getElementById("problem-pattern").value = "Arrays";
  }
  openModal("form");
  document.getElementById("problem-name").focus();
  if (isMobileNav()) setSidebar(false);
}

function readForm() {
  return {
    name: document.getElementById("problem-name").value.trim(),
    url: document.getElementById("problem-url").value.trim(),
    difficulty: document.getElementById("problem-difficulty").value,
    pattern: document.getElementById("problem-pattern").value,
    dateSolved: document.getElementById("problem-date").value,
    solution: document.getElementById("problem-solution").value,
    favorite: document.getElementById("problem-favorite").checked,
    note: document.getElementById("problem-note").value.trim()
  };
}

function validateForm(data) {
  if (!data.name) return { message: "Problem name is required.", field: "problem-name" };
  if (data.name.length > 140) return { message: "Problem name must be 140 characters or less.", field: "problem-name" };
  if (DIFFICULTIES.indexOf(data.difficulty) === -1) return { message: "Choose a difficulty.", field: "problem-difficulty" };
  if (PATTERNS.indexOf(data.pattern) === -1) return { message: "Choose a DSA pattern.", field: "problem-pattern" };
  if (!isValidISODate(data.dateSolved)) return { message: "Choose a valid date solved.", field: "problem-date" };
  if (data.url && !isHttpUrl(data.url)) return { message: "LeetCode URL must start with http:// or https://.", field: "problem-url" };
  if (data.solution.length > 100000) return { message: "Solution is too long to store in the browser.", field: "problem-solution" };
  if (data.note.length > 4000) return { message: "Notes are limited to 4000 characters.", field: "problem-note" };
  return null;
}

function onSubmit(event) {
  event.preventDefault();
  if (document.getElementById("form-modal").hidden) return;
  const data = readForm();
  const error = validateForm(data);
  if (error) {
    showFormError(error.message);
    document.getElementById(error.field).focus();
    toast(error.message, "error");
    return;
  }
  const now = Date.now();
  if (editingId) {
    const existing = findProblem(editingId);
    if (!existing) {
      toast("That problem no longer exists.", "error");
      closeModal("form");
      return;
    }
    const updated = Object.assign({}, existing, data, { updatedAt: now });
    const next = problems.map(function (problem) {
      return problem.id === editingId ? updated : problem;
    });
    if (saveProblems(next)) {
      closeModal("form");
      toast("Problem updated.");
    }
    return;
  }
  const created = Object.assign({}, data, { id: createId(), createdAt: now, updatedAt: now });
  if (saveProblems(problems.concat(created))) {
    closeModal("form");
    resetForm();
    toast("Problem saved.");
  }
}

function detailHtml(problem) {
  let link = '<p class="muted">No link added.</p>';
  if (problem.url && isHttpUrl(problem.url)) {
    const safeUrl = escapeHtml(problem.url);
    link = '<a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">' + safeUrl + '</a>';
  } else if (problem.url) {
    link = '<p>' + escapeHtml(problem.url) + '</p>';
  }
  const code = problem.solution.trim()
    ? '<pre class="code-block"><code>' + escapeHtml(problem.solution) + '</code></pre>'
    : '<p class="muted">No solution added yet.</p>';
  const note = problem.note.trim()
    ? '<p class="notes">' + escapeHtml(problem.note) + '</p>'
    : '<p class="muted">No notes added.</p>';
  return ''
    + '<dl class="detail-meta">'
    + '<div><dt>Difficulty</dt><dd><span class="badge badge-' + difficultyClass(problem.difficulty) + '">' + escapeHtml(problem.difficulty) + '</span></dd></div>'
    + '<div><dt>DSA pattern</dt><dd><span class="badge badge-pattern">' + escapeHtml(problem.pattern) + '</span></dd></div>'
    + '<div><dt>Date solved</dt><dd>' + escapeHtml(formatWeekday(problem.dateSolved) + ", " + formatLongDate(problem.dateSolved)) + '</dd></div>'
    + '<div><dt>LeetCode</dt><dd>' + link + '</dd></div>'
    + '</dl>'
    + '<div class="section-label"><h3>Solution</h3></div>'
    + code
    + '<div class="section-label"><h3>Personal notes</h3></div>'
    + note;
}

function fillDetail(problem) {
  openDetailId = problem.id;
  document.getElementById("detail-title").textContent = problem.name;
  document.getElementById("detail-body").innerHTML = detailHtml(problem);
  const copyButton = document.getElementById("detail-copy");
  copyButton.disabled = problem.solution.trim().length === 0;
  const favoriteButton = document.getElementById("detail-favorite");
  favoriteButton.textContent = problem.favorite ? "Remove favorite" : "Add favorite";
  favoriteButton.setAttribute("aria-pressed", problem.favorite ? "true" : "false");
}

function openDetail(id) {
  const problem = findProblem(id);
  if (!problem) return;
  fillDetail(problem);
  openModal("detail");
}

function fallbackCopy(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
  area.remove();
  return copied;
}

function copySolution() {
  const problem = findProblem(openDetailId);
  if (!problem || !problem.solution.trim()) {
    toast("No solution added yet.", "info");
    return;
  }
  function reportCopy(copied) {
    toast(copied ? "Solution copied." : "Could not copy the solution.", copied ? "success" : "error");
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(problem.solution).then(function () {
      reportCopy(true);
    }).catch(function () {
      reportCopy(fallbackCopy(problem.solution));
    });
    return;
  }
  reportCopy(fallbackCopy(problem.solution));
}

function toggleFavorite(id) {
  const current = findProblem(id);
  if (!current) return;
  const next = problems.map(function (problem) {
    if (problem.id !== id) return problem;
    return Object.assign({}, problem, { favorite: !problem.favorite, updatedAt: Date.now() });
  });
  const updated = next.filter(function (problem) { return problem.id === id; })[0];
  if (saveProblems(next)) {
    toast(updated.favorite ? "Added to favorites." : "Removed from favorites.");
  }
}

function askDelete(id) {
  const problem = findProblem(id);
  if (!problem) return;
  pendingDeleteId = id;
  document.getElementById("delete-message").textContent = 'Delete "' + problem.name + '"? This removes it from this browser and cannot be undone.';
  openModal("delete");
}

function confirmDelete() {
  const id = pendingDeleteId;
  if (!id) return;
  const problem = findProblem(id);
  const name = problem ? problem.name : "Problem";
  const next = problems.filter(function (item) { return item.id !== id; });
  closeModal("delete");
  if (saveProblems(next)) toast('Deleted "' + name + '".');
}

function syncFilterControls() {
  document.getElementById("search-input").value = filters.query;
  document.getElementById("filter-difficulty").value = filters.difficulty;
  document.getElementById("filter-pattern").value = filters.pattern;
  document.getElementById("filter-favorites").checked = filters.favoritesOnly;
}

function clearFilters() {
  filters = { query: "", difficulty: "all", pattern: "all", favoritesOnly: false };
  syncFilterControls();
  renderFilteredViews();
}

function clearFavoriteFilters() {
  favoriteFilters = { difficulty: "all", pattern: "all" };
  document.getElementById("fav-difficulty").value = "all";
  document.getElementById("fav-pattern").value = "all";
  renderFavorites();
}

function setAllDays(collapsed) {
  collapsedDays = collapsed
    ? new Set(problems.map(function (problem) { return problem.dateSolved; }))
    : new Set();
  renderHistory();
}

function toggleDay(date) {
  if (collapsedDays.has(date)) collapsedDays.delete(date);
  else collapsedDays.add(date);
  const group = document.getElementById("day-" + date);
  if (!group) return;
  const collapsed = collapsedDays.has(date);
  group.classList.toggle("is-collapsed", collapsed);
  const button = group.querySelector(".day-toggle");
  if (button) button.setAttribute("aria-expanded", collapsed ? "false" : "true");
}

function openDay(date) {
  const hasProblems = problems.some(function (problem) { return problem.dateSolved === date; });
  if (!hasProblems) {
    toast("No problems solved on " + formatLongDate(date) + ".", "info");
    return;
  }
  const visible = problems.some(function (problem) {
    return problem.dateSolved === date && matchesFilters(problem, filters);
  });
  if (!visible) clearFilters();
  collapsedDays.delete(date);
  selectedDate = date;
  setView("history");
  renderHistory();
  requestAnimationFrame(function () {
    const node = document.getElementById("day-" + date);
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  });
}

function shiftMonth(delta) {
  const next = new Date(calendarYear, calendarMonthIndex + delta, 1);
  calendarYear = next.getFullYear();
  calendarMonthIndex = next.getMonth();
  renderCalendar();
}

function exportData() {
  const payload = {
    app: "DSA Progress Tracker",
    version: 1,
    exportedAt: new Date().toISOString(),
    problems: problems
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "dsa-progress-tracker-" + todayISO() + ".json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast("Exported " + plural(problems.length, "problem") + ".");
}

function onImportFile(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    toast("That file is larger than 5 MB.", "error");
    return;
  }
  const reader = new FileReader();
  reader.onload = function () {
    try {
      const parsed = JSON.parse(String(reader.result));
      const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.problems) ? parsed.problems : null;
      if (!list) {
        toast("That file is not a DSA Progress Tracker backup.", "error");
        return;
      }
      const normalized = [];
      let skipped = 0;
      list.forEach(function (item) {
        const problem = normalizeProblem(item);
        if (problem) normalized.push(problem);
        else skipped += 1;
      });
      if (normalized.length === 0) {
        toast("No valid problems were found in that file.", "error");
        return;
      }
      pendingImport = { problems: dedupeById(normalized), skipped: skipped };
      const skippedText = skipped ? " " + plural(skipped, "invalid item") + " will be skipped." : "";
      document.getElementById("import-message").textContent = "Found " + plural(normalized.length, "problem") + "." + skippedText + " Merge keeps your current problems and updates matches with the same id. Replace removes everything in this browser and uses the file instead.";
      openModal("import");
    } catch (error) {
      toast("Could not read that JSON file.", "error");
    }
  };
  reader.onerror = function () { toast("Could not read that file.", "error"); };
  reader.readAsText(file);
}

function applyImport(mode) {
  if (!pendingImport) return;
  const incoming = pendingImport.problems.slice();
  const skipped = pendingImport.skipped;
  let next;
  if (mode === "replace") {
    next = incoming;
  } else {
    const map = new Map(problems.map(function (problem) { return [problem.id, problem]; }));
    incoming.forEach(function (item) {
      const existing = map.get(item.id);
      if (existing) item.createdAt = existing.createdAt || item.createdAt;
      map.set(item.id, item);
    });
    next = Array.from(map.values());
  }
  pendingImport = null;
  closeModal("import");
  if (!saveProblems(next)) return;
  const extra = skipped ? " " + plural(skipped, "invalid item") + " skipped." : "";
  toast(mode === "replace"
    ? "Replaced data with " + plural(incoming.length, "problem") + "." + extra
    : "Merged " + plural(incoming.length, "problem") + "." + extra);
}

function handleClick(event) {
  const addButton = event.target.closest(".js-add");
  if (addButton) {
    openForm();
    return;
  }
  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  const id = actionEl.dataset.id;
  if (action === "view") openDetail(id);
  else if (action === "edit") openForm(id);
  else if (action === "delete") askDelete(id);
  else if (action === "favorite") toggleFavorite(id);
  else if (action === "toggle-day") toggleDay(actionEl.dataset.date);
  else if (action === "calendar-day") openDay(actionEl.dataset.date);
  else if (action === "close") closeModal(actionEl.dataset.close);
  else if (action === "clear-filters") clearFilters();
  else if (action === "clear-fav-filters") clearFavoriteFilters();
  else if (action === "show-all") {
    clearFilters();
    setView("problems");
  } else if (action === "filter-difficulty") {
    filters = { query: "", difficulty: actionEl.dataset.difficulty, pattern: "all", favoritesOnly: false };
    syncFilterControls();
    renderFilteredViews();
    setView("problems");
  } else if (action === "go") setView(actionEl.dataset.view);
}

function bindEvents() {
  document.getElementById("menu-btn").addEventListener("click", function () {
    const open = document.getElementById("sidebar").classList.contains("is-open");
    setSidebar(!open);
  });
  document.getElementById("sidebar-backdrop").addEventListener("click", function () { setSidebar(false); });
  document.querySelectorAll(".nav-btn").forEach(function (button) {
    button.addEventListener("click", function () { setView(button.dataset.view); });
  });
  document.getElementById("export-btn").addEventListener("click", exportData);
  document.getElementById("import-btn").addEventListener("click", function () {
    document.getElementById("import-input").click();
  });
  document.getElementById("import-input").addEventListener("change", function (event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file) onImportFile(file);
  });
  document.getElementById("search-input").addEventListener("input", function (event) {
    filters.query = event.target.value;
    renderFilteredViews();
  });
  document.getElementById("filter-difficulty").addEventListener("change", function (event) {
    filters.difficulty = event.target.value;
    renderFilteredViews();
  });
  document.getElementById("filter-pattern").addEventListener("change", function (event) {
    filters.pattern = event.target.value;
    renderFilteredViews();
  });
  document.getElementById("filter-favorites").addEventListener("change", function (event) {
    filters.favoritesOnly = event.target.checked;
    renderFilteredViews();
  });
  document.getElementById("fav-difficulty").addEventListener("change", function (event) {
    favoriteFilters.difficulty = event.target.value;
    renderFavorites();
  });
  document.getElementById("fav-pattern").addEventListener("change", function (event) {
    favoriteFilters.pattern = event.target.value;
    renderFavorites();
  });
  document.getElementById("expand-all").addEventListener("click", function () { setAllDays(false); });
  document.getElementById("collapse-all").addEventListener("click", function () { setAllDays(true); });
  document.getElementById("cal-prev").addEventListener("click", function () { shiftMonth(-1); });
  document.getElementById("cal-next").addEventListener("click", function () { shiftMonth(1); });
  document.getElementById("problem-form").addEventListener("submit", onSubmit);
  document.getElementById("problem-form").addEventListener("input", function () {
    document.getElementById("form-error").hidden = true;
  });
  document.getElementById("detail-copy").addEventListener("click", copySolution);
  document.getElementById("detail-favorite").addEventListener("click", function () {
    if (openDetailId) toggleFavorite(openDetailId);
  });
  document.getElementById("detail-edit").addEventListener("click", function () {
    if (openDetailId) openForm(openDetailId);
  });
  document.getElementById("detail-delete").addEventListener("click", function () {
    if (openDetailId) askDelete(openDetailId);
  });
  document.getElementById("delete-confirm").addEventListener("click", confirmDelete);
  document.getElementById("import-merge").addEventListener("click", function () { applyImport("merge"); });
  document.getElementById("import-replace").addEventListener("click", function () { applyImport("replace"); });
  document.addEventListener("click", handleClick);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeTopModal();
      return;
    }
    const shortcut = event.key === "n" || event.key === "N";
    if (!shortcut || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTypingTarget(event.target) || anyModalOpen()) return;
    event.preventDefault();
    openForm();
  });
  window.addEventListener("resize", function () {
    if (!isMobileNav()) setSidebar(false);
  });
  window.addEventListener("storage", function (event) {
    if (event.key !== STORAGE_KEY) return;
    const loaded = loadProblems();
    problems = loaded.problems;
    renderAll();
    toast("Updated from another tab.", "info");
  });
}

function init() {
  const loaded = loadProblems();
  problems = loaded.problems;
  populateSelect(document.getElementById("problem-difficulty"), DIFFICULTIES, "");
  populateSelect(document.getElementById("problem-pattern"), PATTERNS, "");
  populateSelect(document.getElementById("filter-difficulty"), DIFFICULTIES, "All difficulties");
  populateSelect(document.getElementById("filter-pattern"), PATTERNS, "All patterns");
  populateSelect(document.getElementById("fav-difficulty"), DIFFICULTIES, "All difficulties");
  populateSelect(document.getElementById("fav-pattern"), PATTERNS, "All patterns");
  bindEvents();
  setView("dashboard");
  renderAll();
  if (loaded.warning) toast(loaded.warning, "error");
}

document.addEventListener("DOMContentLoaded", init);
