import { Platform, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';

export const GITHUB_OTA_OWNER = 'dhrub4545';
export const GITHUB_OTA_REPO = 'QUIZZY-OTA-RELEASE';
export const GITHUB_OTA_REPO_URL = `https://github.com/${GITHUB_OTA_OWNER}/${GITHUB_OTA_REPO}`;
export const VERSION_MANIFEST_URL = `https://raw.githubusercontent.com/${GITHUB_OTA_OWNER}/${GITHUB_OTA_REPO}/main/version.json`;
export const GITHUB_RELEASES_LATEST_API = `https://api.github.com/repos/${GITHUB_OTA_OWNER}/${GITHUB_OTA_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE_URL = `${GITHUB_OTA_REPO_URL}/releases/latest`;

const SKIPPED_VERSION_KEY = '@quizzy_ota_skipped_version_v1';
const LAST_CHECK_KEY = '@quizzy_ota_last_check_v1';

// Android Intent flags: FLAG_GRANT_READ_URI_PERMISSION (1) | FLAG_ACTIVITY_NEW_TASK (268435456)
const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 268435456;

/**
 * Returns the currently installed app version & Android versionCode.
 * In Expo Go, Application.nativeApplicationVersion reflects Expo Go itself,
 * so we prefer Constants.expoConfig in Expo Go and nativeApplicationVersion in standalone builds.
 */
export function getInstalledAppVersion() {
  const configVersion = Constants.expoConfig?.version || '2.1.4';
  const configVersionCode = Number(Constants.expoConfig?.android?.versionCode || 9);

  const isExpoGo =
    Constants.appOwnership === 'expo' ||
    Constants.executionEnvironment === 'storeClient';

  const version = isExpoGo
    ? configVersion
    : (Application.nativeApplicationVersion || configVersion);

  const nativeBuild = Number(Application.nativeBuildVersion);
  const versionCode = !isExpoGo && Number.isFinite(nativeBuild) && nativeBuild > 0
    ? nativeBuild
    : configVersionCode;

  return {
    version: normalizeVersionString(version),
    versionCode,
    isExpoGo,
    applicationId: Application.applicationId || Constants.expoConfig?.android?.package || 'com.dhrub4545.quizzy',
  };
}

export function normalizeVersionString(ver) {
  if (!ver) return '0.0.0';
  return String(ver).trim().replace(/^v/i, '').split('-')[0].split('+')[0];
}

/**
 * Compares two semantic version strings (e.g. "2.1.5" vs "2.1.4").
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareSemver(a, b) {
  const pa = normalizeVersionString(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersionString(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function isRemoteVersionNewer(remoteInfo, localInfo) {
  if (!remoteInfo || !remoteInfo.version) return false;
  const cmp = compareSemver(remoteInfo.version, localInfo.version);
  if (cmp > 0) return true;
  if (cmp < 0) return false;

  const remoteCode = Number(remoteInfo.versionCode);
  if (Number.isFinite(remoteCode) && remoteCode > 0 && Number.isFinite(localInfo.versionCode)) {
    return remoteCode > localInfo.versionCode;
  }
  return false;
}

async function fetchJsonWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromVersionManifest() {
  const data = await fetchJsonWithTimeout(`${VERSION_MANIFEST_URL}?t=${Date.now()}`);
  if (!data || !data.version) return null;

  return {
    source: 'manifest',
    version: normalizeVersionString(data.version),
    versionCode: Number(data.versionCode) || null,
    apkUrl: data.apkUrl || data.downloadUrl || data.url || null,
    releasePageUrl: data.releasePageUrl || GITHUB_RELEASES_PAGE_URL,
    releaseNotes: data.releaseNotes || data.changelog || '',
    forceUpdate: Boolean(data.forceUpdate),
    fileSizeBytes: Number(data.fileSizeBytes) || null,
    publishedAt: data.publishedAt || null,
  };
}

async function fetchFromGithubReleaseApi() {
  const release = await fetchJsonWithTimeout(GITHUB_RELEASES_LATEST_API);
  if (!release || !release.tag_name) return null;

  const assets = Array.isArray(release.assets) ? release.assets : [];
  const apkAsset = assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk'));

  return {
    source: 'github-release',
    version: normalizeVersionString(release.tag_name),
    versionCode: null,
    apkUrl: apkAsset?.browser_download_url || null,
    releasePageUrl: release.html_url || GITHUB_RELEASES_PAGE_URL,
    releaseNotes: (release.body || '').trim(),
    forceUpdate: false,
    fileSizeBytes: apkAsset?.size ? Number(apkAsset.size) : null,
    publishedAt: release.published_at || null,
  };
}

export async function getSkippedOtaVersion() {
  try {
    return await AsyncStorage.getItem(SKIPPED_VERSION_KEY);
  } catch {
    return null;
  }
}

export async function setSkippedOtaVersion(version) {
  try {
    if (!version) {
      await AsyncStorage.removeItem(SKIPPED_VERSION_KEY);
    } else {
      await AsyncStorage.setItem(SKIPPED_VERSION_KEY, normalizeVersionString(version));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function getLastOtaCheckTime() {
  try {
    return await AsyncStorage.getItem(LAST_CHECK_KEY);
  } catch {
    return null;
  }
}

/**
 * Checks GitHub (QUIZZY-OTA-RELEASE) directly for a newer Quizzy APK release.
 * Never routes through Vercel, ensuring 0 Vercel bandwidth usage.
 */
export async function checkForAppUpdate({ force = false } = {}) {
  const localInfo = getInstalledAppVersion();
  let remoteInfo = null;
  let lastError = null;

  // 1. Primary: raw.githubusercontent.com/dhrub4545/QUIZZY-OTA-RELEASE/main/version.json (no API rate limit)
  try {
    remoteInfo = await fetchFromVersionManifest();
  } catch (err) {
    lastError = err;
  }

  // 2. Fallback: GitHub Releases API if manifest is missing, lacks an APK URL, or manual check found no update
  const manifestHasUpdate = remoteInfo && remoteInfo.apkUrl && isRemoteVersionNewer(remoteInfo, localInfo);
  if (!remoteInfo || !remoteInfo.apkUrl || (force && !manifestHasUpdate)) {
    try {
      const releaseInfo = await fetchFromGithubReleaseApi();
      if (releaseInfo && releaseInfo.apkUrl) {
        if (!remoteInfo || !remoteInfo.apkUrl || compareSemver(releaseInfo.version, remoteInfo.version) >= 0) {
          remoteInfo = releaseInfo;
        }
      }
    } catch (err) {
      if (!lastError) lastError = err;
    }
  }

  try {
    await AsyncStorage.setItem(LAST_CHECK_KEY, new Date().toISOString());
  } catch {
    // Ignore storage errors
  }

  if (!remoteInfo) {
    // If repo has no releases/manifest yet (404), treat cleanly as up-to-date unless manual check wants details
    if (lastError && lastError.status === 404) {
      return {
        updateAvailable: false,
        noReleasePublished: true,
        localInfo,
        remoteInfo: null,
      };
    }
    throw lastError || new Error('Unable to reach GitHub release server.');
  }

  const newer = isRemoteVersionNewer(remoteInfo, localInfo);
  if (!newer || !remoteInfo.apkUrl) {
    return {
      updateAvailable: false,
      localInfo,
      remoteInfo,
    };
  }

  if (!force && !remoteInfo.forceUpdate) {
    const skipped = await getSkippedOtaVersion();
    if (skipped && compareSemver(skipped, remoteInfo.version) >= 0) {
      return {
        updateAvailable: false,
        skipped: true,
        localInfo,
        remoteInfo,
      };
    }
  }

  return {
    updateAvailable: true,
    localInfo,
    remoteInfo,
  };
}

/**
 * Opens Android's "Install unknown apps" settings page for Quizzy so the user can allow APK installs.
 */
export async function openUnknownSourcesSettings() {
  if (Platform.OS !== 'android') return;
  const { applicationId } = getInstalledAppVersion();
  try {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
      { data: `package:${applicationId}` }
    );
  } catch {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS, {
      data: `package:${applicationId}`,
    });
  }
}

/**
 * Downloads the APK directly from GitHub into app cache and launches the Android system installer.
 */
export async function downloadAndInstallApk({
  apkUrl,
  releasePageUrl,
  version,
  onProgress,
  taskRef,
}) {
  const targetUrl = apkUrl || releasePageUrl || GITHUB_RELEASES_PAGE_URL;

  if (Platform.OS !== 'android') {
    await Linking.openURL(targetUrl);
    return { openedBrowser: true };
  }

  const safeVersion = normalizeVersionString(version || 'latest').replace(/[^0-9A-Za-z._-]/g, '_');
  const destFile = new File(Paths.cache, `quizzy-update-${safeVersion}.apk`);

  try {
    if (destFile.exists) {
      destFile.delete();
    }
  } catch {
    // idempotent: true will overwrite if delete fails
  }

  const downloadTask = File.createDownloadTask(targetUrl, destFile, {
    idempotent: true,
    onProgress: (progress) => {
      if (onProgress && progress) {
        const bytesWritten = progress.bytesWritten || 0;
        const totalBytes = progress.totalBytes || -1;
        const ratio = totalBytes > 0 ? Math.min(1, Math.max(0, bytesWritten / totalBytes)) : null;
        onProgress({ bytesWritten, totalBytes, ratio });
      }
    },
  });

  if (taskRef) {
    taskRef.current = downloadTask;
  }

  const downloadedFile = await downloadTask.downloadAsync();
  if (taskRef) {
    taskRef.current = null;
  }

  if (!downloadedFile || !downloadedFile.exists || !downloadedFile.size) {
    throw new Error('Downloaded APK file is empty or incomplete.');
  }

  let contentUri = downloadedFile.contentUri;
  if (!contentUri) {
    contentUri = await FileSystemLegacy.getContentUriAsync(downloadedFile.uri);
  }

  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
    type: 'application/vnd.android.package-archive',
  });

  return { installedIntentLaunched: true, fileUri: downloadedFile.uri };
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(0)} KB`;
}
