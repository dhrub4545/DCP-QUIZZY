import AsyncStorage from '@react-native-async-storage/async-storage';

const DEVICE_ID_KEY = '@quizzy_device_id_v1';

let cachedDeviceId = null;
let initPromise = null;

function generateRandomId() {
  const rand = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `qz-${Date.now().toString(36)}-${rand()}${rand()}-${rand()}`;
}

export function getCachedDeviceId() {
  return cachedDeviceId;
}

export async function ensureDeviceId() {
  if (cachedDeviceId) return cachedDeviceId;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
      if (existing && existing.trim()) {
        cachedDeviceId = existing.trim();
        return cachedDeviceId;
      }
      const next = generateRandomId();
      await AsyncStorage.setItem(DEVICE_ID_KEY, next);
      cachedDeviceId = next;
      return cachedDeviceId;
    } catch {
      cachedDeviceId = generateRandomId();
      return cachedDeviceId;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}
