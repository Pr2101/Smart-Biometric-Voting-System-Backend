# Biometric Voting Backend

Secure voting prototype backend using **Node.js (Express)** and **Supabase (PostgreSQL)**.  
Designed for ESP32 + AS608 fingerprint sensor + RC522 RFID reader.

## Folder Structure

```
├── .env.example                  # Environment variable template
├── package.json
├── supabase/
│   └── migration.sql             # Run in Supabase SQL Editor
└── src/
    ├── index.js                  # Express server entry point
    ├── config/
    │   └── supabase.js           # Supabase client setup
    ├── routes/
    │   ├── enroll/index.js       # POST /enroll
    │   ├── checkVoter/index.js   # POST /check-voter
    │   ├── verifyFingerprint/index.js  # POST /verify-fingerprint
    │   └── vote/index.js         # POST /vote
    └── utils/
        └── fingerprint.js        # Hash, bit-vector, Hamming distance
```

## Setup

### 1. Database

1. Go to your **Supabase dashboard → SQL Editor**
2. Paste and run the contents of `supabase/migration.sql`

### 2. Environment

```bash
cp .env.example .env
```

Fill in your Supabase credentials:

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (Settings → API) |
| `PORT` | Server port (default: 3000) |
| `HAMMING_THRESHOLD` | Max Hamming distance for match (default: 25) |
| `MAX_VERIFY_ATTEMPTS` | Max fingerprint verify attempts (default: 3) |

### 3. Install & Run

```bash
npm install
npm run dev      # Development (auto-reload)
npm start        # Production
```

## API Reference

### `GET /` — Health Check

Returns service status.

---

### `POST /enroll` — Register Voter + Fingerprints

```json
{
  "rfid_uid": "AB:CD:EF:12",
  "name": "John Doe",
  "booth_id": "BOOTH-01",
  "fingerprints": [
    { "finger_index": 1, "template_base64": "<base64-string>" },
    { "finger_index": 2, "template_base64": "<base64-string>" }
  ]
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Voter enrolled successfully",
  "voter_id": "uuid",
  "fingerprints_stored": 2
}
```

---

### `POST /check-voter` — Verify Voter Eligibility

```json
{ "rfid_uid": "AB:CD:EF:12" }
```

**Response (200):**
```json
{
  "success": true,
  "voter_id": "uuid",
  "name": "John Doe",
  "booth_id": "BOOTH-01"
}
```

**Errors:** `404` if not found, `403` if already voted.

---

### `POST /verify-fingerprint` — Biometric Verification

```json
{
  "voter_id": "uuid",
  "template_base64": "<base64-string>"
}
```

**Response (200):**
```json
{
  "success": true,
  "matched": true,
  "hamming_distance": 12,
  "threshold": 25,
  "matched_finger_index": 1,
  "attempts_used": 1,
  "attempts_remaining": 2
}
```

**Error:** `429` if max attempts exceeded.

---

### `POST /vote` — Record Vote

```json
{ "voter_id": "uuid" }
```

**Response (200):**
```json
{
  "success": true,
  "message": "Vote recorded successfully",
  "voter_id": "uuid"
}
```

## Core Algorithm

| Step | Detail |
|---|---|
| **Hash** | SHA-256 of template buffer, truncated to 128 bits |
| **Bit Vector** | Hex → binary string (128 chars of `0`/`1`) |
| **Matching** | Hamming distance between incoming and stored vectors |
| **Threshold** | ≤ 25 bits different out of 128 ≈ ~20% tolerance |

> Fingerprint templates from AS608 are inherently noisy — exact matching
> is unreliable. Hamming distance on bit vectors provides fuzzy matching
> that tolerates sensor variance.

## ESP32 Integration

The ESP32 should send standard HTTP POST requests with `Content-Type: application/json`.  
Typical flow:

1. **Scan RFID** → `POST /check-voter` with `rfid_uid`
2. **Capture fingerprint** → `POST /verify-fingerprint` with `voter_id` + `template_base64`
3. **Cast vote** → `POST /vote` with `voter_id`
