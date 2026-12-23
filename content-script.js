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

function enableDragging(host, masthead, dismiss) {
  const events = new AbortController();
  let drag;

  function moveTo(left, top) {
    const { width, height } = host.getBoundingClientRect();
    const viewport = document.documentElement;
    host.style.left = `${Math.max(0, Math.min(left, viewport.clientWidth - width))}px`;
    host.style.top = `${Math.max(0, Math.min(top, viewport.clientHeight - height))}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
  }

  masthead.addEventListener("pointerdown", event => {
    if (drag || event.button !== 0 || dismiss.contains(event.target)) return;

    const { left, top } = host.getBoundingClientRect();
    drag = {
      id: event.pointerId,
      offsetX: event.clientX - left,
      offsetY: event.clientY - top,
    };
    masthead.setPointerCapture(event.pointerId);
  });

  masthead.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    moveTo(event.clientX - drag.offsetX, event.clientY - drag.offsetY);
  });

  masthead.addEventListener("lostpointercapture", event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });

  window.addEventListener("resize", () => {
    if (!host.style.left) return;
    const { left, top } = host.getBoundingClientRect();
    moveTo(left, top);
  }, { signal: events.signal });

  dismiss.addEventListener("click", () => {
    events.abort();
    host.remove();
  });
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
  const mark = createElement("span", "mark");
  mark.setAttribute("aria-hidden", "true");
  mark.append(createElement("span"), createElement("span"), createElement("span"));

  const dismiss = createElement("button", "dismiss");
  dismiss.type = "button";
  dismiss.setAttribute("aria-label", "Dismiss news source analysis");
  masthead.append(mark, createElement("span", "brand", "News Source Analysis"), dismiss);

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

  badge.append(masthead, content, footer);
  shadow.append(badge);
  enableDragging(host, masthead, dismiss);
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
