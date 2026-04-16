const crypto = require("crypto");

/**
 * Generate a deterministic hash from a fingerprint template buffer.
 * Uses SHA-256 for a fixed 256-bit (32 bytes) output.
 * Output is represented as a 64-character hex string.
 *
 * @param {Buffer} templateBuffer - Raw fingerprint template bytes
 * @returns {string} Hex-encoded hash (64 hex chars = 256 bits)
 */
function generateHash(templateBuffer) {
  // Full SHA-256 digest -> 32 bytes -> 64 hex characters (256 bits).
  // No truncation applied to guarantee constant output length.
  return crypto.createHash("sha256").update(templateBuffer).digest("hex");
}

/**
 * Convert a hex-encoded hash into a 256-char binary string (bit vector).
 * Each hex char → 4 bits, so a 64-char hex string → 256-bit vector.
 *
 * @param {string} hexHash - Hex string from generateHash()
 * @returns {string} Binary string of '0' and '1', length 256
 */
function generateBitVector(hexHash) {
  return hexHash
    .split("")
    .map((ch) => parseInt(ch, 16).toString(2).padStart(4, "0"))
    .join("");
}

/**
 * Compute the Hamming distance between two equal-length binary strings.
 * Counts the number of positions where the bits differ.
 *
 * @param {string} a - Binary string
 * @param {string} b - Binary string (same length as a)
 * @returns {number} Number of differing bit positions
 */
function hammingDistance(a, b) {
  // STRICT FIX: Ensure exact length matching.
  // With a 256-bit fix, both must be exactly 256 in length.
  if (a.length !== b.length) {
    throw new Error(
      `Bit-vector length mismatch: ${a.length} vs ${b.length}. Cannot compute Hamming distance for varying lengths.`
    );
  }
  let distance = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) distance++;
  }
  return distance;
}

/**
 * Convenience: take a base64 template string and return hash + bit vector.
 *
 * @param {string} templateBase64
 * @returns {{ buffer: Buffer, hashValue: string, bitVector: string, templateSize: number }}
 */
function processTemplate(templateBase64) {
  const buffer = Buffer.from(templateBase64, "base64");
  const hashValue = generateHash(buffer);
  const bitVector = generateBitVector(hashValue);
  return {
    buffer,
    hashValue,
    bitVector,
    templateSize: buffer.length,
  };
}

module.exports = {
  generateHash,
  generateBitVector,
  hammingDistance,
  processTemplate,
};
