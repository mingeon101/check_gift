import { databaseUrl, watchDatabase } from "../rtdb-live.js";
import { googleClientId } from "./config.js";

const byId = (id) => document.getElementById(id);
const connect = byId("connect");
const disconnect = byId("disconnect");
const capacity = byId("capacity");
const number = byId("number");
const save = byId("save");
const reset = byId("reset");
const status = byId("status");
const showQr = byId("show-qr");
const closeQr = byId("close-qr");
const qrToast = byId("qr-toast");
let accessToken = "";
let busy = false;
let connecting = false;
let editingCapacity = false;
let refreshRequest = 0;

function showStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

function updateControls() {
  connect.disabled = busy || connecting;
  connect.hidden = !googleClientId || Boolean(accessToken);
  disconnect.disabled = busy;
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
  const pending = ++refreshRequest;
  const [total, legacy, slots] = await Promise.all([
    request("/number"), request("/giftEvent/claimed"), request("/giftSlots"),
  ]);
  if (pending !== refreshRequest) return;
  const claimed = (legacy ?? 0) + Object.keys(slots ?? {}).length;
  byId("total").textContent = total ?? "—";
  byId("claimed").textContent = claimed;
  byId("remaining").textContent = Number.isSafeInteger(total) ? Math.max(0, total - claimed) : "—";
  if (!editingCapacity) number.value = Number.isSafeInteger(total) ? total : "";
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

function finishConnection() {
  connecting = false;
  updateControls();
}

connect.addEventListener("click", () => {
  if (!globalThis.google?.accounts?.oauth2) {
    showStatus("Google 연결을 불러오는 중이에요. 잠시 후 다시 눌러 주세요.", true);
    return;
  }

  connecting = true;
  updateControls();
  try {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
      callback: (response) => {
        finishConnection();
        if (!response.access_token) {
          showStatus("Google 연결이 취소됐거나 권한이 승인되지 않았어요.", true);
          return;
        }
        void run(async () => {
          await request("/.settings/rules", { token: response.access_token });
          accessToken = response.access_token;
          showStatus("관리자 연결이 완료됐어요.");
        });
      },
      error_callback: () => {
        finishConnection();
        showStatus("Google 연결 창을 열지 못했어요. 팝업 설정을 확인해 주세요.", true);
      },
    });
    client.requestAccessToken();
  } catch {
    finishConnection();
    showStatus("Google OAuth 클라이언트 설정을 확인해 주세요.", true);
  }
});

disconnect.addEventListener("click", () => {
  accessToken = "";
  editingCapacity = false;
  updateControls();
  showStatus("관리자 연결을 해제했어요.");
});

number.addEventListener("input", () => { editingCapacity = true; });

capacity.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!accessToken || !capacity.reportValidity()) return;
  const total = number.valueAsNumber;
  if (!Number.isSafeInteger(total) || total < 0) return;
  void run(async () => {
    await request("/number", { token: accessToken, method: "PUT", data: total });
    editingCapacity = false;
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

function setQrOpen(open) {
  qrToast.hidden = !open;
  showQr.setAttribute("aria-expanded", String(open));
  (open ? closeQr : showQr).focus();
}

showQr.addEventListener("click", () => setQrOpen(qrToast.hidden));
closeQr.addEventListener("click", () => setQrOpen(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !qrToast.hidden) setQrOpen(false);
});

if (!googleClientId) {
  byId("access-help").textContent = "Google 연결 설정 전에는 Firebase 콘솔에서 관리할 수 있어요.";
  byId("console-link").hidden = false;
}

updateControls();
void refresh().catch(() => showStatus("현재 인원을 불러오지 못했어요.", true));
watchDatabase(["/number", "/giftEvent/claimed", "/giftSlots", "/giftRound"], () => {
  void refresh().catch(() => {});
});
