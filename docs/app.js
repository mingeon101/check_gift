const button = document.querySelector("#check");
const remaining = document.querySelector("#remaining");
const result = document.querySelector("#result");
const apiUrl = "https://us-central1-coupon-be4b5.cloudfunctions.net/gift";
const tokenKey = "check-gift-entry-v1";
let countRequest = 0;

function getToken() {
  const saved = localStorage.getItem(tokenKey);
  if (saved && /^[a-f0-9]{64}$/.test(saved)) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(tokenKey, token);
  return token;
}

async function request(options) {
  const response = await fetch(apiUrl, {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Gift service unavailable");
  return response.json();
}

async function refreshCount() {
  const pending = ++countRequest;
  try {
    const data = await request();
    if (!Number.isSafeInteger(data.remaining) || data.remaining < 0) throw new Error("Invalid count");
    if (pending === countRequest) remaining.textContent = data.remaining + "명";
  } catch {
    if (pending === countRequest) remaining.textContent = "확인 불가";
  }
}

function showResult(state, message) {
  result.hidden = false;
  result.dataset.state = state;
  result.textContent = message;
}

button.addEventListener("click", async () => {
  button.disabled = true;
  button.textContent = "확인 중…";
  result.hidden = true;
  try {
    const token = navigator.locks
      ? await navigator.locks.request(tokenKey, getToken)
      : getToken();
    const data = await request({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (data.status === "won") {
      showResult("won", "축하합니다! 선착순 " + data.position + "번째로 당첨됐어요.");
    } else if (data.status === "sold-out") {
      showResult("sold-out", "모든 경품이 소진되어 당첨되지 않았어요.");
    } else {
      throw new Error("Invalid claim result");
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
