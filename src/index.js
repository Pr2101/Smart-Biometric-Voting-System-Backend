require("dotenv").config();

const express = require("express");
const cors = require("cors");

// ── Route imports ──────────────────────────────────────────────
const enrollRoute = require("./routes/enroll");
const checkVoterRoute = require("./routes/checkVoter");
const verifyFingerprintRoute = require("./routes/verifyFingerprint");
const voteRoute = require("./routes/vote");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ─────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: "5mb" })); // fingerprint templates can be large

// ── Health check ───────────────────────────────────────────────
app.get("/", (_req, res) => {
  res.json({
    service: "Biometric Voting Backend",
    status: "running",
    version: "1.0.0",
  });
});

// ── API routes ─────────────────────────────────────────────────
app.use("/enroll", enrollRoute);
app.use("/check-voter", checkVoterRoute);
app.use("/verify-fingerprint", verifyFingerprintRoute);
app.use("/vote", voteRoute);

// ── Global error handler ──────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, error: "Internal server error" });
});

// ── Start ──────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Biometric Voting Backend running on port ${PORT}`);
});
