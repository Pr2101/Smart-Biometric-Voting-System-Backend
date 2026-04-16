const express = require("express");
const supabase = require("../../config/supabase");

const router = express.Router();

/**
 * POST /check-voter
 *
 * Verify that a voter exists and has NOT yet voted.
 *
 * Body: { rfid_uid: string }
 */
router.post("/", async (req, res) => {
  try {
    const { rfid_uid } = req.body;

    if (!rfid_uid) {
      return res
        .status(400)
        .json({ success: false, error: "rfid_uid is required" });
    }

    const { data: voter, error } = await supabase
      .from("voters")
      .select("id, name, booth_id, has_voted")
      .eq("rfid_uid", rfid_uid)
      .maybeSingle();

    if (error) throw error;

    if (!voter) {
      return res
        .status(404)
        .json({ success: false, error: "Voter not found" });
    }

    if (voter.has_voted) {
      return res
        .status(403)
        .json({ success: false, error: "Voter has already voted" });
    }

    return res.json({
      success: true,
      voter_id: voter.id,
      name: voter.name,
      booth_id: voter.booth_id,
    });
  } catch (err) {
    console.error("Check-voter error:", err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
