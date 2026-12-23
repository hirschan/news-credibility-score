const reportingTones = {
  1: "low",
  2: "poor",
  3: "mixed",
  4: "good",
  5: "high",
  6: "very-high",
};

const accuracyTones = {
  1: "low",
  2: "mixed",
  3: "very-high",
};

const angleTones = {
  "Least Biased": "green",
  "Pro-Science": "green",
  "Left-Center": "blue",
  "Left": "blue",
  "Right-Center": "amber",
  "Right": "red",
  "Questionable": "amber",
  "Conspiracy-Pseudoscience": "red",
  "Satire": "purple",
};

function createElement(tag, className = "", text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function createScore(label, value, max, tones) {
  const score = createElement("div", "score");
  const rating = Number(value);
  const hasRating = Number.isInteger(rating) && rating >= 1 && rating <= max;
  const details = createElement("dd");
  const display = createElement("span", "score-value", hasRating ? String(rating) : "N/A");
  const track = createElement("span", "score-track");

  if (hasRating) {
    details.dataset.tone = tones[rating];
    display.append(createElement("span", "score-max", ` / ${max}`));
  }

  track.setAttribute("aria-hidden", "true");
  for (let index = 1; index <= max; index += 1) {
    track.append(createElement("span", hasRating && index <= rating
      ? "score-segment filled"
      : "score-segment"));
  }

  details.append(display, track);
  score.append(createElement("dt", "", label), details);
  return score;
}

function createBiasRow(source, angle) {
  const row = createElement("div", "bias-row");
  const value = createElement("dd", "bias-value", angle || "N/A");
  value.dataset.tone = angleTones[angle] || "neutral";
  row.append(createElement("dt", "", source), value);
  return row;
}

function createLink(label, url, accessibleLabel = label) {
  const link = createElement("a", "", label);
  const arrow = createElement("span", "", "\u2197");
  arrow.setAttribute("aria-hidden", "true");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("aria-label", accessibleLabel);
  link.append(arrow);
  return link;
}

function createMark() {
  const mark = createElement("span", "mark");
  mark.setAttribute("aria-hidden", "true");
  mark.append(createElement("span", "mark-paper"));
  return mark;
}

function createBadgeButton(className, label) {
  const button = createElement("button", className);
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  return button;
}

function enableDragging(host, masthead, signal) {
  let drag;

  function moveTo(left, top) {
    const { width, height } = host.getBoundingClientRect();
    const viewport = document.documentElement;
    host.style.setProperty("--badge-left", `${Math.max(0, Math.min(left, viewport.clientWidth - width))}px`);
    host.style.setProperty("--badge-top", `${Math.max(0, Math.min(top, viewport.clientHeight - height))}px`);
    host.setAttribute("data-dragged", "");
  }

  masthead.addEventListener("pointerdown", event => {
    if (drag || event.button !== 0 || event.target.closest("button")) return;

    const { left, top } = host.getBoundingClientRect();
    drag = {
      id: event.pointerId,
      offsetX: event.clientX - left,
      offsetY: event.clientY - top,
    };
    masthead.setPointerCapture(event.pointerId);
  });

  masthead.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId || host.hasAttribute("data-minimized")) return;
    moveTo(event.clientX - drag.offsetX, event.clientY - drag.offsetY);
  });

  masthead.addEventListener("lostpointercapture", event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });

  function keepInViewport() {
    if (!host.hasAttribute("data-dragged") || host.hasAttribute("data-minimized")) return;
    const { left, top } = host.getBoundingClientRect();
    moveTo(left, top);
  }

  window.addEventListener("resize", keepInViewport, { signal });
  return keepInViewport;
}

async function renderBadge(hostname, mbfc, allsides) {
  const css = await chrome.runtime.sendMessage({ type: "GET_BADGE_STYLES" });
  if (!css) throw new Error("Badge stylesheet unavailable");

  const badgeStyles = new CSSStyleSheet();
  badgeStyles.replaceSync(css);

  const host = createElement("div");
  const shadow = host.attachShadow({ mode: "open" });
  shadow.adoptedStyleSheets = [badgeStyles];

  const badge = createElement("article", "badge");
  badge.setAttribute("aria-label", "News Source Analysis");

  const masthead = createElement("header", "masthead");
  const minimize = createBadgeButton("window-control minimize", "Minimize news source analysis");
  const dismiss = createBadgeButton("window-control dismiss", "Dismiss news source analysis");
  const controls = createElement("div", "window-controls");
  controls.append(minimize, dismiss);
  masthead.append(createMark(), createElement("span", "brand", "News Source Analysis"), controls);

  const content = createElement("div", "content");
  const source = createElement("div", "source");
  source.append(createElement("h2", "domain", hostname));
  if (mbfc.Country && mbfc.Country !== "N/A") {
    source.append(createElement("p", "country", mbfc.Country));
  }

  const scores = createElement("section", "scores");
  const scoreGrid = createElement("dl", "score-grid");
  scoreGrid.append(
    createScore("Factual reporting", mbfc["Objective Reporting"], 6, reportingTones),
    createScore("Credibility", mbfc.Accuracy, 3, accuracyTones),
  );
  scores.append(createElement("h3", "section-title", "MBFC ratings"), scoreGrid);

  const bias = createElement("section", "bias");
  const biasRows = createElement("dl");
  biasRows.append(createBiasRow("MBFC", mbfc.Angle));
  if (allsides?.Angle) {
    biasRows.append(createBiasRow("AllSides", allsides.Angle));
  }
  bias.append(createElement("h3", "section-title", "Media bias"), biasRows);
  content.append(source, scores, bias);

  const footer = createElement("footer", "footer");
  const ratingLinks = createElement("div", "rating-links");
  ratingLinks.append(createLink("MBFC", mbfc["Rating URL"], "Read the MBFC rating"));
  if (allsides?.["Rating URL"]) {
    ratingLinks.append(createLink("AllSides", allsides["Rating URL"], "Read the AllSides rating"));
  }
  const donate = createLink("Buy me a coffee", "https://www.buymeacoffee.com/hirschan");
  donate.className = "donate";
  footer.append(ratingLinks, donate);

  const restore = createBadgeButton("restore", "Reopen news source analysis");
  restore.append(createMark());
  restore.hidden = true;

  badge.append(masthead, content, footer);
  shadow.append(badge, restore);

  const events = new AbortController();
  const keepInViewport = enableDragging(host, masthead, events.signal);

  function showMinimized(minimized) {
    if (badge.hidden === minimized) return;

    const activeElement = shadow.activeElement;
    host.toggleAttribute("data-minimized", minimized);
    badge.hidden = minimized;
    restore.hidden = !minimized;

    if (!minimized) keepInViewport();
    if (minimized && badge.contains(activeElement)) restore.focus({ preventScroll: true });
    if (!minimized && activeElement === restore) minimize.focus({ preventScroll: true });
  }

  function saveMinimized(minimized) {
    showMinimized(minimized);
    chrome.storage.local.set({ badgeMinimized: minimized }).catch(error => {
      console.warn("Failed to save the badge preference:", error);
    });
  }

  minimize.addEventListener("click", () => saveMinimized(true));
  restore.addEventListener("click", () => saveMinimized(false));

  let preferenceChanged = false;
  function onPreferenceChanged(changes, area) {
    if (area !== "local" || !changes.badgeMinimized) return;
    preferenceChanged = true;
    showMinimized(changes.badgeMinimized.newValue === true);
  }

  chrome.storage.onChanged.addListener(onPreferenceChanged);
  dismiss.addEventListener("click", () => {
    chrome.storage.onChanged.removeListener(onPreferenceChanged);
    events.abort();
    host.remove();
  });

  // A change from another tab can arrive while the initial value is being read.
  try {
    const { badgeMinimized } = await chrome.storage.local.get("badgeMinimized");
    if (!preferenceChanged) showMinimized(badgeMinimized === true);
  } catch (error) {
    console.warn("Failed to load the badge preference:", error);
  }

  document.body.append(host);
}

const hostname = window.location.hostname.replace(/^www\./, "").toLowerCase();

function findSource(data) {
  return data.find(item => {
    const domain = item.URL.replace(/^www\./, "").toLowerCase();
    return hostname === domain || hostname.endsWith("." + domain);
  });
}

Promise.all([
  chrome.runtime.sendMessage({ type: "GET_MBFC_DATA" }),
  chrome.runtime.sendMessage({ type: "GET_ALLSIDES_DATA" }),
])
  .then(([mbfcData, allsidesData]) => {
    if (!Array.isArray(mbfcData) || !Array.isArray(allsidesData)) return;

    const mbfc = findSource(mbfcData);
    if (mbfc) return renderBadge(hostname, mbfc, findSource(allsidesData));
  })
  .catch(error => console.error("Failed to display news source analysis:", error));
