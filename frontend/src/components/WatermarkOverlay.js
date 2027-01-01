import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { getCachedUserProfile } from '../services/appStateCache';

/**
 * Subtle, non-interactive watermark overlay (pointerEvents="none").
 * Deters casual camera/screen leaks and makes leaked copies traceable to an account.
 */
function WatermarkOverlay({ tone = 'light' }) {
  const user = getCachedUserProfile();
  const label = user?.email || user?.name || '';
  if (!label) return null;

  const textColor = tone === 'light'
    ? 'rgba(15, 23, 42, 0.045)'
    : 'rgba(248, 250, 252, 0.05)';

  return (
    <View style={styles.overlay} pointerEvents="none">
      <View style={styles.row}>
        <Text style={[styles.mark, { color: textColor }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.mark, { color: textColor }]} numberOfLines={1}>{label}</Text>
      </View>
      <View style={styles.row}>
        <Text style={[styles.mark, { color: textColor }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.mark, { color: textColor }]} numberOfLines={1}>{label}</Text>
      </View>
      <View style={styles.row}>
        <Text style={[styles.mark, { color: textColor }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.mark, { color: textColor }]} numberOfLines={1}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-around',
    paddingVertical: 40,
    overflow: 'hidden',
    zIndex: 5,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    transform: [{ rotate: '-22deg' }],
  },
  mark: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});

export default memo(WatermarkOverlay);
