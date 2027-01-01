const crypto = require('crypto');

// Invisible zero-width characters representing 2 bits each (00, 01, 10, 11)
const ZW_CHARS = ['\u200B', '\u200C', '\u200D', '\u2060'];
const ZW_REGEX = /[\u200B\u200C\u200D\u2060\uFEFF]/g;
const MARKER_START = '\u2060\u200B\u2060';

function getWatermarkSecret() {
  return process.env.WATERMARK_SECRET || process.env.JWT_SECRET_KEY || process.env.JWT_SECRET || 'quizzy-wm-key';
}

/**
 * Computes a deterministic 16-bit hex fingerprint (4 hex chars = 8 zero-width chars) for a userId.
 */
function getUserFingerprint(userId) {
  const idStr = String(userId || 'anon');
  return crypto
    .createHmac('sha256', getWatermarkSecret())
    .update(idStr)
    .digest('hex')
    .slice(0, 4); // 16 bits (65,536 buckets)
}

function hexToZeroWidth(hex) {
  let out = '';
  for (let i = 0; i < hex.length; i++) {
    const nibble = parseInt(hex[i], 16);
    if (isNaN(nibble)) continue;
    const hi = (nibble >> 2) & 0x3;
    const lo = nibble & 0x3;
    out += ZW_CHARS[hi] + ZW_CHARS[lo];
  }
  return out;
}

function zeroWidthToHex(zw) {
  if (!zw || zw.length % 2 !== 0) return null;
  let hex = '';
  for (let i = 0; i < zw.length; i += 2) {
    const hi = ZW_CHARS.indexOf(zw[i]);
    const lo = ZW_CHARS.indexOf(zw[i + 1]);
    if (hi === -1 || lo === -1) return null;
    hex += ((hi << 2) | lo).toString(16);
  }
  return hex;
}

/**
 * Strips any invisible watermark characters before hashing/matching/saving in DB.
 */
function stripWatermark(text) {
  if (typeof text !== 'string') return text;
  return text.replace(ZW_REGEX, '');
}

/**
 * Embeds an invisible zero-width user fingerprint inside text without altering visible rendering.
 * Only used on outbound API responses — never persisted to MongoDB.
 */
function embedWatermark(text, userId) {
  if (typeof text !== 'string' || !text.length || !userId || userId === 'guest') {
    return text;
  }
  const fp = getUserFingerprint(userId);
  const encoded = MARKER_START + hexToZeroWidth(fp);
  // Insert after the first word/space so text wrapping & leading regex checks stay unaffected
  const firstSpace = text.indexOf(' ');
  if (firstSpace > 0 && firstSpace < text.length - 1) {
    return text.slice(0, firstSpace) + encoded + text.slice(firstSpace);
  }
  return text + encoded;
}

/**
 * Returns a shallow-cloned question object with watermarked questionText (does not mutate cache!).
 */
function watermarkQuestion(q, userId) {
  if (!q || !userId || userId === 'guest') return q;
  return {
    ...q,
    questionText: embedWatermark(q.questionText, userId),
  };
}

/**
 * Extracts the embedded 4-char hex fingerprint from leaked text (or null if none found).
 */
function extractWatermarkFingerprint(text) {
  if (typeof text !== 'string') return null;
  const idx = text.indexOf(MARKER_START);
  if (idx === -1) return null;
  const slice = text.slice(idx + MARKER_START.length, idx + MARKER_START.length + 8);
  return zeroWidthToHex(slice);
}

/**
 * Matches an extracted fingerprint against a list of candidate user IDs to trace a leak source.
 */
function findMatchingUsers(text, candidateUserIds = []) {
  const fp = extractWatermarkFingerprint(text);
  if (!fp) return [];
  return candidateUserIds.filter((id) => getUserFingerprint(id) === fp);
}

module.exports = {
  getUserFingerprint,
  stripWatermark,
  embedWatermark,
  watermarkQuestion,
  extractWatermarkFingerprint,
  findMatchingUsers,
};
