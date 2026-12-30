import React, { useState, useRef, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import {
  Download,
  Sparkles,
  X,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Settings,
  RefreshCw,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import {
  downloadAndInstallApk,
  setSkippedOtaVersion,
  openUnknownSourcesSettings,
  formatBytes,
  GITHUB_RELEASES_PAGE_URL,
} from '../services/otaUpdateService';

export default function UpdateModal({
  visible,
  updateInfo,
  onClose,
}) {
  const { isGlass } = useTheme();
  const [status, setStatus] = useState('idle'); // 'idle' | 'downloading' | 'installing' | 'error'
  const [progress, setProgress] = useState({ bytesWritten: 0, totalBytes: -1, ratio: 0 });
  const [errorMsg, setErrorMsg] = useState('');
  const downloadTaskRef = useRef(null);

  useEffect(() => {
    if (visible) {
      setStatus('idle');
      setProgress({ bytesWritten: 0, totalBytes: -1, ratio: 0 });
      setErrorMsg('');
    }
    return () => {
      if (downloadTaskRef.current) {
        try {
          downloadTaskRef.current.cancel();
        } catch {
          // ignore
        }
        downloadTaskRef.current = null;
      }
    };
  }, [visible, updateInfo?.remoteInfo?.version]);

  if (!visible || !updateInfo || !updateInfo.remoteInfo) {
    return null;
  }

  const { localInfo, remoteInfo } = updateInfo;
  const isForce = Boolean(remoteInfo.forceUpdate);
  const pct = progress.ratio !== null ? Math.round((progress.ratio || 0) * 100) : null;
  const expectedSize = progress.totalBytes > 0 ? progress.totalBytes : remoteInfo.fileSizeBytes;

  const handleStartUpdate = async () => {
    try {
      setErrorMsg('');
      setStatus('downloading');
      setProgress({ bytesWritten: 0, totalBytes: expectedSize || -1, ratio: 0 });

      const result = await downloadAndInstallApk({
        apkUrl: remoteInfo.apkUrl,
        releasePageUrl: remoteInfo.releasePageUrl,
        version: remoteInfo.version,
        taskRef: downloadTaskRef,
        onProgress: ({ bytesWritten, totalBytes, ratio }) => {
          setProgress({
            bytesWritten,
            totalBytes: totalBytes > 0 ? totalBytes : (remoteInfo.fileSizeBytes || -1),
            ratio: ratio !== null ? ratio : (remoteInfo.fileSizeBytes ? Math.min(1, bytesWritten / remoteInfo.fileSizeBytes) : null),
          });
        },
      });

      if (result?.openedBrowser) {
        onClose();
        return;
      }

      setStatus('installing');
    } catch (err) {
      const msg = String(err?.message || err || 'Download failed');
      if (msg.toLowerCase().includes('cancel') || msg.toLowerCase().includes('abort')) {
        setStatus('idle');
        return;
      }
      setErrorMsg(msg);
      setStatus('error');
    }
  };

  const handleCancelDownload = () => {
    if (downloadTaskRef.current) {
      try {
        downloadTaskRef.current.cancel();
      } catch {
        // ignore
      }
      downloadTaskRef.current = null;
    }
    setStatus('idle');
  };

  const handleSkipVersion = async () => {
    await setSkippedOtaVersion(remoteInfo.version);
    onClose();
  };

  const handleOpenInBrowser = () => {
    Linking.openURL(remoteInfo.apkUrl || remoteInfo.releasePageUrl || GITHUB_RELEASES_PAGE_URL);
  };

  const handleRequestClose = () => {
    if (status === 'downloading' || isForce) return;
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleRequestClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.card, isGlass && styles.cardGlass]}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={[styles.iconBadge, isGlass && styles.iconBadgeGlass]}>
              <Sparkles size={20} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, isGlass && { color: '#0f172a' }]}>
                Update Available
              </Text>
              <Text style={[styles.subtitle, isGlass && { color: '#64748b' }]}>
                New Quizzy APK via GitHub Releases
              </Text>
            </View>
            {!isForce && status !== 'downloading' && (
              <TouchableOpacity
                onPress={onClose}
                style={[styles.closeBtn, isGlass && styles.closeBtnGlass]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={18} color={isGlass ? '#475569' : '#94a3b8'} />
              </TouchableOpacity>
            )}
          </View>

          {/* Version Comparison Pill */}
          <View style={[styles.versionBox, isGlass && styles.versionBoxGlass]}>
            <View style={styles.versionCol}>
              <Text style={[styles.versionLabel, isGlass && { color: '#64748b' }]}>Installed</Text>
              <Text style={[styles.versionValue, isGlass && { color: '#334155' }]}>
                v{localInfo?.version || '2.1.4'}
              </Text>
            </View>
            <Text style={styles.arrow}>→</Text>
            <View style={styles.versionCol}>
              <Text style={[styles.versionLabel, isGlass && { color: '#64748b' }]}>Latest</Text>
              <Text style={[styles.versionValueNew]}>
                v{remoteInfo.version}
              </Text>
            </View>
            {expectedSize ? (
              <View style={[styles.sizePill, isGlass && styles.sizePillGlass]}>
                <Text style={[styles.sizePillText, isGlass && { color: '#4f46e5' }]}>
                  {formatBytes(expectedSize)}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Release Notes */}
          {remoteInfo.releaseNotes ? (
            <View style={[styles.notesBox, isGlass && styles.notesBoxGlass]}>
              <Text style={[styles.notesTitle, isGlass && { color: '#334155' }]}>What&apos;s New</Text>
              <ScrollView style={styles.notesScroll} showsVerticalScrollIndicator>
                <Text style={[styles.notesText, isGlass && { color: '#475569' }]}>
                  {remoteInfo.releaseNotes}
                </Text>
              </ScrollView>
            </View>
          ) : null}

          {/* Downloading Progress */}
          {status === 'downloading' && (
            <View style={[styles.progressCard, isGlass && styles.progressCardGlass]}>
              <View style={styles.progressHeader}>
                <Text style={[styles.progressLabel, isGlass && { color: '#0f172a' }]}>
                  Downloading APK...
                </Text>
                <Text style={styles.progressPercent}>
                  {pct !== null ? `${pct}%` : formatBytes(progress.bytesWritten)}
                </Text>
              </View>
              <View style={[styles.progressTrack, isGlass && { backgroundColor: '#e2e8f0' }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct !== null ? pct : 35}%` },
                  ]}
                />
              </View>
              <Text style={[styles.progressSub, isGlass && { color: '#64748b' }]}>
                {formatBytes(progress.bytesWritten)}
                {expectedSize ? ` of ${formatBytes(expectedSize)}` : ''}
              </Text>
            </View>
          )}

          {/* Installing State */}
          {status === 'installing' && (
            <View style={[styles.infoBanner, isGlass && styles.infoBannerGlass]}>
              <CheckCircle2 size={18} color="#10b981" style={{ marginRight: 8 }} />
              <Text style={[styles.infoBannerText, isGlass && { color: '#065f46' }]}>
                APK downloaded! Follow the Android installer prompt to complete the update.
              </Text>
            </View>
          )}

          {/* Error State */}
          {status === 'error' && (
            <View style={[styles.errorBanner, isGlass && styles.errorBannerGlass]}>
              <AlertTriangle size={18} color="#ef4444" style={{ marginRight: 8, marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.errorText, isGlass && { color: '#991b1b' }]}>
                  {errorMsg || 'Could not start update installer.'}
                </Text>
                <Text style={[styles.errorHint, isGlass && { color: '#7f1d1d' }]}>
                  If Android blocks installation, allow &ldquo;Install unknown apps&rdquo; for QUIZZY or download directly in your browser.
                </Text>
              </View>
            </View>
          )}

          {/* Action Buttons */}
          {status === 'idle' && (
            <View style={styles.actionsCol}>
              <TouchableOpacity
                style={[styles.primaryBtn, isGlass && styles.primaryBtnGlass]}
                onPress={handleStartUpdate}
                activeOpacity={0.85}
              >
                <Download size={17} color="#ffffff" style={{ marginRight: 8 }} />
                <Text style={styles.primaryBtnText}>
                  {Platform.OS === 'android' ? 'Download & Install Update' : 'Download Latest Release'}
                </Text>
              </TouchableOpacity>

              {!isForce && (
                <View style={styles.secondaryRow}>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, isGlass && styles.secondaryBtnGlass]}
                    onPress={handleSkipVersion}
                  >
                    <Text style={[styles.secondaryBtnText, isGlass && { color: '#475569' }]}>
                      Skip v{remoteInfo.version}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, isGlass && styles.secondaryBtnGlass]}
                    onPress={onClose}
                  >
                    <Text style={[styles.secondaryBtnText, isGlass && { color: '#475569' }]}>
                      Later
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {status === 'downloading' && (
            <TouchableOpacity
              style={[styles.cancelBtn, isGlass && styles.cancelBtnGlass]}
              onPress={handleCancelDownload}
            >
              <Text style={styles.cancelBtnText}>Cancel Download</Text>
            </TouchableOpacity>
          )}

          {status === 'installing' && (
            <View style={styles.actionsCol}>
              <TouchableOpacity
                style={[styles.primaryBtn, isGlass && styles.primaryBtnGlass]}
                onPress={handleStartUpdate}
              >
                <RefreshCw size={16} color="#ffffff" style={{ marginRight: 8 }} />
                <Text style={styles.primaryBtnText}>Re-open Installer</Text>
              </TouchableOpacity>
              {Platform.OS === 'android' && (
                <TouchableOpacity
                  style={[styles.secondaryBtnFull, isGlass && styles.secondaryBtnGlass]}
                  onPress={openUnknownSourcesSettings}
                >
                  <Settings size={15} color={isGlass ? '#4f46e5' : '#818cf8'} style={{ marginRight: 6 }} />
                  <Text style={[styles.secondaryBtnText, { color: isGlass ? '#4f46e5' : '#818cf8' }]}>
                    Allow &ldquo;Install Unknown Apps&rdquo;
                  </Text>
                </TouchableOpacity>
              )}
              {!isForce && (
                <TouchableOpacity
                  style={[styles.secondaryBtnFull, isGlass && styles.secondaryBtnGlass]}
                  onPress={onClose}
                >
                  <Text style={[styles.secondaryBtnText, isGlass && { color: '#475569' }]}>Close</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {status === 'error' && (
            <View style={styles.actionsCol}>
              <TouchableOpacity
                style={[styles.primaryBtn, isGlass && styles.primaryBtnGlass]}
                onPress={handleStartUpdate}
              >
                <RefreshCw size={16} color="#ffffff" style={{ marginRight: 8 }} />
                <Text style={styles.primaryBtnText}>Retry Download</Text>
              </TouchableOpacity>
              <View style={styles.secondaryRow}>
                {Platform.OS === 'android' && (
                  <TouchableOpacity
                    style={[styles.secondaryBtn, isGlass && styles.secondaryBtnGlass]}
                    onPress={openUnknownSourcesSettings}
                  >
                    <Settings size={14} color={isGlass ? '#475569' : '#cbd5e1'} style={{ marginRight: 5 }} />
                    <Text style={[styles.secondaryBtnText, isGlass && { color: '#475569' }]}>Permissions</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.secondaryBtn, isGlass && styles.secondaryBtnGlass]}
                  onPress={handleOpenInBrowser}
                >
                  <ExternalLink size={14} color={isGlass ? '#4f46e5' : '#818cf8'} style={{ marginRight: 5 }} />
                  <Text style={[styles.secondaryBtnText, { color: isGlass ? '#4f46e5' : '#818cf8' }]}>
                    Open Browser
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#6366f1',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconBadgeGlass: {
    backgroundColor: '#4f46e5',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#f8fafc',
  },
  subtitle: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnGlass: {
    backgroundColor: '#f1f5f9',
  },
  versionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  versionBoxGlass: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  versionCol: {
    alignItems: 'flex-start',
  },
  versionLabel: {
    fontSize: 10.5,
    color: '#94a3b8',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  versionValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#e2e8f0',
    marginTop: 1,
  },
  versionValueNew: {
    fontSize: 15,
    fontWeight: '800',
    color: '#10b981',
    marginTop: 1,
  },
  arrow: {
    fontSize: 18,
    color: '#64748b',
    marginHorizontal: 14,
    fontWeight: '700',
  },
  sizePill: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(99, 102, 241, 0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sizePillGlass: {
    backgroundColor: '#eef2ff',
  },
  sizePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#a5b4fc',
  },
  notesBox: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  notesBoxGlass: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  notesTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#e2e8f0',
    marginBottom: 6,
  },
  notesScroll: {
    maxHeight: 130,
  },
  notesText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#cbd5e1',
  },
  progressCard: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  progressCardGlass: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#f8fafc',
  },
  progressPercent: {
    fontSize: 13,
    fontWeight: '800',
    color: '#6366f1',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#334155',
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#6366f1',
    borderRadius: 4,
  },
  progressSub: {
    fontSize: 11.5,
    color: '#94a3b8',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  infoBannerGlass: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#6ee7b7',
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  errorBannerGlass: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#fca5a5',
  },
  errorHint: {
    fontSize: 11.5,
    color: '#fecaca',
    marginTop: 3,
    lineHeight: 16,
  },
  actionsCol: {
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6366f1',
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnGlass: {
    backgroundColor: '#4f46e5',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryBtnFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryBtnGlass: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  cancelBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  cancelBtnGlass: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  cancelBtnText: {
    color: '#ef4444',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
