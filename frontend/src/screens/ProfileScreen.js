import React, { useState, useEffect, useCallback, memo, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  Award,
  BookOpen,
  KeyRound,
  CheckCircle2,
  DownloadCloud,
  RefreshCw,
  Crown,
  Ticket,
} from 'lucide-react-native';
import { changePasswordApi, fetchHistoryApi, fetchSubscriptionStatusApi, logoutApi, setAuthToken } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import BottomTabBar from '../components/BottomTabBar';
import UpdateModal from '../components/UpdateModal';
import SubscriptionModal from '../components/SubscriptionModal';
import {
  checkForAppUpdate,
  getInstalledAppVersion,
  getLastOtaCheckTime,
} from '../services/otaUpdateService';
import {
  getCachedUserProfile,
  setCachedUserProfile,
  getCachedHistory,
  setCachedHistory,
} from '../services/appStateCache';

function ProfileScreen({ navigation, route, onTabPress, isActiveTab, onReady, hideBottomBar = false }) {
  const { isGlass } = useTheme();
  
  const [profileUser, setProfileUser] = useState(
    route?.params?.user || getCachedUserProfile() || { name: 'Student Account', email: 'student@quizzy.app' }
  );

  useEffect(() => {
    if (route?.params?.user) {
      setCachedUserProfile(route?.params?.user);
      setProfileUser(route?.params?.user);
    }
  }, [route?.params?.user]);

  // Initial stats from cached history
  const initialHistory = getCachedHistory() || [];
  const initialCount = initialHistory.length;
  const initialAvg = initialCount > 0
    ? Math.round(initialHistory.reduce((sum, item) => sum + (item.accuracyPercentage || 0), 0) / initialCount)
    : 0;

  // Password Change Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [historyCount, setHistoryCount] = useState(initialCount);
  const [avgScore, setAvgScore] = useState(initialAvg);

  // OTA App Update State
  const installedVersion = useMemo(() => getInstalledAppVersion(), []);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [otaUpdateInfo, setOtaUpdateInfo] = useState(null);
  const [otaModalVisible, setOtaModalVisible] = useState(false);
  const [otaStatusText, setOtaStatusText] = useState('');

  // Subscription State (verified from backend)
  const [subscription, setSubscription] = useState(profileUser?.subscription || null);
  const [subModalVisible, setSubModalVisible] = useState(false);

  const loadSubscription = async () => {
    try {
      const res = await fetchSubscriptionStatusApi();
      if (res?.subscription) {
        setSubscription(res.subscription);
        const current = getCachedUserProfile() || profileUser;
        setCachedUserProfile({ ...current, subscription: res.subscription });
      }
    } catch (err) {
      console.warn('Subscription status notice:', err.message);
    }
  };

  const loadProfileStats = async () => {
    try {
      const data = await fetchHistoryApi();
      if (data && data.history) {
        setCachedHistory(data.history, data.total);
        const count = data.history.length;
        let avg = 0;
        if (count > 0) {
          const totalAcc = data.history.reduce((sum, item) => sum + (item.accuracyPercentage || 0), 0);
          avg = Math.round(totalAcc / count);
        }
        setHistoryCount(count);
        setAvgScore(avg);
      }
    } catch (err) {
      console.warn('Failed to load profile history stats:', err.message);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const cached = getCachedUserProfile();
      if (cached) {
        setProfileUser(cached);
      }
      const history = getCachedHistory();
      if (history && history.length > 0) {
        setHistoryCount(history.length);
        const totalAcc = history.reduce((sum, item) => sum + (item.accuracyPercentage || 0), 0);
        setAvgScore(Math.round(totalAcc / history.length));
      }
      loadProfileStats();
      loadSubscription();
      getLastOtaCheckTime().then((ts) => {
        if (ts) {
          setOtaStatusText(`Last checked: ${new Date(ts).toLocaleDateString()}`);
        }
      });
    }, [])
  );

  const handleCheckForUpdates = async () => {
    try {
      setCheckingUpdate(true);
      const res = await checkForAppUpdate({ force: true });
      if (res && res.updateAvailable) {
        setOtaUpdateInfo(res);
        setOtaModalVisible(true);
        setOtaStatusText(`Update available: v${res.remoteInfo.version}`);
      } else if (res && res.noReleasePublished) {
        setOtaStatusText(`v${installedVersion.version} (No releases published yet)`);
        Alert.alert(
          'Up to Date',
          `You are running QUIZZY v${installedVersion.version} (Build ${installedVersion.versionCode}). No newer APK release is published on GitHub yet.`
        );
      } else {
        setOtaStatusText(`Up to date (v${installedVersion.version})`);
        Alert.alert(
          'Up to Date',
          `You are already on the latest version of QUIZZY (v${installedVersion.version}).`
        );
      }
    } catch (err) {
      Alert.alert(
        'Update Check Failed',
        err?.message || 'Could not reach GitHub Releases. Please check your internet connection.'
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert('Validation Error', 'Please fill in all password fields.');
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert('Validation Error', 'New password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert('Validation Error', 'New password and confirm password do not match.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await changePasswordApi({ currentPassword, newPassword });
      if (res && res.success) {
        Alert.alert('Success', 'Your password has been changed successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        throw new Error(res?.message || 'Failed to update password.');
      }
    } catch (err) {
      Alert.alert('Update Error', err.response?.data?.message || err.message || 'Failed to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out of your account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await logoutApi();
            } finally {
              setAuthToken(null);
              navigation.reset({
                index: 0,
                routes: [{ name: 'Login' }],
              });
            }
          },
        },
      ]
    );
  };

  const getUserInitials = (nameStr) => {
    if (!nameStr) return 'U';
    const parts = nameStr.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  };

  const handleTabPress = (tabName) => {
    if (onTabPress) {
      onTabPress(tabName);
    } else {
      if (tabName === 'Home') {
        navigation.navigate('Home');
      } else if (tabName === 'Quizzes') {
        navigation.navigate('Quizzes');
      } else if (tabName === 'Study') {
        navigation.navigate('Study');
      } else if (tabName === 'History') {
        navigation.navigate('History');
      }
    }
  };

  return (
    <SafeAreaView
      edges={hideBottomBar ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
      style={[styles.container, isGlass && styles.containerGlass]}
    >
      <ScrollView style={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {/* Profile User Header Card */}
        <View style={[styles.userHeaderCard, isGlass && styles.userHeaderCardGlass]}>
          <View style={[styles.avatarCircle, isGlass && styles.avatarCircleGlass]}>
            <Text style={styles.avatarText}>{getUserInitials(profileUser.name)}</Text>
          </View>

          <View style={styles.userInfo}>
            <Text style={[styles.userName, isGlass && { color: '#0f172a' }]}>{profileUser.name || 'Student Account'}</Text>
            <View style={styles.emailRow}>
              <Mail size={13} color={isGlass ? '#64748b' : '#94a3b8'} style={{ marginRight: 4 }} />
              <Text style={[styles.userEmail, isGlass && { color: '#64748b' }]}>{profileUser.email || 'student@quizzy.app'}</Text>
            </View>
            <View style={styles.activeBadge}>
              <ShieldCheck size={12} color="#10b981" style={{ marginRight: 3 }} />
              <Text style={styles.activeBadgeText}>Secured Account</Text>
            </View>
          </View>
        </View>

        {/* Account Performance Summary */}
        <View style={styles.statsRowContainer}>
          <View style={[styles.statBox, isGlass && styles.statBoxGlass]}>
            <Award size={18} color={isGlass ? '#4f46e5' : '#818cf8'} style={{ marginBottom: 4 }} />
            <Text style={[styles.statNumber, isGlass && { color: '#0f172a' }]}>{historyCount}</Text>
            <Text style={[styles.statLabel, isGlass && { color: '#64748b' }]}>Tests Attempted</Text>
          </View>

          <View style={[styles.statBox, isGlass && styles.statBoxGlass]}>
            <CheckCircle2 size={18} color="#10b981" style={{ marginBottom: 4 }} />
            <Text style={[styles.statNumber, isGlass && { color: '#0f172a' }]}>{avgScore}%</Text>
            <Text style={[styles.statLabel, isGlass && { color: '#64748b' }]}>Avg Accuracy</Text>
          </View>
        </View>

        {/* Subscription Card (Promo Code Activation Only) */}
        <View style={[styles.cardSection, isGlass && styles.cardSectionGlass]}>
          <View style={styles.cardHeaderRow}>
            {subscription?.isActive ? (
              <Crown size={18} color="#f59e0b" style={{ marginRight: 6 }} />
            ) : (
              <Lock size={18} color={isGlass ? '#4f46e5' : '#a5b4fc'} style={{ marginRight: 6 }} />
            )}
            <Text style={[styles.cardHeaderTitle, isGlass && { color: '#0f172a' }]}>Subscription</Text>
            <View
              style={{
                marginLeft: 'auto',
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 999,
                backgroundColor: subscription?.isActive ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '800',
                  color: subscription?.isActive ? '#059669' : '#d97706',
                }}
              >
                {subscription?.isActive ? `${subscription.daysRemaining}d left` : 'LOCKED'}
              </Text>
            </View>
          </View>
          <Text style={[styles.cardHeaderSub, isGlass && { color: '#64748b' }]}>
            {subscription?.isActive
              ? `${subscription.label} • Valid until ${new Date(subscription.expiresAt).toLocaleDateString()}`
              : 'Free Plan: Only 1 quiz unlocked. Enter a 3-month or 6-month promo code to unlock everything.'}
          </Text>
          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              backgroundColor: isGlass ? '#4f46e5' : '#6366f1',
              paddingVertical: 11,
              borderRadius: 10,
              marginTop: 10,
            }}
            onPress={() => setSubModalVisible(true)}
            activeOpacity={0.85}
          >
            <Ticket size={15} color="#ffffff" />
            <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13.5 }}>
              {subscription?.isActive ? 'Extend with Promo Code' : 'Activate with Promo Code'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Change Password Card */}
        <View style={[styles.cardSection, isGlass && styles.cardSectionGlass]}>
          <View style={styles.cardHeaderRow}>
            <KeyRound size={18} color={isGlass ? '#4f46e5' : '#818cf8'} style={{ marginRight: 6 }} />
            <Text style={[styles.cardHeaderTitle, isGlass && { color: '#0f172a' }]}>Change Password</Text>
          </View>
          <Text style={[styles.cardHeaderSub, isGlass && { color: '#64748b' }]}>
            Update your account password to keep your profile secure.
          </Text>

          {/* Current Password */}
          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, isGlass && { color: '#334155' }]}>Current Password</Text>
            <View style={[styles.passwordInputWrapper, isGlass && styles.passwordInputWrapperGlass]}>
              <Lock size={15} color={isGlass ? '#64748b' : '#64748b'} style={styles.inputIcon} />
              <TextInput
                style={[styles.passwordInput, isGlass && { color: '#0f172a' }]}
                secureTextEntry={!showCurrentPassword}
                placeholder="Enter current password"
                placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                value={currentPassword}
                onChangeText={setCurrentPassword}
              />
              <TouchableOpacity onPress={() => setShowCurrentPassword(!showCurrentPassword)}>
                {showCurrentPassword ? (
                  <EyeOff size={16} color={isGlass ? '#64748b' : '#94a3b8'} />
                ) : (
                  <Eye size={16} color={isGlass ? '#64748b' : '#94a3b8'} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* New Password */}
          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, isGlass && { color: '#334155' }]}>New Password</Text>
            <View style={[styles.passwordInputWrapper, isGlass && styles.passwordInputWrapperGlass]}>
              <Lock size={15} color={isGlass ? '#64748b' : '#64748b'} style={styles.inputIcon} />
              <TextInput
                style={[styles.passwordInput, isGlass && { color: '#0f172a' }]}
                secureTextEntry={!showNewPassword}
                placeholder="At least 6 characters"
                placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                value={newPassword}
                onChangeText={setNewPassword}
              />
              <TouchableOpacity onPress={() => setShowNewPassword(!showNewPassword)}>
                {showNewPassword ? (
                  <EyeOff size={16} color={isGlass ? '#64748b' : '#94a3b8'} />
                ) : (
                  <Eye size={16} color={isGlass ? '#64748b' : '#94a3b8'} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Confirm New Password */}
          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, isGlass && { color: '#334155' }]}>Confirm New Password</Text>
            <View style={[styles.passwordInputWrapper, isGlass && styles.passwordInputWrapperGlass]}>
              <Lock size={15} color={isGlass ? '#64748b' : '#64748b'} style={styles.inputIcon} />
              <TextInput
                style={[styles.passwordInput, isGlass && { color: '#0f172a' }]}
                secureTextEntry={!showConfirmPassword}
                placeholder="Re-enter new password"
                placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
              <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                {showConfirmPassword ? (
                  <EyeOff size={16} color={isGlass ? '#64748b' : '#94a3b8'} />
                ) : (
                  <Eye size={16} color={isGlass ? '#64748b' : '#94a3b8'} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Update Password Button */}
          <TouchableOpacity
            style={[styles.updateBtn, isGlass && styles.updateBtnGlass, submitting && { opacity: 0.7 }]}
            onPress={handleChangePassword}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.updateBtnText}>Update Password</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* App Version & GitHub OTA Update Section */}
        <View style={[styles.cardSection, isGlass && styles.cardSectionGlass]}>
          <View style={styles.cardHeaderRow}>
            <DownloadCloud size={18} color={isGlass ? '#4f46e5' : '#818cf8'} style={{ marginRight: 6 }} />
            <Text style={[styles.cardHeaderTitle, isGlass && { color: '#0f172a' }]}>App Updates (OTA)</Text>
            <View style={[styles.versionTag, isGlass && styles.versionTagGlass]}>
              <Text style={[styles.versionTagText, isGlass && { color: '#4f46e5' }]}>
                v{installedVersion.version} ({installedVersion.versionCode})
              </Text>
            </View>
          </View>
          <Text style={[styles.cardHeaderSub, isGlass && { color: '#64748b' }]}>
            {otaStatusText || 'Direct APK updates via GitHub Releases (zero server bandwidth)'}
          </Text>

          <TouchableOpacity
            style={[styles.otaCheckBtn, isGlass && styles.otaCheckBtnGlass, checkingUpdate && { opacity: 0.7 }]}
            onPress={handleCheckForUpdates}
            disabled={checkingUpdate}
            activeOpacity={0.8}
          >
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={isGlass ? '#4f46e5' : '#a5b4fc'} />
            ) : (
              <>
                <RefreshCw size={15} color={isGlass ? '#4f46e5' : '#a5b4fc'} style={{ marginRight: 7 }} />
                <Text style={[styles.otaCheckBtnText, isGlass && { color: '#4f46e5' }]}>
                  Check for Updates
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Logout Section */}
        <View style={[styles.cardSection, isGlass && styles.cardSectionGlass]}>
          <TouchableOpacity
            style={[styles.logoutBtn, isGlass && styles.logoutBtnGlass]}
            onPress={handleLogout}
          >
            <LogOut size={18} color="#ef4444" style={{ marginRight: 8 }} />
            <Text style={styles.logoutBtnText}>Log Out Account</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      <UpdateModal
        visible={otaModalVisible}
        updateInfo={otaUpdateInfo}
        onClose={() => setOtaModalVisible(false)}
      />

      {/* Fixed Bottom Navigation Footer Bar */}
      {!hideBottomBar && (
        <BottomTabBar
          activeTab="Profile"
          onTabPress={handleTabPress}
        />
      )}

      {/* Subscription Promo Code Modal */}
      <SubscriptionModal
        visible={subModalVisible}
        subscription={subscription}
        onClose={() => setSubModalVisible(false)}
        onSubscriptionUpdated={(nextSub) => {
          setSubscription(nextSub);
          const current = getCachedUserProfile() || profileUser;
          setCachedUserProfile({ ...current, subscription: nextSub });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  scrollBody: {
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  userHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    borderWidth: 2,
    borderColor: '#818cf8',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#f8fafc',
    marginBottom: 2,
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  userEmail: {
    fontSize: 12,
    color: '#94a3b8',
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  activeBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#34d399',
  },
  statsRowContainer: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '800',
    color: '#f8fafc',
  },
  statLabel: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  cardSection: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardHeaderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#f8fafc',
  },
  cardHeaderSub: {
    fontSize: 11.5,
    color: '#94a3b8',
    marginBottom: 12,
  },
  inputGroup: {
    marginBottom: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#cbd5e1',
    marginBottom: 4,
  },
  passwordInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  inputIcon: {
    marginRight: 8,
  },
  passwordInput: {
    flex: 1,
    fontSize: 13,
    color: '#f8fafc',
    paddingVertical: 2,
  },
  updateBtn: {
    backgroundColor: '#6366f1',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  updateBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  logoutBtnText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '700',
  },

  // Glassmorphic Apple White Theme Overrides
  containerGlass: {
    backgroundColor: '#f2f2f7',
  },
  userHeaderCardGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#64748b',
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  avatarCircleGlass: {
    backgroundColor: '#4f46e5',
    borderColor: '#ffffff',
  },
  statBoxGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#64748b',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  cardSectionGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#64748b',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  passwordInputWrapperGlass: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  updateBtnGlass: {
    backgroundColor: '#4f46e5',
    shadowColor: '#4f46e5',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  logoutBtnGlass: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  versionTag: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(99, 102, 241, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  versionTagGlass: {
    backgroundColor: '#eef2ff',
  },
  versionTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#a5b4fc',
  },
  otaCheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.35)',
  },
  otaCheckBtnGlass: {
    backgroundColor: '#eef2ff',
    borderColor: '#c7d2fe',
  },
  otaCheckBtnText: {
    color: '#a5b4fc',
    fontSize: 13.5,
    fontWeight: '700',
  },
});

export default memo(ProfileScreen);
