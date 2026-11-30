import { databaseUrl, watchDatabase } from "../rtdb-live.js";
import { firebaseConfig } from "./config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  browserSessionPersistence, initializeAuth, onAuthStateChanged,
  signInWithEmailAndPassword, signOut,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, get, ref, set, update } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, { persistence: browserSessionPersistence });
const db = getDatabase(app);

const byId = (id) => document.getElementById(id);
const connect = byId("connect");
const disconnect = byId("disconnect");
const email = byId("email");
const password = byId("password");
const account = byId("account");
const capacity = byId("capacity");
const number = byId("number");
const save = byId("save");
const reset = byId("reset");
const status = byId("status");
const showQr = byId("show-qr");
const closeQr = byId("close-qr");
const qrToast = byId("qr-toast");
let administrator = null;
let authRevision = 0;
let busy = false;
let editingCapacity = false;
let refreshRequest = 0;

function showStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

function updateControls() {
  for (const control of connect.elements) control.disabled = busy;
  connect.hidden = Boolean(administrator);
  account.hidden = !administrator;
  account.textContent = administrator?.email ?? "";
  disconnect.disabled = busy;
  disconnect.hidden = !administrator;
  for (const control of [number, save, reset]) control.disabled = busy || !administrator;
}

async function request(path) {
  const response = await fetch(databaseUrl + path + ".json", {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("RTDB read failed");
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
    if (error.code === "PERMISSION_DENIED" || error.code === "permission-denied") {
      showStatus("쓰기 권한이 없어요. 관리자 등록과 RTDB 규칙을 확인해 주세요.", true);
    } else {
      showStatus("요청을 완료하지 못했어요. 입력 정보와 연결 상태를 확인해 주세요.", true);
    }
  } finally {
    busy = false;
    updateControls();
  }
}

onAuthStateChanged(auth, async (user) => {
  const revision = ++authRevision;
  administrator = null;
  updateControls();
  if (!user) return;
  try {
    const snapshot = await get(ref(db, "adminUsers/" + user.uid));
    if (revision !== authRevision) return;
    if (snapshot.val() === true) {
      administrator = user;
      updateControls();
      showStatus("관리자로 로그인했어요.");
      return;
    }
    await signOut(auth);
    showStatus("이 계정은 관리자로 등록되어 있지 않아요.", true);
  } catch {
    if (revision !== authRevision) return;
    await signOut(auth).catch(() => {});
    showStatus("관리자 권한을 확인하지 못했어요. RTDB 규칙을 확인해 주세요.", true);
  }
});

connect.addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy || !connect.reportValidity()) return;
  const secret = password.value;
  password.value = "";
  void run(async () => {
    await signInWithEmailAndPassword(auth, email.value.trim(), secret);
  });
});

disconnect.addEventListener("click", () => {
  void run(async () => {
    await signOut(auth);
    editingCapacity = false;
    showStatus("로그아웃했어요.");
    await refresh().catch(() => {});
  });
});

number.addEventListener("input", () => { editingCapacity = true; });

capacity.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!administrator || !capacity.reportValidity()) return;
  const total = number.valueAsNumber;
  if (!Number.isSafeInteger(total) || total < 0) return;
  void run(async () => {
    await set(ref(db, "number"), total);
    editingCapacity = false;
    showStatus("당첨 인원을 " + total + "명으로 저장했어요.");
    await refresh().catch(() => {});
  });
});

reset.addEventListener("click", () => {
  if (!administrator || busy) return;
  if (!window.confirm("당첨 기록을 삭제하고 새 회차를 시작할까요?")) return;
  void run(async () => {
    await update(ref(db), { giftEvent: null, giftSlots: null, giftRound: crypto.randomUUID() });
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

updateControls();
void refresh().catch(() => showStatus("현재 인원을 불러오지 못했어요.", true));
watchDatabase(["/number", "/giftEvent/claimed", "/giftSlots", "/giftRound"], () => {
  void refresh().catch(() => {});
});
