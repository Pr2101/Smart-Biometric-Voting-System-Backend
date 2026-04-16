const express = require("express");
const supabase = require("../../config/supabase");

const router = express.Router();

/**
 * POST /vote
 *
 * Mark a voter as having voted.
 *
 * Body: { voter_id: uuid }
 */
router.post("/", async (req, res) => {
  try {
    const { voter_id } = req.body;

    if (!voter_id) {
      return res
        .status(400)
        .json({ success: false, error: "voter_id is required" });
    }

    // Ensure voter exists and hasn't already voted
    const { data: voter, error: fetchErr } = await supabase
      .from("voters")
      .select("id, has_voted")
      .eq("id", voter_id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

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

    // Mark as voted
    const { error: updateErr } = await supabase
      .from("voters")
      .update({ has_voted: true })
      .eq("id", voter_id);

    if (updateErr) throw updateErr;

    return res.json({
      success: true,
      message: "Vote recorded successfully",
      voter_id,
    });
  } catch (err) {
    console.error("Vote error:", err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
