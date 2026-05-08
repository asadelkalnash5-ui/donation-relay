// relay-server.js
// Jalankan di VPS/server external (Node.js)
// npm install express body-parser crypto

const express = require("express");
const bodyParser = require("body-parser");
const crypto = require("crypto");

const app = express();
app.use(bodyParser.json());

// =============================================
// CONFIG
// =============================================
const SECRET = process.env.WEBHOOK_SECRET || "ISI_SECRET_KAMU_DISINI";
const PORT = process.env.PORT || 3000;

// Antrian donasi yang belum diambil Roblox
let pendingDonations = [];

// =============================================
// VERIFY SOCIABUZZ SIGNATURE
// =============================================
function verifySignature(req) {
  const signature = req.headers["x-sociabuzz-signature"] || "";
  const body = JSON.stringify(req.body);
  const expected = crypto
    .createHmac("sha256", SECRET)
    .update(body)
    .digest("hex");
  return crypto.timingSafeEqual(
    Buffer.from(signature, "hex"),
    Buffer.from(expected, "hex")
  );
}

// =============================================
// WEBHOOK DARI SOCIABUZZ
// =============================================
app.post("/webhook/sociabuzz", (req, res) => {
  // Verifikasi signature (aktifkan di production)
  // if (!verifySignature(req)) {
  //   return res.status(401).json({ error: "Invalid signature" });
  // }

  const body = req.body;
  console.log("[Webhook] Masuk:", JSON.stringify(body));

  // Format Sociabuzz: sesuaikan dengan dokumentasi resmi Sociabuzz
  // https://sociabuzz.com/developer/webhook
  const donation = {
    donor_name: body.donorName || body.donor_name || body.from || "Anonim",
    amount: parseFloat(body.amount || body.nominal || 0),
    message: body.message || body.pesan || "",
    donor_user_id: 0, // Roblox userId jika tersedia
    timestamp: Date.now(),
  };

  if (donation.amount > 0) {
    pendingDonations.push(donation);
    // Batasi antrian max 50
    if (pendingDonations.length > 50) {
      pendingDonations = pendingDonations.slice(-50);
    }
    console.log(`[Webhook] Donasi dari ${donation.donor_name}: Rp${donation.amount}`);
    res.json({ status: "ok", received: true });
  } else {
    res.json({ status: "ok", received: false, reason: "amount invalid" });
  }
});

// =============================================
// ENDPOINT POLLING DARI ROBLOX
// =============================================
app.get("/donations/pending", (req, res) => {
  const secret = req.query.secret;
  if (secret !== SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const toSend = [...pendingDonations];
  pendingDonations = []; // Kosongkan setelah dikirim

  res.json(toSend);
});

// =============================================
// TEST ENDPOINT (hapus di production)
// =============================================
app.post("/test/donate", (req, res) => {
  const { name, amount, message } = req.body;
  pendingDonations.push({
    donor_name: name || "TestUser",
    amount: parseFloat(amount || 10000),
    message: message || "Test donasi!",
    donor_user_id: 0,
    timestamp: Date.now(),
  });
  res.json({ status: "ok", message: "Test donation added" });
});

app.listen(PORT, () => {
  console.log(`[RelayServer] Berjalan di port ${PORT}`);
  console.log(`[RelayServer] Webhook URL: POST /webhook/sociabuzz`);
  console.log(`[RelayServer] Poll URL: GET /donations/pending?secret=YOUR_SECRET`);
});