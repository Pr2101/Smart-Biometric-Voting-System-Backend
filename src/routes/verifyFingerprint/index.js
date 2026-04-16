const express = require("express");
const supabase = require("../../config/supabase");
const { processTemplate, hammingDistance } = require("../../utils/fingerprint");

const router = express.Router();

// In-memory attempt tracker (voter_id → count).
// For a production system this should be stored in Redis / DB.
const attemptMap = new Map();

const MAX_ATTEMPTS = parseInt(process.env.MAX_VERIFY_ATTEMPTS, 10) || 3;
const HAMMING_THRESHOLD = parseInt(process.env.HAMMING_THRESHOLD, 10) || 25;

/**
 * POST /verify-fingerprint
 *
 * Compare an incoming fingerprint template against all stored
 * fingerprints for the given voter using Hamming distance.
 *
 * Body: {
 *   voter_id:        uuid,
 *   template_base64: string
 * }
 */
router.post("/", async (req, res) => {
  try {
    const { voter_id, template_base64 } = req.body;

    if (!voter_id || !template_base64) {
      return res.status(400).json({
        success: false,
        error: "voter_id and template_base64 are required",
      });
    }

    // ── Attempt tracking ───────────────────────────────────────
    const attempts = attemptMap.get(voter_id) || 0;

    if (attempts >= MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        error: "Maximum verification attempts exceeded",
        attempts_used: attempts,
        max_attempts: MAX_ATTEMPTS,
      });
    }

    attemptMap.set(voter_id, attempts + 1);

    // ── Process incoming template ──────────────────────────────
    const { bitVector: incomingVector } = processTemplate(template_base64);

    // ── Fetch stored fingerprints ──────────────────────────────
    const { data: stored, error } = await supabase
      .from("fingerprints")
      .select("id, finger_index, bit_vector")
      .eq("voter_id", voter_id);

    if (error) throw error;

    if (!stored || stored.length === 0) {
      return res.status(404).json({
        success: false,
        error: "No fingerprints found for this voter",
      });
    }

    // ── Compare using Hamming distance ─────────────────────────
    let bestMatch = null;
    let bestDistance = Infinity;

    for (const fp of stored) {
      const dist = hammingDistance(incomingVector, fp.bit_vector);

      if (dist < bestDistance) {
        bestDistance = dist;
        bestMatch = fp;
      }
    }

    const matched = bestDistance <= HAMMING_THRESHOLD;

    if (matched) {
      // Reset attempts on success
      attemptMap.delete(voter_id);
    }

    return res.json({
      success: true,
      matched,
      hamming_distance: bestDistance,
      threshold: HAMMING_THRESHOLD,
      matched_finger_index: matched ? bestMatch.finger_index : null,
      attempts_used: attemptMap.get(voter_id) || 0,
      attempts_remaining: matched
        ? MAX_ATTEMPTS
        : MAX_ATTEMPTS - (attempts + 1),
    });
  } catch (err) {
    console.error("Verify-fingerprint error:", err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
