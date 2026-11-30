import { firebaseConfig } from "./firebase-config.js";

const button = document.querySelector("#check");
const remaining = document.querySelector("#remaining");
const result = document.querySelector("#result");
let authClient;
let countRequest = 0;

async function database(path, options = {}) {
  const { token, body } = options;
  const url = new URL(path + ".json", firebaseConfig.databaseURL);
  if (token) url.searchParams.set("auth", token);

  const response = await fetch(url, {
    method: body ? "PATCH" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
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
  const [total, storedCount] = await Promise.all([
    database("/number"),
    database("/giftEvent/claimed"),
  ]);
  const claimed = storedCount ?? 0;
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(claimed) || claimed < 0) {
    throw new Error("Invalid count");
  }
  return { total, claimed };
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

async function getUser() {
  const signIn = async () => {
    if (!authClient) {
      const [app, auth] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
      ]);
      const client = auth.initializeAuth(app.initializeApp(firebaseConfig), {
        persistence: auth.browserLocalPersistence,
      });
      authClient = { client, signInAnonymously: auth.signInAnonymously };
    }
    const { client, signInAnonymously } = authClient;
    await client.authStateReady();
    return client.currentUser ?? (await signInAnonymously(client)).user;
  };

  return navigator.locks
    ? navigator.locks.request("check-gift-anonymous-auth", signIn)
    : signIn();
}

async function claim(user) {
  const token = await user.getIdToken();
  const winnerPath = "winners/" + user.uid;

  for (let attempt = 0; attempt <= 6; attempt++) {
    const { total, claimed } = await readCounts();
    const existing = await database("/giftEvent/" + winnerPath, { token });
    if (Number.isSafeInteger(existing) && existing > 0) return existing;
    if (claimed >= total) return null;
    if (attempt === 6) break;

    const position = claimed + 1;
    try {
      await database("/giftEvent", { token, body: { claimed: position, [winnerPath]: position } });
      return position;
    } catch (error) {
      if (error.status !== 401 && error.status !== 403) throw error;
      // If another request won this position, read the updated state before retrying.
    }
  }
  throw new Error("Claim not confirmed");
}

function showResult(state, message) {
  result.hidden = false;
  result.dataset.state = state;
  result.textContent = message;
}

button.addEventListener("click", async () => {
  if (!firebaseConfig.apiKey) {
    showResult("error", "아직 경품 확인을 준비 중이에요.");
    return;
  }
  button.disabled = true;
  button.textContent = "확인 중…";
  result.hidden = true;
  try {
    const position = await claim(await getUser());
    if (position === null) {
      showResult("sold-out", "모든 경품이 소진되어 당첨되지 않았어요.");
    } else {
      showResult("won", "축하합니다! 선착순 " + position + "번째로 당첨됐어요.");
    }
  } catch {
    showResult("error", "당첨 여부를 확인하지 못했어요. 잠시 후 다시 눌러 주세요.");
  } finally {
    button.disabled = false;
    button.textContent = "당첨 여부 다시 확인하기";
    void refreshCount();
  }
});

void refreshCount();
