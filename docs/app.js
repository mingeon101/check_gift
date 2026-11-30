const databaseUrl = "https://coupon-be4b5-default-rtdb.firebaseio.com";
const storageKey = "check-gift-event-1";
const tokenPattern = /^[a-f0-9]{64}$/;

const button = document.querySelector("#check");
const ticket = document.querySelector("#reveal");
const swipeHint = document.querySelector("#swipe-hint");
let drag = null;
const remaining = document.querySelector("#remaining");
const result = document.querySelector("#result");
let countRequest = 0;

async function database(path, options = {}) {
  const { body } = options;
  const url = new URL(path + ".json", databaseUrl);

  const response = await fetch(url, {
    method: body ? "PUT" : "GET",
    headers: body ? { "Content-Type": "application/json", "If-Match": "null_etag" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const error = new Error("Database request failed");
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function readCounts() {
  const [total, storedCount, storedSlots] = await Promise.all([
    database("/number"),
    database("/giftEvent/claimed"),
    database("/giftSlots"),
  ]);
  const legacyCount = storedCount ?? 0;
  const slots = storedSlots ?? {};
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(legacyCount) || legacyCount < 0) {
    throw new Error("Invalid count");
  }
  let claimed = legacyCount;
  while (Object.hasOwn(slots, claimed + 1)) claimed++;
  return { total, claimed, slots };
}

async function refreshCount() {
  const pending = ++countRequest;
  try {
    const { total, claimed } = await readCounts();
    if (pending === countRequest) remaining.textContent = Math.max(0, total - claimed) + "명";
  } catch {
    if (pending === countRequest) remaining.textContent = "확인 불가";
  }
}

function readEntry() {
  try {
    const entry = JSON.parse(localStorage.getItem(storageKey));
    return tokenPattern.test(entry?.key ?? "") ? entry : null;
  } catch {
    return null;
  }
}

function saveEntry(entry) {
  localStorage.setItem(storageKey, JSON.stringify(entry));
}

async function claim(key) {
  const legacyPosition = await database("/giftEvent/winners/" + key);
  if (Number.isSafeInteger(legacyPosition) && legacyPosition > 0) return legacyPosition;

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const entry = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

  for (let attempt = 0; attempt <= 12; attempt++) {
    const { total, claimed, slots } = await readCounts();
    const existing = Object.values(slots).find((slot) => slot?.entry === entry);
    if (existing) return existing.position;
    if (claimed >= total) return null;
    if (attempt === 12) break;

    const position = claimed + 1;
    try {
      // Firebase accepts this write only while the numbered slot is empty.
      await database("/giftSlots/" + position, { body: { position, entry } });
      return position;
    } catch (error) {
      if (error.status !== 412 && error.status !== 401 && error.status !== 403) throw error;
      // Firebase rules can reject an occupied slot before the ETag check.
    }
  }
  throw new Error("Claim not confirmed");
}

function showResult(state, message) {
  result.hidden = false;
  result.dataset.state = state;
  result.textContent = message;
}

function displayEntry(entry) {
  if (entry.position === null) {
    showResult("sold-out", "모든 경품이 소진되어 당첨되지 않았어요.");
  } else if (Number.isSafeInteger(entry.position) && entry.position > 0) {
    showResult("won", "축하합니다! 선착순 " + entry.position + "번째로 당첨됐어요.");
  }
}

async function checkEntry() {
  let entry = readEntry();
  if (!entry) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    entry = { key };
    saveEntry(entry);
  }

  if (entry.position === undefined) {
    entry.position = await claim(entry.key);
    saveEntry(entry);
  }
  return entry;
}

async function revealResult() {
  const firstReveal = !ticket.disabled;
  ticket.disabled = true;
  ticket.classList.add("revealed");
  swipeHint.hidden = true;
  button.hidden = true;
  showResult("pending", "당첨 여부를 확인 중이에요…");
  if (firstReveal) result.focus({ preventScroll: true });
  try {
    const entry = navigator.locks
      ? await navigator.locks.request(storageKey, checkEntry)
      : await checkEntry();
    displayEntry(entry);
  } catch {
    showResult("error", "당첨 여부를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.");
    button.hidden = false;
  } finally {
    void refreshCount();
  }
}

function finishDrag(event, cancelled = false) {
  if (drag?.id !== event.pointerId) return;
  const moved = event.clientX - drag.start;
  const threshold = Math.min(88, ticket.offsetWidth * 0.22);
  drag = null;
  ticket.classList.remove("dragging");

  if (!cancelled && moved >= threshold) {
    void revealResult();
  } else {
    ticket.style.removeProperty("--slide");
  }
}

ticket.addEventListener("pointerdown", (event) => {
  if (ticket.disabled || !event.isPrimary || event.button !== 0) return;
  drag = { id: event.pointerId, start: event.clientX };
  ticket.setPointerCapture(event.pointerId);
  ticket.classList.add("dragging");
});

ticket.addEventListener("pointermove", (event) => {
  if (drag?.id !== event.pointerId) return;
  const moved = Math.max(0, event.clientX - drag.start);
  ticket.style.setProperty("--slide", Math.min(moved, ticket.offsetWidth + 12) + "px");
});

ticket.addEventListener("pointerup", (event) => finishDrag(event));
ticket.addEventListener("pointercancel", (event) => finishDrag(event, true));
ticket.addEventListener("lostpointercapture", (event) => finishDrag(event, true));
ticket.addEventListener("click", (event) => {
  if (event.detail === 0 && !ticket.disabled) void revealResult();
});

button.addEventListener("click", revealResult);
void refreshCount();
