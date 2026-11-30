const { createHash } = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
const { onRequest } = require("firebase-functions/v2/https");
const { reserve } = require("./claim");

initializeApp({ databaseURL: "https://coupon-be4b5-default-rtdb.firebaseio.com" });
const root = getDatabase().ref();

exports.gift = onRequest({
  region: "us-central1",
  cors: ["https://mingeon101.github.io"],
}, async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    if (req.method === "GET") {
      const [totalSnapshot, claimedSnapshot] = await Promise.all([
        root.child("number").get(),
        root.child("giftEvent/claimed").get(),
      ]);
      const total = totalSnapshot.val();
      if (!Number.isSafeInteger(total) || total < 0) {
        return res.status(503).json({ status: "unavailable" });
      }
      return res.json({ remaining: Math.max(0, total - (claimedSnapshot.val() ?? 0)) });
    }

    if (req.method !== "POST") {
      res.set("Allow", "GET, POST");
      return res.status(405).json({ status: "invalid-method" });
    }
    const token = req.body?.token;
    if (!req.is("application/json") || typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
      return res.status(400).json({ status: "invalid-token" });
    }

    const key = createHash("sha256").update(token).digest("hex");
    let result;
    // Returning the unchanged state on a miss still compares it against the server.
    await root.transaction((current) => {
      const decision = reserve(current, key);
      result = decision.result;
      return decision.state;
    });

    return res.status(result.status === "unavailable" ? 503 : 200).json(result);
  } catch (error) {
    console.error("Gift request failed", error.code ?? error.name);
    return res.status(503).json({ status: "unavailable" });
  }
});
