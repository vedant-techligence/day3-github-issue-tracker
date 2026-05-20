const state = {
  repo: "",
  filter: "",
  issues: [],
  colMap: {},

  pages: { open: 1, closed: 1 },
  hasMore: { open: false, closed: false },
  loading: { open: false, closed: false },
};

const PER_PAGE = 10;

const searchForm = document.getElementById("searchForm");
const repoInput = document.getElementById("repoInput");
const fetchBtn = document.getElementById("fetchBtn");
const errorBox = document.getElementById("errorBox");
const errorText = document.getElementById("errorText");
const repoStrip = document.getElementById("repoStrip");
const filterRow = document.getElementById("filterRow");
const filterInput = document.getElementById("filterInput");
const clearBtn = document.getElementById("clearBtn");
const overlay = document.getElementById("overlay");
const cardTpl = document.getElementById("cardTpl");
const skelTpl = document.getElementById("skelTpl");

const lists = {
  open: document.getElementById("listOpen"),
  review: document.getElementById("listReview"),
  closed: document.getElementById("listClosed"),
};

const counts = {
  open: document.getElementById("cntOpen"),
  review: document.getElementById("cntReview"),
  closed: document.getElementById("cntClosed"),
};

const empties = {
  open: document.getElementById("emptyOpen"),
  review: document.getElementById("emptyReview"),
  closed: document.getElementById("emptyClosed"),
};

const feet = {
  open: document.getElementById("footOpen"),
  review: document.getElementById("footReview"),
  closed: document.getElementById("footClosed"),
};

const loadMoreBtns = {
  open: document.getElementById("loadMoreOpen"),
  closed: document.getElementById("loadMoreClosed"),
};

searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const val = repoInput.value.trim();
  if (!val || !val.includes("github.com")) {
    showErr("Use the format: https://github.com/owner/repo — e.g. https://github.com/facebook/react");
    return;
  }

  const parts = val.split("github.com/")[1].split("/");
  if (parts.length !== 2) {
    showErr("Use the format: https://github.com/owner/repo — e.g. https://github.com/facebook/react");
    return;
  }

  const [owner, repo] = parts;

  state.repo = `${owner}/${repo}`;
  state.issues = [];
  state.colMap = {};
  state.pages = { open: 1, closed: 1 };
  state.hasMore = { open: false, closed: false };
  hideErr();
  showSkeletons();
  setFetchLoading(true);

  try {
    const [repoData, openData, closedData] = await Promise.all([
      ghFetch(`https://api.github.com/repos/${state.repo}`),
      ghFetch(issueUrl("open", 1)),
      ghFetch(issueUrl("closed", 1)),
    ]);

    renderMeta(repoData);
    addIssues(openData, "open");
    addIssues(closedData, "closed");
    filterRow.classList.remove("hidden");
  } catch (err) {
    clearSkeletons();
    showErr(err.message);
  } finally {
    setFetchLoading(false);
  }
});

loadMoreBtns.open.addEventListener("click", () => loadMore("open"));
loadMoreBtns.closed.addEventListener("click", () => loadMore("closed"));

async function loadMore(col) {
  if (state.loading[col]) return;
  state.pages[col]++;
  state.loading[col] = true;
  loadMoreBtns[col].disabled = true;
  loadMoreBtns[col].textContent = "Loading…";

  try {
    const data = await ghFetch(issueUrl(col, state.pages[col]));
    addIssues(data, col);
  } catch (err) {
    showErr(err.message);
    state.pages[col]--;
  } finally {
    state.loading[col] = false;
  }
}

filterInput.addEventListener("input", () => {
  state.filter = filterInput.value.trim().toLowerCase();
  clearBtn.classList.toggle("hidden", !state.filter);
  renderBoard();
});

clearBtn.addEventListener("click", () => {
  filterInput.value = "";
  state.filter = "";
  clearBtn.classList.add("hidden");
  renderBoard();
});

document.getElementById("errorClose").addEventListener("click", hideErr);
document.getElementById("panelClose").addEventListener("click", closePanel);
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closePanel();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePanel();
});

Object.values(lists).forEach((list) => {
  // Click → open detail panel
  list.addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (!card || card.classList.contains("skel")) return;
    const issue = state.issues.find((i) => i.id === Number(card.dataset.id));
    if (issue) openPanel(issue);
  });

  list.addEventListener("dragstart", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    window._dragId = Number(card.dataset.id);
    card.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
  });

  list.addEventListener("dragend", (e) => {
    const card = e.target.closest(".card");
    if (card) card.classList.remove("dragging");
  });

  list.addEventListener("dragover", (e) => {
    e.preventDefault();
    list.classList.add("over");
  });

  list.addEventListener("dragleave", () => list.classList.remove("over"));
});

function handleDrop(e) {
  e.preventDefault();
  const zone = e.currentTarget;
  zone.classList.remove("over");
  const id = window._dragId;
  if (!id || !zone.dataset.dropzone) return;
  state.colMap[id] = zone.dataset.dropzone;
  window._dragId = null;
  renderBoard();
}
window.handleDrop = handleDrop;

function issueUrl(col, page) {
  const apiState = col === "review" ? "open" : col;
  return `https://api.github.com/repos/${state.repo}/issues?state=${apiState}&per_page=${PER_PAGE}&page=${page}`;
}

async function ghFetch(url) {
  const res = await fetch(url, {
    headers: { Accept: "application/vnd.github+json" },
  });
  
  if (res.status === 404)
    throw new Error("Repository not found. Check the owner/repo spelling.");
  if (res.status === 403)
    throw new Error("GitHub rate limit reached. Wait a minute and try again.");
  if (!res.ok) throw new Error(`GitHub returned an error (${res.status}).`);
  return res.json();
}

function addIssues(data, defaultCol) {
  clearSkeletons();

  const issues = data.filter((i) => !i.pull_request);
  issues.forEach((i) => {
    if (!state.colMap[i.id]) state.colMap[i.id] = defaultCol;
  });
  state.issues.push(...issues);

  if (defaultCol !== "review") {
    state.hasMore[defaultCol] = data.length === PER_PAGE;
  }

  renderBoard();
  updateLoadMore();
}

function renderBoard() {
  const q = state.filter;
  const buckets = { open: [], review: [], closed: [] };

  state.issues.forEach((issue) => {
    if (q) {
      const inTitle = issue.title.toLowerCase().includes(q);
      const inLabels = issue.labels.some((l) =>
        l.name.toLowerCase().includes(q),
      );
      const inAssignee = issue.assignees.some((a) =>
        a.login.toLowerCase().includes(q),
      );
      if (!inTitle && !inLabels && !inAssignee) return;
    }
    const col = state.colMap[issue.id] || "open";
    buckets[col].push(issue);
  });

  ["open", "review", "closed"].forEach((col) => {
    lists[col].querySelectorAll(".card:not(.skel)").forEach((c) => c.remove());

    counts[col].textContent = buckets[col].length;
    empties[col].classList.toggle("hidden", buckets[col].length > 0);

    buckets[col].forEach((issue) => {
      lists[col].appendChild(buildCard(issue, col));
    });
  });
}

function buildCard(issue, col) {
  const node = cardTpl.content.cloneNode(true);
  const card = node.querySelector(".card");
  card.dataset.id = issue.id;
  card.dataset.col = col;

  card.querySelector(".c-num").textContent = `#${issue.number}`;
  card.querySelector(".c-title").textContent = issue.title;

  const labelsEl = card.querySelector(".c-labels");
  issue.labels.slice(0, 3).forEach((label) => {
    const pill = document.createElement("span");
    pill.className = "label-pill";
    pill.textContent = label.name;
    const hex = `#${label.color}`;
    pill.style.cssText = `color:${hex};border-color:${hex}66;background:${hex}18`;
    labelsEl.appendChild(pill);
  });

  const assignee = issue.assignees[0];
  card.querySelector(".c-assignee").textContent = assignee
    ? `@${assignee.login}`
    : "";
  card.querySelector(".c-comments").textContent =
    issue.comments > 0 ? `💬 ${issue.comments}` : "";

  return card;
}

function renderMeta(repo) {
  document.getElementById("repoAvatar").src = repo.owner.avatar_url;
  document.getElementById("repoAvatar").alt = repo.owner.login;
  document.getElementById("repoName").textContent = repo.full_name;
  document.getElementById("repoDesc").textContent = repo.description || "";
  document.getElementById("numStars").textContent = fmt(repo.stargazers_count);
  document.getElementById("numForks").textContent = fmt(repo.forks_count);
  document.getElementById("numOpen").textContent = fmt(repo.open_issues_count);
  repoStrip.classList.remove("hidden");
}

function updateLoadMore() {
  ["open", "closed"].forEach((col) => {
    const btn = loadMoreBtns[col];
    const foot = feet[col];

    if (state.hasMore[col]) {
      foot.classList.remove("hidden");
      btn.disabled = false;
      btn.textContent = "Load more";
    } else {
      foot.classList.add("hidden");
    }
  });
}

function showSkeletons() {
  clearSkeletons();
  for (let i = 0; i < 4; i++) {
    lists.open.appendChild(skelTpl.content.cloneNode(true));
  }
  empties.open.classList.add("hidden");
}

function clearSkeletons() {
  document.querySelectorAll(".card.skel").forEach((s) => s.remove());
}

function openPanel(issue) {
  document.getElementById("pNumber").textContent = `#${issue.number}`;

  const stEl = document.getElementById("pState");
  stEl.textContent = issue.state;
  stEl.className = issue.state === "closed" ? "p-state closed" : "p-state";

  document.getElementById("pTitle").textContent = issue.title;
  document.getElementById("pAuthor").textContent = `by @${issue.user.login}`;

  const labelsEl = document.getElementById("pLabels");
  labelsEl.innerHTML = "";
  issue.labels.forEach((label) => {
    const pill = document.createElement("span");
    pill.className = "label-pill";
    pill.textContent = label.name;
    const hex = `#${label.color}`;
    pill.style.cssText = `color:${hex};border-color:${hex}66;background:${hex}18`;
    labelsEl.appendChild(pill);
  });

  const assigneeEl = document.getElementById("pAssignees");
  assigneeEl.textContent = issue.assignees.length
    ? "Assigned to: " + issue.assignees.map((a) => `@${a.login}`).join(", ")
    : "";

  let body = issue.body || "(no description)";
  if (body.length > 800) body = body.slice(0, 800) + "…";
  document.getElementById("pBody").textContent = body;

  const word = issue.comments === 1 ? "comment" : "comments";
  document.getElementById("pComments").textContent =
    `${issue.comments} ${word}`;
  document.getElementById("pLink").href = issue.html_url;

  overlay.classList.remove("hidden");
}

function closePanel() {
  overlay.classList.add("hidden");
}

function setFetchLoading(on) {
  fetchBtn.disabled = on;
  fetchBtn.textContent = on ? "…" : "Go";
}

function showErr(msg) {
  errorText.textContent = msg;
  errorBox.classList.remove("hidden");
}

function hideErr() {
  errorBox.classList.add("hidden");
}

function fmt(n) {
  return n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n);
}
