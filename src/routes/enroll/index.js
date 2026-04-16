const express = require("express");
const supabase = require("../../config/supabase");
const { processTemplate, hammingDistance } = require("../../utils/fingerprint");

const router = express.Router();

const DUPLICATE_THRESHOLD = parseInt(process.env.DUPLICATE_THRESHOLD || "20");
const MAX_FINGERS = 10;

router.post("/", async (req, res) => {
  try {
    const { rfid_uid, name, booth_id, fingerprints } = req.body;

    // ── Validation ─────────────────────────────
    if (!rfid_uid || !booth_id) {
      return res.status(400).json({
        success: false,
        error: "rfid_uid and booth_id are required",
      });
    }

    if (!Array.isArray(fingerprints) || fingerprints.length === 0) {
      return res.status(400).json({
        success: false,
        error: "At least one fingerprint is required",
      });
    }

    // ── Step 1: Get or Create Voter ───────────
    let voter;

    const { data: existing, error: lookupErr } = await supabase
      .from("voters")
      .select("*")
      .eq("rfid_uid", rfid_uid)
      .maybeSingle();

    if (lookupErr) throw lookupErr;

    if (existing) {
      voter = existing;
    } else {
      const { data: inserted, error: insertErr } = await supabase
        .from("voters")
        .insert({ rfid_uid, name, booth_id })
        .select()
        .single();

      if (insertErr) throw insertErr;
      voter = inserted;
    }

    // ── Step 2: Fetch existing fingerprints (ONCE) ───────────
    const { data: existingFPs, error: fpFetchErr } = await supabase
      .from("fingerprints")
      .select("finger_index, bit_vector")
      .eq("voter_id", voter.id);

    if (fpFetchErr) throw fpFetchErr;

    const existingVectors = existingFPs.map((fp) => fp.bit_vector);
    const existingCount = existingFPs.length;

    const insertedFingers = [];
    const rejectedFingers = [];

    // ── Step 3: Process each fingerprint ─────────────────────
    for (let i = 0; i < fingerprints.length; i++) {
      const fp = fingerprints[i];

      // ❌ Invalid data
      if (!fp.template_base64) {
        rejectedFingers.push({
          finger_index: fp.finger_index,
          reason: "Invalid fingerprint data",
        });
        continue;
      }

      // ❌ Max limit check (dynamic)
      if (existingCount + insertedFingers.length >= MAX_FINGERS) {
        rejectedFingers.push({
          finger_index: fp.finger_index,
          reason: "Maximum fingerprint limit reached",
        });
        continue;
      }

      // ❌ Finger index already used (DB + current request)
      const alreadyExists =
        existingFPs.find((f) => f.finger_index === fp.finger_index) ||
        insertedFingers.find((f) => f.finger_index === fp.finger_index);

      if (alreadyExists) {
        rejectedFingers.push({
          finger_index: fp.finger_index,
          reason: "Finger index already enrolled",
        });
        continue;
      }

      // 🔄 Process fingerprint
      const { hashValue, bitVector, templateSize } = processTemplate(
        fp.template_base64
      );

      let isDuplicate = false;

      // 🔍 Compare with DB fingerprints
      for (const storedVector of existingVectors) {
        const dist = hammingDistance(bitVector, storedVector);
        if (dist <= DUPLICATE_THRESHOLD) {
          isDuplicate = true;
          break;
        }
      }

      // 🔍 Compare with current request accepted fingerprints
      if (!isDuplicate) {
        for (const accepted of insertedFingers) {
          const dist = hammingDistance(bitVector, accepted.bit_vector);
          if (dist <= DUPLICATE_THRESHOLD) {
            isDuplicate = true;
            break;
          }
        }
      }

      // ❌ Duplicate detected
      if (isDuplicate) {
        rejectedFingers.push({
          finger_index: fp.finger_index,
          reason: "Duplicate finger detected",
        });
        continue;
      }

      // ✅ Insert into DB
      const { error: insertFPError } = await supabase
        .from("fingerprints")
        .insert({
          voter_id: voter.id,
          finger_index: fp.finger_index,
          template_data: fp.template_base64,
          hash_value: hashValue,
          bit_vector: bitVector,
          template_size: templateSize,
          capture_attempt: i + 1,
        });

      if (insertFPError) {
        rejectedFingers.push({
          finger_index: fp.finger_index,
          reason: insertFPError.message,
        });
        continue;
      }

      // ✅ Update trackers
      existingVectors.push(bitVector);

      insertedFingers.push({
        finger_index: fp.finger_index,
        bit_vector: bitVector,
      });
    }

    // ── Final Response ─────────────────────────
    return res.status(200).json({
      success: true,
      voter_id: voter.id,
      inserted_fingers: insertedFingers.map((f) => f.finger_index),
      rejected_fingers: rejectedFingers,
      total_fingers_now: existingCount + insertedFingers.length,
    });

  } catch (err) {
    console.error("Enrollment error:", err.message);
    return res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

module.exports = router;