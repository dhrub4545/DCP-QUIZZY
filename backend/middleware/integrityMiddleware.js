/**
 * Google Play Integrity API verification middleware (Android anti-root / anti-tamper / anti-script).
 *
 * Activation:
 *   Set REQUIRE_PLAY_INTEGRITY=true in backend/.env once your app is linked in Google Play Console
 *   and provide PLAY_INTEGRITY_ACCESS_TOKEN (or a server-side token generator via Google Auth).
 *
 * By default (REQUIRE_PLAY_INTEGRITY !== 'true'), requests pass through with 0ms overhead
 * so existing development and internal APK builds continue working uninterrupted.
 */

const PACKAGE_NAME = process.env.PLAY_INTEGRITY_PACKAGE_NAME || 'com.dhrub4545.quizzy';
const REQUIRE_INTEGRITY = process.env.REQUIRE_PLAY_INTEGRITY === 'true';

// Short bounded in-memory cache of verified tokens (5 min TTL) to avoid calling Google on every chunk request
const verifiedTokenCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_SIZE = 5000;
const MAX_TOKEN_AGE_MS = 10 * 60 * 1000;

if (REQUIRE_INTEGRITY && !process.env.PLAY_INTEGRITY_ACCESS_TOKEN) {
  console.warn(
    '[Play Integrity] REQUIRE_PLAY_INTEGRITY=true but PLAY_INTEGRITY_ACCESS_TOKEN is missing. Android API requests will be rejected until configured.'
  );
}

function pruneTokenCache(now) {
  if (verifiedTokenCache.size < MAX_CACHE_SIZE) return;
  for (const [k, ts] of verifiedTokenCache.entries()) {
    if (now - ts >= CACHE_TTL_MS) {
      verifiedTokenCache.delete(k);
    }
  }
  while (verifiedTokenCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = verifiedTokenCache.keys().next().value;
    if (oldestKey === undefined) break;
    verifiedTokenCache.delete(oldestKey);
  }
}

async function decodePlayIntegrityToken(integrityToken) {
  const accessToken = process.env.PLAY_INTEGRITY_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error('PLAY_INTEGRITY_ACCESS_TOKEN is not configured.');
  }

  const endpoint = `https://playintegrity.googleapis.com/v1/${encodeURIComponent(PACKAGE_NAME)}:decodeIntegrityToken`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ integrity_token: integrityToken }),
  });

  if (!response.ok) {
    throw new Error(`Play Integrity API returned HTTP ${response.status}`);
  }

  const data = await response.json();
  return data?.tokenPayloadExternal || null;
}

function isVerdictTrusted(payload) {
  if (!payload) return false;
  const appOk = payload.appIntegrity?.appRecognitionVerdict === 'PLAY_RECOGNIZED';
  const pkgOk = payload.requestDetails?.requestPackageName === PACKAGE_NAME;
  const timestampMs = Number(payload.requestDetails?.timestampMillis || 0);
  const freshOk = timestampMs > 0 && Math.abs(Date.now() - timestampMs) <= MAX_TOKEN_AGE_MS;
  const deviceVerdicts = payload.deviceIntegrity?.deviceRecognitionVerdict || [];
  const deviceOk =
    deviceVerdicts.includes('MEETS_DEVICE_INTEGRITY') ||
    deviceVerdicts.includes('MEETS_STRONG_INTEGRITY');

  return Boolean(appOk && pkgOk && freshOk && deviceOk);
}

async function verifyPlayIntegrity(req, res, next) {
  if (!REQUIRE_INTEGRITY || req.method === 'OPTIONS') {
    return next();
  }

  const url = req.originalUrl || req.path || '';
  if (url === '/health' || url === '/' || url.includes('/api/auth/login') || url.includes('/api/auth/register')) {
    return next();
  }

  // Only enforce Play Integrity on Android clients (or clients lacking a platform header)
  const platform = String(req.headers['x-app-platform'] || '').toLowerCase();
  if (platform === 'ios' || platform === 'web') {
    return next();
  }

  const token = req.headers['x-play-integrity-token'];
  if (!token || typeof token !== 'string') {
    return res.status(403).json({
      success: false,
      message: 'Device integrity verification is required to access this content.',
    });
  }

  const now = Date.now();
  const cachedAt = verifiedTokenCache.get(token);
  if (cachedAt && now - cachedAt < CACHE_TTL_MS) {
    return next();
  }

  try {
    const payload = await decodePlayIntegrityToken(token);
    if (!isVerdictTrusted(payload)) {
      console.warn(`[SECURITY ALERT] Untrusted device/APK blocked for user=${req.user?.id || 'unknown'}`);
      return res.status(403).json({
        success: false,
        message: 'Access denied. Tampered or rooted device detected.',
      });
    }

    pruneTokenCache(now);
    verifiedTokenCache.set(token, now);
    return next();
  } catch (err) {
    console.error('[Play Integrity] Verification error:', err.message);
    return res.status(403).json({
      success: false,
      message: 'Device integrity verification failed.',
    });
  }
}

module.exports = verifyPlayIntegrity;
