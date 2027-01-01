import { Platform } from 'react-native';
import Constants from 'expo-constants';

let playIntegrityToken = null;

/**
 * Stores a Google Play Integrity token (when Play Integrity is enabled in production)
 * to be sent via X-Play-Integrity-Token header for backend attestation.
 */
export function setPlayIntegrityToken(token) {
  playIntegrityToken = typeof token === 'string' && token.trim() ? token.trim() : null;
}

export function getPlayIntegrityToken() {
  return playIntegrityToken;
}

/**
 * Ensures production API URLs always use HTTPS to protect tokens & content in transit.
 */
export function assertSecureUrl(url) {
  if (!__DEV__ && typeof url === 'string' && url.startsWith('http://')) {
    throw new Error('Insecure HTTP endpoint blocked in production build.');
  }
  return url;
}

/**
 * Returns lightweight security/attestation headers attached to outgoing API requests.
 */
export function getSecurityHeaders() {
  const headers = {
    'X-App-Platform': Platform.OS,
    'X-App-Version': Constants.expoConfig?.version || '2.1.4',
  };
  if (playIntegrityToken) {
    headers['X-Play-Integrity-Token'] = playIntegrityToken;
  }
  return headers;
}
