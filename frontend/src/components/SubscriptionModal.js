import React, { useState, useMemo, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import {
  Crown,
  Lock,
  Ticket,
  X,
  CheckCircle2,
  Calendar,
  Sparkles,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { redeemPromoCodeApi, fetchSubscriptionStatusApi } from '../services/api';

function formatExpiry(isoStr) {
  if (!isoStr) return '';
  try {
    return new Date(isoStr).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return isoStr.slice(0, 10);
  }
}

export default function SubscriptionModal({
  visible,
  subscription,
  reasonMessage,
  onClose,
  onSubscriptionUpdated,
}) {
  const { isGlass } = useTheme();
  const styles = useMemo(() => createStyles(isGlass), [isGlass]);

  const [promoCode, setPromoCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localSub, setLocalSub] = useState(subscription || null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setErrorMsg('');
      setSuccessMsg('');
      setLocalSub(subscription || null);
      fetchSubscriptionStatusApi()
        .then((res) => {
          if (res?.subscription) {
            setLocalSub(res.subscription);
          }
        })
        .catch(() => {});
    }
  }, [visible, subscription]);

  const isActive = Boolean(localSub?.isActive);
  const planLabel = localSub?.label || (isActive ? (localSub?.plan === '6m' ? '6 Months Plan' : '3 Months Plan') : 'Free Plan');

  const handleRedeem = async () => {
    const cleaned = promoCode.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleaned || cleaned.length < 6) {
      setErrorMsg('Please enter a valid promo code.');
      return;
    }

    try {
      setErrorMsg('');
      setSuccessMsg('');
      setSubmitting(true);
      const res = await redeemPromoCodeApi(cleaned);
      if (res && res.success && res.subscription) {
        setLocalSub(res.subscription);
        setPromoCode('');
        setSuccessMsg(res.message || 'Subscription activated successfully!');
        if (onSubscriptionUpdated) {
          onSubscriptionUpdated(res.subscription);
        }
        Alert.alert(
          'Subscription Activated',
          res.message || 'All quizzes and study materials are now unlocked!'
        );
      } else {
        setErrorMsg(res?.message || 'Unable to redeem this promo code.');
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || err.message || 'Invalid or expired promo code.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <View style={styles.titleRow}>
                <View style={styles.iconCircle}>
                  {isActive ? (
                    <Crown size={17} color="#f59e0b" />
                  ) : (
                    <Lock size={16} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
                  )}
                </View>
                <Text style={styles.title}>
                  {isActive ? 'Your Subscription' : 'Unlock All Quizzes'}
                </Text>
              </View>
              <Text style={styles.subtitle}>
                {reasonMessage || 'Activate a 3-month or 6-month plan with a promo code.'}
              </Text>
            </View>

            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
              <X size={17} color={isGlass ? '#475569' : '#cbd5e1'} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* Current Status Banner */}
            <View style={[styles.statusCard, isActive ? styles.statusCardActive : styles.statusCardFree]}>
              <View style={styles.statusHeader}>
                <Text style={[styles.statusBadgeText, isActive ? styles.textEmerald : styles.textAmber]}>
                  {isActive ? 'ACTIVE' : 'LOCKED • FREE TIER'}
                </Text>
                {isActive && localSub?.daysRemaining > 0 ? (
                  <Text style={styles.daysText}>
                    {localSub.daysRemaining} {localSub.daysRemaining === 1 ? 'day' : 'days'} left
                  </Text>
                ) : null}
              </View>
              <Text style={styles.statusTitle}>{planLabel}</Text>
              {isActive && localSub?.expiresAt ? (
                <View style={styles.expiryRow}>
                  <Calendar size={12} color={isGlass ? '#475569' : '#94a3b8'} />
                  <Text style={styles.expiryText}>
                    Valid until {formatExpiry(localSub.expiresAt)}
                  </Text>
                </View>
              ) : (
                <Text style={styles.expiryText}>
                  Only 1 free quiz is unlocked. All other quizzes, sets & topics are locked.
                </Text>
              )}
            </View>

            {/* Available Plans (Promo Code Activation Only) */}
            <Text style={styles.sectionHeading}>AVAILABLE PLANS</Text>
            <View style={styles.plansRow}>
              <View style={styles.planCard}>
                <Text style={styles.planDuration}>3 Months</Text>
                <Text style={styles.planSub}>Full Access • 90 Days</Text>
                <View style={styles.planTag}>
                  <Ticket size={11} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
                  <Text style={styles.planTagText}>Promo Code</Text>
                </View>
              </View>

              <View style={[styles.planCard, styles.planCardHighlight]}>
                <View style={styles.bestBadge}>
                  <Sparkles size={10} color="#ffffff" />
                  <Text style={styles.bestBadgeText}>BEST VALUE</Text>
                </View>
                <Text style={styles.planDuration}>6 Months</Text>
                <Text style={styles.planSub}>Full Access • 180 Days</Text>
                <View style={[styles.planTag, styles.planTagHighlight]}>
                  <Ticket size={11} color="#f59e0b" />
                  <Text style={[styles.planTagText, { color: isGlass ? '#b45309' : '#fcd34d' }]}>
                    Promo Code
                  </Text>
                </View>
              </View>
            </View>

            {/* Promo Code Redemption Input */}
            <Text style={styles.sectionHeading}>
              {isActive ? 'EXTEND WITH PROMO CODE' : 'ACTIVATE WITH PROMO CODE'}
            </Text>
            <View style={styles.inputWrap}>
              <Ticket size={16} color={isGlass ? '#64748b' : '#94a3b8'} />
              <TextInput
                style={styles.input}
                placeholder="Enter promo code (e.g. QZY6M-XXXX-XXXX)"
                placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                value={promoCode}
                onChangeText={(txt) => {
                  setPromoCode(txt.toUpperCase());
                  if (errorMsg) setErrorMsg('');
                }}
                autoCapitalize="characters"
                autoCorrect={false}
              />
            </View>

            {errorMsg ? (
              <Text style={styles.errorText}>{errorMsg}</Text>
            ) : null}

            {successMsg ? (
              <View style={styles.successBox}>
                <CheckCircle2 size={15} color="#10b981" />
                <Text style={styles.successText}>{successMsg}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.redeemBtn, submitting && { opacity: 0.7 }]}
              onPress={handleRedeem}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.redeemBtnText}>
                  {isActive ? 'Apply Promo Code & Extend' : 'Activate Subscription'}
                </Text>
              )}
            </TouchableOpacity>

            <Text style={styles.noteText}>
              Subscriptions are currently activated exclusively via official promo codes and verified securely on the server.
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (isGlass) => StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: isGlass ? 'rgba(15, 23, 42, 0.42)' : 'rgba(2, 6, 23, 0.78)',
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    backgroundColor: isGlass ? '#ffffff' : '#0d1322',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 20,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.12)',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: isGlass ? '#cbd5e1' : '#334155',
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isGlass ? 'rgba(79, 70, 229, 0.1)' : 'rgba(129, 140, 248, 0.16)',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: isGlass ? '#0f172a' : '#f8fafc',
  },
  subtitle: {
    fontSize: 12,
    color: isGlass ? '#64748b' : '#94a3b8',
    marginTop: 4,
    lineHeight: 16.5,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isGlass ? '#f1f5f9' : '#161f32',
    borderWidth: 1,
    borderColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.1)',
  },
  statusCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
  },
  statusCardActive: {
    backgroundColor: isGlass ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.12)',
    borderColor: isGlass ? 'rgba(16, 185, 129, 0.3)' : 'rgba(16, 185, 129, 0.35)',
  },
  statusCardFree: {
    backgroundColor: isGlass ? 'rgba(245, 158, 11, 0.08)' : 'rgba(245, 158, 11, 0.12)',
    borderColor: isGlass ? 'rgba(245, 158, 11, 0.32)' : 'rgba(245, 158, 11, 0.35)',
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  textEmerald: {
    color: '#059669',
  },
  textAmber: {
    color: isGlass ? '#b45309' : '#fbbf24',
  },
  daysText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: isGlass ? '#0f172a' : '#f8fafc',
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  expiryText: {
    fontSize: 12,
    color: isGlass ? '#475569' : '#cbd5e1',
    marginTop: 3,
  },
  sectionHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: isGlass ? '#64748b' : '#94a3b8',
    marginBottom: 8,
  },
  plansRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  planCard: {
    flex: 1,
    backgroundColor: isGlass ? '#f8fafc' : '#161f32',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: isGlass ? '#e2e8f0' : 'rgba(255, 255, 255, 0.1)',
  },
  planCardHighlight: {
    borderColor: isGlass ? '#f59e0b' : 'rgba(245, 158, 11, 0.5)',
    backgroundColor: isGlass ? 'rgba(254, 243, 199, 0.4)' : 'rgba(245, 158, 11, 0.08)',
  },
  bestBadge: {
    position: 'absolute',
    top: -9,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  bestBadgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.4,
  },
  planDuration: {
    fontSize: 16,
    fontWeight: '800',
    color: isGlass ? '#0f172a' : '#f8fafc',
  },
  planSub: {
    fontSize: 11,
    color: isGlass ? '#64748b' : '#94a3b8',
    marginTop: 2,
    marginBottom: 9,
  },
  planTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: isGlass ? 'rgba(79, 70, 229, 0.1)' : 'rgba(129, 140, 248, 0.16)',
  },
  planTagHighlight: {
    backgroundColor: isGlass ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.2)',
  },
  planTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: isGlass ? '#4f46e5' : '#a5b4fc',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: isGlass ? '#f1f5f9' : '#161f32',
    borderWidth: 1,
    borderColor: isGlass ? '#cbd5e1' : 'rgba(255, 255, 255, 0.14)',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: isGlass ? '#0f172a' : '#f8fafc',
    padding: 0,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ef4444',
    marginTop: 8,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  successText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  redeemBtn: {
    backgroundColor: isGlass ? '#4f46e5' : '#6366f1',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 14,
  },
  redeemBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.2,
  },
  noteText: {
    fontSize: 11,
    color: isGlass ? '#64748b' : '#94a3b8',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 15.5,
  },
});
