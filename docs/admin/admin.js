const databaseUrl = "https://coupon-be4b5-default-rtdb.firebaseio.com";
const byId = (id) => document.getElementById(id);
const connect = byId("connect");
const disconnect = byId("disconnect");
const tokenInput = byId("token");
const capacity = byId("capacity");
const number = byId("number");
const save = byId("save");
const reset = byId("reset");
const status = byId("status");
let accessToken = "";
let busy = false;

function showStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

function updateControls() {
  for (const control of connect.querySelectorAll("input, button")) control.disabled = busy;
  disconnect.hidden = !accessToken;
  for (const control of [number, save, reset]) control.disabled = busy || !accessToken;
}

async function request(path, { token = "", method = "GET", data } = {}) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (data !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(databaseUrl + path + ".json", {
    method, headers, cache: "no-store",
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const error = new Error("RTDB request failed");
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function refresh() {
  const [total, legacy, slots] = await Promise.all([
    request("/number"), request("/giftEvent/claimed"), request("/giftSlots"),
  ]);
  const claimed = (legacy ?? 0) + Object.keys(slots ?? {}).length;
  byId("total").textContent = total ?? "—";
  byId("claimed").textContent = claimed;
  byId("remaining").textContent = Number.isSafeInteger(total) ? Math.max(0, total - claimed) : "—";
  number.value = Number.isSafeInteger(total) ? total : "";
}

async function run(action) {
  if (busy) return;
  busy = true;
  updateControls();
  try {
    await action();
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      accessToken = "";
      showStatus("관리자 권한 또는 토큰 유효기간을 확인해 주세요.", true);
    } else {
      showStatus("Firebase 요청을 완료하지 못했어요. 연결 상태를 확인해 주세요.", true);
    }
  } finally {
    busy = false;
    updateControls();
  }
}

connect.addEventListener("submit", (event) => {
  event.preventDefault();
  const token = tokenInput.value.trim();
  tokenInput.value = "";
  if (!token) return;
  void run(async () => {
    await request("/.settings/rules", { token });
    accessToken = token;
    showStatus("관리자 연결이 완료됐어요.");
  });
});

disconnect.addEventListener("click", () => {
  accessToken = "";
  tokenInput.value = "";
  updateControls();
  showStatus("관리자 연결을 해제했어요.");
});

capacity.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!accessToken || !capacity.reportValidity()) return;
  const total = number.valueAsNumber;
  if (!Number.isSafeInteger(total) || total < 0) return;
  void run(async () => {
    await request("/number", { token: accessToken, method: "PUT", data: total });
    showStatus("당첨 인원을 " + total + "명으로 저장했어요.");
    await refresh().catch(() => {});
  });
});

reset.addEventListener("click", () => {
  if (!accessToken || busy) return;
  if (!window.confirm("당첨 기록을 삭제하고 새 회차를 시작할까요?")) return;
  void run(async () => {
    await request("/", {
      token: accessToken, method: "PATCH",
      data: { giftEvent: null, giftSlots: null, giftRound: crypto.randomUUID() },
    });
    showStatus("당첨 기록을 초기화하고 새 회차를 시작했어요.");
    await refresh().catch(() => {});
  });
});

updateControls();
void refresh().catch(() => showStatus("현재 인원을 불러오지 못했어요.", true));
