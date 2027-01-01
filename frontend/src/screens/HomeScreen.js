import React, { useState, useEffect, useCallback, memo, useMemo, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Sparkles,
  BookOpen,
  Plus,
  Clock,
  Award,
  Target,
  Zap,
  TrendingUp,
  ChevronRight,
  Lightbulb,
  X,
  SlidersHorizontal,
  Moon,
  Sun,
  CheckCircle2,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { fetchQuizzes, createQuizApi, fetchHistoryApi } from '../services/api';
import ManageQuizModal from '../components/ManageQuizModal';
import TestConfigModal from '../components/TestConfigModal';
import CustomQuizBuilderModal from '../components/CustomQuizBuilderModal';
import BottomTabBar from '../components/BottomTabBar';
import PageLoadingAnimation from '../components/PageLoadingAnimation';
import {
  getCachedQuizzes,
  setCachedQuizzes,
  getCachedHistory,
  setCachedHistory,
  setCachedUserProfile,
} from '../services/appStateCache';

const DISPLAY_FONT = Platform.select({
  ios: 'Avenir Next',
  android: 'sans-serif-condensed',
  default: 'sans-serif',
});

const HEADING_FONT = Platform.select({
  ios: 'Avenir Next',
  android: 'sans-serif-medium',
  default: 'sans-serif',
});

function HomeScreen({ navigation, route, onTabPress, isActiveTab, onReady, hideBottomBar = false }) {
  const { theme, isGlass, toggleTheme } = useTheme();
  const [quizzes, setQuizzes] = useState(getCachedQuizzes() || []);
  const [historyList, setHistoryList] = useState(getCachedHistory() || []);
  const [loading, setLoading] = useState(!getCachedQuizzes());
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('Home');

  // Subtle GPU-composited entrance animation (no blur lag or frame drops)
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    if (!loading) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [loading, fadeAnim, slideAnim]);

  useEffect(() => {
    if (route?.params?.user) {
      setCachedUserProfile(route?.params?.user);
    }
  }, [route?.params?.user]);

  // Create Quiz Modal State
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Manage Questions Modal State
  const [manageModalVisible, setManageModalVisible] = useState(false);
  const [activeQuizForManage, setActiveQuizForManage] = useState(null);

  // Test Config Modal State
  const [configModalVisible, setConfigModalVisible] = useState(false);
  const [selectedQuizForTest, setSelectedQuizForTest] = useState(null);

  // Custom Quiz Builder State
  const [customBuilderVisible, setCustomBuilderVisible] = useState(false);

  const handleStartCustomTest = (quiz, config) => {
    navigation.navigate('Test', {
      quiz,
      config,
    });
  };

  const loadDashboardData = async (showSpinner = false) => {
    try {
      if (showSpinner && !getCachedQuizzes()) {
        setLoading(true);
      }
      const [quizRes, historyRes] = await Promise.allSettled([
        fetchQuizzes(),
        fetchHistoryApi(),
      ]);

      if (quizRes.status === 'fulfilled' && quizRes.value?.quizzes) {
        setCachedQuizzes(quizRes.value.quizzes);
        setQuizzes(quizRes.value.quizzes);
      }
      if (historyRes.status === 'fulfilled' && historyRes.value?.history) {
        setCachedHistory(historyRes.value.history);
        setHistoryList(historyRes.value.history);
      }
    } catch (err) {
      console.warn('Error loading dashboard data:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      if (onReady) onReady();
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  useFocusEffect(
    useCallback(() => {
      setActiveTab('Home');
      const cachedQ = getCachedQuizzes();
      const cachedH = getCachedHistory();
      if (cachedQ) {
        setQuizzes(cachedQ);
        setLoading(false);
      }
      if (cachedH) {
        setHistoryList(cachedH);
      }
    }, [])
  );

  useEffect(() => {
    if (route.params?.openCreateModal) {
      setCreateModalVisible(true);
    }
  }, [route.params]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };

  const handleCreateQuiz = async () => {
    if (!newTitle.trim()) {
      Alert.alert('Validation Error', 'Please enter a Quiz Title.');
      return;
    }

    try {
      setCreating(true);
      const res = await createQuizApi({
        title: newTitle.trim(),
        subject: newSubject.trim() || 'General',
        description: newDescription.trim() || '',
      });

      if (res && res.quiz) {
        setCreateModalVisible(false);
        setNewTitle('');
        setNewSubject('');
        setNewDescription('');
        loadDashboardData();

        // Auto-open Manage Questions modal for newly created quiz
        setActiveQuizForManage(res.quiz);
        setManageModalVisible(true);
      }
    } catch (err) {
      Alert.alert(
        'Create Error',
        err.response?.data?.message || err.message || 'Failed to create quiz.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleTabPress = (tabName) => {
    setActiveTab(tabName);
    if (onTabPress) {
      onTabPress(tabName);
    } else {
      if (tabName === 'Quizzes') {
        navigation.navigate('Quizzes');
      } else if (tabName === 'Study') {
        navigation.navigate('Study');
      } else if (tabName === 'History') {
        navigation.navigate('History');
      } else if (tabName === 'Profile') {
        navigation.navigate('Profile', { user: route?.params?.user });
      }
    }
  };

  // Statistical Calculations (Memoized)
  const { totalQuizzes, totalQuestions, totalAttempts, averageAccuracy, totalCorrectCount } = useMemo(() => {
    const totalQ = quizzes.length;
    const totalQuestionsCount = quizzes.reduce(
      (sum, q) => sum + (q.questions?.length || q.questionCount || 0),
      0
    );
    const attempts = historyList.length;
    const avg =
      attempts > 0
        ? Math.round(
            historyList.reduce(
              (sum, item) => sum + (item.accuracyPercentage || 0),
              0
            ) / attempts
          )
        : 0;
    const correct = historyList.reduce(
      (sum, item) => sum + (item.correctCount || 0),
      0
    );
    return {
      totalQuizzes: totalQ,
      totalQuestions: totalQuestionsCount,
      totalAttempts: attempts,
      averageAccuracy: avg,
      totalCorrectCount: correct,
    };
  }, [quizzes, historyList]);

  const progressWidth = `${Math.min(Math.max(averageAccuracy, averageAccuracy > 0 ? 6 : 3), 100)}%`;

  return (
    <SafeAreaView
      edges={hideBottomBar ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
      style={[styles.container, isGlass ? styles.containerLight : styles.containerDark]}
    >
      {/* Ambient GPU-friendly backdrop glow orbs for translucent glass depth */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.ambientOrb, styles.orbTopRight, isGlass ? styles.orbIndigoLight : styles.orbIndigoDark]} />
        <View style={[styles.ambientOrb, styles.orbMidLeft, isGlass ? styles.orbCyanLight : styles.orbCyanDark]} />
        <View style={[styles.ambientOrb, styles.orbBottomRight, isGlass ? styles.orbEmeraldLight : styles.orbVioletDark]} />
      </View>

      {/* Frosted Glass Header Bar */}
      <View style={[styles.header, isGlass ? styles.headerLight : styles.headerDark]}>
        <View style={styles.headerBrandWrap}>
          <View style={styles.brandTitleRow}>
            <Text style={[styles.brandTitle, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
              QUIZZY
            </Text>
            <View style={[styles.aiPill, isGlass ? styles.aiPillLight : styles.aiPillDark]}>
              <Text style={[styles.aiPillText, isGlass ? styles.aiPillTextLight : styles.aiPillTextDark]}>
                AI Powered
              </Text>
            </View>
          </View>
          <Text style={[styles.brandSubtitle, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
            Custom Practice & Analytics
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.themeBtn, isGlass ? styles.themeBtnLight : styles.themeBtnDark]}
          onPress={toggleTheme}
          activeOpacity={0.75}
        >
          {isGlass ? (
            <>
              <Sun size={14} color="#4f46e5" />
              <Text style={styles.themeBtnTextLight}>Light</Text>
            </>
          ) : (
            <>
              <Moon size={14} color="#c4b5fd" />
              <Text style={styles.themeBtnTextDark}>Dark</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[isGlass ? '#4f46e5' : '#818cf8']}
            tintColor={isGlass ? '#4f46e5' : '#818cf8'}
          />
        }
      >
        {loading ? (
          <PageLoadingAnimation
            title="Loading Dashboard..."
            subtitle="Calculating accuracy, analytics & question banks..."
            icon={Sparkles}
          />
        ) : (
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
          >
            {/* Hero Frosted Glass Card: Overall Progress */}
            <View style={[styles.heroCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}>
              <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />

              <View style={styles.heroTopRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.heroLabel, isGlass ? styles.textAccentLight : styles.textAccentDark]}>
                    MASTERY OVERVIEW
                  </Text>
                  <Text style={[styles.heroTitle, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                    Overall Progress
                  </Text>
                  <Text style={[styles.heroSubtitle, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                    Target Accuracy & Score Rate
                  </Text>
                </View>

                <View style={[styles.heroScoreWrap, isGlass ? styles.heroScoreWrapLight : styles.heroScoreWrapDark]}>
                  <View style={styles.heroScoreRow}>
                    <TrendingUp size={13} color="#10b981" />
                    <Text style={[styles.heroScoreValue, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                      {averageAccuracy > 0 ? `${averageAccuracy}%` : '0%'}
                    </Text>
                  </View>
                  <Text style={[styles.heroScoreCaption, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                    Accuracy
                  </Text>
                </View>
              </View>

              {/* Capsule Glass Progress Track */}
              <View style={[styles.progressTrack, isGlass ? styles.progressTrackLight : styles.progressTrackDark]}>
                <View
                  style={[
                    styles.progressFill,
                    isGlass ? styles.progressFillLight : styles.progressFillDark,
                    { width: progressWidth },
                  ]}
                >
                  <View style={styles.progressGlint} />
                </View>
              </View>

              {/* Compact Frosted Sub-Stats Pills */}
              <View style={styles.heroStatsRow}>
                <View style={[styles.heroStatPill, isGlass ? styles.heroStatPillLight : styles.heroStatPillDark]}>
                  <CheckCircle2 size={13} color="#10b981" />
                  <Text style={[styles.heroStatValue, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                    {totalCorrectCount}
                  </Text>
                  <Text style={[styles.heroStatLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                    Correct
                  </Text>
                </View>

                <View style={[styles.heroStatPill, isGlass ? styles.heroStatPillLight : styles.heroStatPillDark]}>
                  <Target size={13} color={isGlass ? '#4f46e5' : '#818cf8'} />
                  <Text style={[styles.heroStatValue, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                    {totalAttempts}
                  </Text>
                  <Text style={[styles.heroStatLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                    Completed
                  </Text>
                </View>
              </View>
            </View>

            {/* Section: Performance Analytics */}
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionAccentBar, isGlass ? styles.sectionAccentBarLight : styles.sectionAccentBarDark]} />
              <Text style={[styles.sectionTitle, isGlass ? styles.sectionTitleLight : styles.sectionTitleDark]}>
                Performance Analytics
              </Text>
            </View>

            <View style={styles.statsGrid}>
              {/* Available Quizzes */}
              <View style={[styles.statCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}>
                <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
                <View style={[styles.statIconWrap, { backgroundColor: isGlass ? 'rgba(79, 70, 229, 0.11)' : 'rgba(99, 102, 241, 0.22)' }]}>
                  <BookOpen size={18} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
                </View>
                <Text style={[styles.statValue, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                  {totalQuizzes}
                </Text>
                <Text style={[styles.statLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                  Available Quizzes
                </Text>
              </View>

              {/* Question Bank */}
              <View style={[styles.statCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}>
                <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
                <View style={[styles.statIconWrap, { backgroundColor: isGlass ? 'rgba(124, 58, 237, 0.11)' : 'rgba(168, 85, 247, 0.22)' }]}>
                  <Zap size={18} color={isGlass ? '#7c3aed' : '#d8b4fe'} />
                </View>
                <Text style={[styles.statValue, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                  {totalQuestions}
                </Text>
                <Text style={[styles.statLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                  Question Bank
                </Text>
              </View>

              {/* Tests Taken */}
              <View style={[styles.statCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}>
                <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
                <View style={[styles.statIconWrap, { backgroundColor: isGlass ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.2)' }]}>
                  <Target size={18} color="#10b981" />
                </View>
                <Text style={[styles.statValue, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                  {totalAttempts}
                </Text>
                <Text style={[styles.statLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                  Tests Taken
                </Text>
              </View>

              {/* Avg Accuracy */}
              <View style={[styles.statCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}>
                <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
                <View style={[styles.statIconWrap, { backgroundColor: isGlass ? 'rgba(245, 158, 11, 0.13)' : 'rgba(245, 158, 11, 0.2)' }]}>
                  <Award size={18} color="#f59e0b" />
                </View>
                <Text style={[styles.statValue, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                  {averageAccuracy}%
                </Text>
                <Text style={[styles.statLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                  Avg Accuracy
                </Text>
              </View>
            </View>

            {/* Section: Quick Hub */}
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionAccentBar, isGlass ? styles.sectionAccentBarLight : styles.sectionAccentBarDark]} />
              <Text style={[styles.sectionTitle, isGlass ? styles.sectionTitleLight : styles.sectionTitleDark]}>
                Quick Hub
              </Text>
            </View>

            {/* Explore Quiz Directory */}
            <TouchableOpacity
              style={[styles.actionCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}
              onPress={() => navigation.navigate('Quizzes')}
              activeOpacity={0.78}
            >
              <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
              <View style={[styles.actionIconBox, { backgroundColor: isGlass ? 'rgba(79, 70, 229, 0.11)' : 'rgba(99, 102, 241, 0.22)' }]}>
                <BookOpen size={20} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={[styles.actionCardTitle, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                  Explore Quiz Directory
                </Text>
                <Text style={[styles.actionCardSub, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                  Browse {totalQuizzes} quizzes & practice MCQs
                </Text>
              </View>
              <View style={[styles.chevronPill, isGlass ? styles.chevronPillLight : styles.chevronPillDark]}>
                <ChevronRight size={15} color={isGlass ? '#4f46e5' : '#cbd5e1'} />
              </View>
            </TouchableOpacity>

            {/* Build Multi-Source Test */}
            <TouchableOpacity
              style={[styles.actionCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}
              onPress={() => setCustomBuilderVisible(true)}
              activeOpacity={0.78}
            >
              <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
              <View style={[styles.actionIconBox, { backgroundColor: isGlass ? 'rgba(124, 58, 237, 0.11)' : 'rgba(168, 85, 247, 0.22)' }]}>
                <SlidersHorizontal size={20} color={isGlass ? '#7c3aed' : '#d8b4fe'} />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={[styles.actionCardTitle, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                  Build Multi-Source Test
                </Text>
                <Text style={[styles.actionCardSub, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                  Mix 100 Qs from Medicine + 100 Qs from Pediatrics
                </Text>
              </View>
              <View style={[styles.chevronPill, isGlass ? styles.chevronPillLight : styles.chevronPillDark]}>
                <ChevronRight size={15} color={isGlass ? '#7c3aed' : '#cbd5e1'} />
              </View>
            </TouchableOpacity>

            {/* Create New Quiz */}
            <TouchableOpacity
              style={[styles.actionCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}
              onPress={() => setCreateModalVisible(true)}
              activeOpacity={0.78}
            >
              <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
              <View style={[styles.actionIconBox, { backgroundColor: isGlass ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.2)' }]}>
                <Plus size={21} color="#10b981" />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={[styles.actionCardTitle, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                  Create New Quiz
                </Text>
                <Text style={[styles.actionCardSub, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                  Add custom question bank & options
                </Text>
              </View>
              <View style={[styles.chevronPill, isGlass ? styles.chevronPillLight : styles.chevronPillDark]}>
                <ChevronRight size={15} color="#10b981" />
              </View>
            </TouchableOpacity>

            {/* Test Attempt History Card */}
            <View style={[styles.historyCard, isGlass ? styles.glassCardLight : styles.glassCardDark]}>
              <View pointerEvents="none" style={[styles.glassSheen, isGlass ? styles.glassSheenLight : styles.glassSheenDark]} />
              <View style={styles.historyCardHeader}>
                <View style={[styles.actionIconBox, { backgroundColor: isGlass ? 'rgba(14, 165, 233, 0.12)' : 'rgba(56, 189, 248, 0.2)' }]}>
                  <Clock size={20} color={isGlass ? '#0284c7' : '#7dd3fc'} />
                </View>
                <View style={styles.actionTextWrap}>
                  <Text style={[styles.actionCardTitle, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                    Test Attempt History
                  </Text>
                  <Text style={[styles.actionCardSub, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                    Review scorecards & analytics
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.historyActionBtn, isGlass ? styles.historyActionBtnLight : styles.historyActionBtnDark]}
                onPress={() => navigation.navigate('History')}
                activeOpacity={0.78}
              >
                <Text style={[styles.historyActionText, isGlass ? styles.historyActionTextLight : styles.historyActionTextDark]}>
                  Open Full Attempt History & Explanations
                </Text>
                <ChevronRight size={16} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
              </TouchableOpacity>
            </View>

            {/* Daily AI Study Tip Card */}
            <View style={[styles.tipCard, isGlass ? styles.tipCardLight : styles.tipCardDark]}>
              <View style={styles.tipHeaderRow}>
                <View style={[styles.tipIconWrap, { backgroundColor: isGlass ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.2)' }]}>
                  <Lightbulb size={15} color="#f59e0b" />
                </View>
                <Text style={[styles.tipTitle, isGlass ? styles.textAccentLight : styles.textAccentDark]}>
                  AI Learning Insight
                </Text>
              </View>
              <Text style={[styles.tipText, isGlass ? styles.tipTextLight : styles.tipTextDark]}>
                Active recall with spaced MCQ testing improves long-term clinical retention by up to 75%. Try configuring custom 25-question random tests daily!
              </Text>
            </View>
          </Animated.View>
        )}
      </ScrollView>

      {/* Fixed Bottom Navigation Footer Bar */}
      {!hideBottomBar && (
        <BottomTabBar
          activeTab={activeTab}
          onTabPress={handleTabPress}
        />
      )}

      {/* Modal: Create New Quiz */}
      <Modal
        visible={createModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={[styles.modalOverlay, isGlass ? styles.modalOverlayLight : styles.modalOverlayDark]}>
          <View style={[styles.modalCard, isGlass ? styles.modalCardLight : styles.modalCardDark]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isGlass ? styles.textPrimaryLight : styles.textPrimaryDark]}>
                Create New Quiz
              </Text>
              <TouchableOpacity
                style={[styles.modalCloseBtn, isGlass ? styles.chevronPillLight : styles.chevronPillDark]}
                onPress={() => setCreateModalVisible(false)}
              >
                <X size={17} color={isGlass ? '#475569' : '#cbd5e1'} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={[styles.formLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                Quiz Title *
              </Text>
              <TextInput
                style={[styles.formInput, isGlass ? styles.formInputLight : styles.formInputDark]}
                placeholder="e.g. Pediatrics Chapter 1 Test"
                placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                value={newTitle}
                onChangeText={setNewTitle}
              />

              <Text style={[styles.formLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                Subject / Category
              </Text>
              <TextInput
                style={[styles.formInput, isGlass ? styles.formInputLight : styles.formInputDark]}
                placeholder="e.g. Pediatrics, Pharmacology, Medical Exam..."
                placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                value={newSubject}
                onChangeText={setNewSubject}
              />

              <Text style={[styles.formLabel, isGlass ? styles.textMutedLight : styles.textMutedDark]}>
                Description (optional)
              </Text>
              <TextInput
                style={[
                  styles.formInput,
                  isGlass ? styles.formInputLight : styles.formInputDark,
                  { minHeight: 74, textAlignVertical: 'top', paddingTop: 12 },
                ]}
                placeholder="Brief description of topics covered in this quiz..."
                placeholderTextColor={isGlass ? '#94a3b8' : '#64748b'}
                value={newDescription}
                onChangeText={setNewDescription}
                multiline
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalCancelBtn, isGlass ? styles.modalCancelBtnLight : styles.modalCancelBtnDark]}
                  onPress={() => setCreateModalVisible(false)}
                >
                  <Text style={[styles.modalCancelText, isGlass ? styles.textPrimaryLight : styles.textMutedDark]}>
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalSubmitBtn, creating && { opacity: 0.7 }]}
                  onPress={handleCreateQuiz}
                  disabled={creating}
                >
                  {creating ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.modalSubmitText}>Create & Add Questions</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal: Manage Questions */}
      <ManageQuizModal
        visible={manageModalVisible}
        quiz={activeQuizForManage}
        onClose={() => setManageModalVisible(false)}
        onQuizUpdated={(updatedQuiz) => {
          setActiveQuizForManage(updatedQuiz);
          loadDashboardData();
        }}
      />

      {/* Modal: Test Configuration */}
      <TestConfigModal
        visible={configModalVisible}
        quiz={selectedQuizForTest}
        onClose={() => setConfigModalVisible(false)}
        onStartTest={(configuredQuestions, configOptions) => {
          setConfigModalVisible(false);
          navigation.navigate('Test', {
            quiz: selectedQuizForTest,
            questions: configuredQuestions,
            configOptions,
          });
        }}
      />

      {/* Modal: Custom Multi-Source Quiz Builder */}
      <CustomQuizBuilderModal
        visible={customBuilderVisible}
        onClose={() => setCustomBuilderVisible(false)}
        onStartTest={(generatedQuiz, config) => {
          setCustomBuilderVisible(false);
          loadDashboardData();
          navigation.navigate('Test', {
            quiz: generatedQuiz,
            questions: generatedQuiz.questions,
            configOptions: config,
          });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Base Containers
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  containerLight: {
    backgroundColor: '#f3f6fc',
  },
  containerDark: {
    backgroundColor: '#070b14',
  },

  // Soft Ambient Gradient Orbs (pure GPU layers for glass depth)
  ambientOrb: {
    position: 'absolute',
    borderRadius: 999,
  },
  orbTopRight: {
    width: 280,
    height: 280,
    top: -90,
    right: -85,
  },
  orbMidLeft: {
    width: 240,
    height: 240,
    top: '36%',
    left: -105,
  },
  orbBottomRight: {
    width: 260,
    height: 260,
    bottom: -70,
    right: -95,
  },
  orbIndigoLight: {
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
  },
  orbCyanLight: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  orbEmeraldLight: {
    backgroundColor: 'rgba(16, 185, 129, 0.11)',
  },
  orbIndigoDark: {
    backgroundColor: 'rgba(99, 102, 241, 0.22)',
  },
  orbCyanDark: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
  },
  orbVioletDark: {
    backgroundColor: 'rgba(168, 85, 247, 0.16)',
  },

  // Shared Frosted Glass Surfaces (elevation avoided on Android alpha views to prevent grey shadow bleed)
  glassCardLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    ...Platform.select({
      ios: {
        shadowColor: '#334155',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 16,
      },
      android: {
        elevation: 0,
        borderColor: 'rgba(203, 213, 225, 0.65)',
      },
    }),
    overflow: 'hidden',
  },
  glassCardDark: {
    backgroundColor: 'rgba(22, 31, 50, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 18,
      },
      android: {
        elevation: 0,
      },
    }),
    overflow: 'hidden',
  },
  glassSheen: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
  },
  glassSheenLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
  },
  glassSheenDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },

  // Color Tokens
  textPrimaryLight: {
    color: '#0f172a',
  },
  textPrimaryDark: {
    color: '#f8fafc',
  },
  textMutedLight: {
    color: '#64748b',
  },
  textMutedDark: {
    color: '#94a3b8',
  },
  textAccentLight: {
    color: '#4f46e5',
  },
  textAccentDark: {
    color: '#a5b4fc',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderBottomColor: 'rgba(226, 232, 240, 0.75)',
  },
  headerDark: {
    backgroundColor: 'rgba(13, 19, 34, 0.72)',
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  headerBrandWrap: {
    flex: 1,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: DISPLAY_FONT,
    letterSpacing: 1.5,
  },
  aiPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  aiPillLight: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderColor: 'rgba(99, 102, 241, 0.35)',
  },
  aiPillDark: {
    backgroundColor: 'rgba(129, 140, 248, 0.16)',
    borderColor: 'rgba(129, 140, 248, 0.42)',
  },
  aiPillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  aiPillTextLight: {
    color: '#4f46e5',
  },
  aiPillTextDark: {
    color: '#c7d2fe',
  },
  brandSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
    letterSpacing: 0.2,
  },

  // Theme Toggle Button
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  themeBtnLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderColor: 'rgba(99, 102, 241, 0.3)',
    ...Platform.select({
      ios: {
        shadowColor: '#4f46e5',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 0,
      },
    }),
  },
  themeBtnDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  themeBtnTextLight: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4f46e5',
  },
  themeBtnTextDark: {
    fontSize: 12,
    fontWeight: '700',
    color: '#e2e8f0',
  },

  // Scroll Area
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 32,
  },

  // Hero Overall Progress Card
  heroCard: {
    borderRadius: 24,
    padding: 18,
    marginBottom: 18,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 3,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: DISPLAY_FONT,
    letterSpacing: 0.35,
  },
  heroSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  heroScoreWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    minWidth: 84,
  },
  heroScoreWrapLight: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  heroScoreWrapDark: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  heroScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroScoreValue: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  heroScoreCaption: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  progressTrack: {
    height: 11,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    marginBottom: 14,
  },
  progressTrackLight: {
    backgroundColor: 'rgba(226, 232, 240, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  progressTrackDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    justifyContent: 'center',
  },
  progressFillLight: {
    backgroundColor: '#4f46e5',
  },
  progressFillDark: {
    backgroundColor: '#818cf8',
  },
  progressGlint: {
    position: 'absolute',
    top: 2,
    left: 6,
    right: 6,
    height: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  heroStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroStatPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  heroStatPillLight: {
    backgroundColor: 'rgba(248, 250, 252, 0.82)',
    borderColor: 'rgba(226, 232, 240, 0.8)',
  },
  heroStatPillDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroStatValue: {
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  heroStatLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },

  // Section Headers
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 11,
    paddingLeft: 4,
  },
  sectionAccentBar: {
    width: 3.5,
    height: 15,
    borderRadius: 2,
    marginRight: 8,
  },
  sectionAccentBarLight: {
    backgroundColor: '#4f46e5',
  },
  sectionAccentBarDark: {
    backgroundColor: '#818cf8',
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    fontFamily: DISPLAY_FONT,
    textTransform: 'uppercase',
    letterSpacing: 1.25,
  },
  sectionTitleLight: {
    color: '#334155',
  },
  sectionTitleDark: {
    color: '#cbd5e1',
  },

  // 2x2 Bento Stats Grid
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 18,
  },
  statCard: {
    width: '48.3%',
    borderRadius: 20,
    padding: 15,
  },
  statIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },

  // Quick Hub Action Cards
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 10,
  },
  actionIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextWrap: {
    flex: 1,
    marginLeft: 13,
    marginRight: 8,
  },
  actionCardTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    fontFamily: HEADING_FONT,
    letterSpacing: 0.15,
  },
  actionCardSub: {
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 15.5,
  },
  chevronPill: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  chevronPillLight: {
    backgroundColor: 'rgba(241, 245, 249, 0.9)',
    borderColor: 'rgba(226, 232, 240, 0.9)',
  },
  chevronPillDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },

  // History Card
  historyCard: {
    borderRadius: 20,
    padding: 14,
    marginBottom: 12,
  },
  historyCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  historyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  historyActionBtnLight: {
    backgroundColor: 'rgba(79, 70, 229, 0.07)',
    borderColor: 'rgba(79, 70, 229, 0.2)',
  },
  historyActionBtnDark: {
    backgroundColor: 'rgba(129, 140, 248, 0.12)',
    borderColor: 'rgba(129, 140, 248, 0.26)',
  },
  historyActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  historyActionTextLight: {
    color: '#4338ca',
  },
  historyActionTextDark: {
    color: '#c7d2fe',
  },

  // AI Learning Insight Card
  tipCard: {
    borderRadius: 20,
    padding: 15,
    marginTop: 2,
    marginBottom: 8,
    borderWidth: 1,
    borderLeftWidth: 3.5,
  },
  tipCardLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    borderColor: 'rgba(203, 213, 225, 0.65)',
    borderLeftColor: '#4f46e5',
  },
  tipCardDark: {
    backgroundColor: 'rgba(22, 31, 50, 0.78)',
    borderColor: 'rgba(255, 255, 255, 0.11)',
    borderLeftColor: '#818cf8',
  },
  tipHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  tipIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  tipText: {
    fontSize: 12,
    lineHeight: 18,
  },
  tipTextLight: {
    color: '#334155',
  },
  tipTextDark: {
    color: '#cbd5e1',
  },

  // Glassmorphic Create Quiz Modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modalOverlayLight: {
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  modalOverlayDark: {
    backgroundColor: 'rgba(2, 6, 23, 0.74)',
  },
  modalCard: {
    borderRadius: 26,
    padding: 20,
    maxHeight: '82%',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.24,
    shadowRadius: 30,
    elevation: 12,
  },
  modalCardLight: {
    backgroundColor: '#ffffff',
    borderColor: 'rgba(226, 232, 240, 0.9)',
  },
  modalCardDark: {
    backgroundColor: '#161f32',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: DISPLAY_FONT,
    letterSpacing: 0.3,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 8,
  },
  formInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13.5,
    marginBottom: 6,
  },
  formInputLight: {
    backgroundColor: 'rgba(241, 245, 249, 0.85)',
    borderColor: 'rgba(203, 213, 225, 0.75)',
    color: '#0f172a',
  },
  formInputDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    color: '#f8fafc',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  modalCancelBtnLight: {
    backgroundColor: 'rgba(241, 245, 249, 0.9)',
    borderColor: 'rgba(203, 213, 225, 0.8)',
  },
  modalCancelBtnDark: {
    backgroundColor: 'rgba(51, 65, 85, 0.55)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  modalCancelText: {
    fontWeight: '700',
    fontSize: 13,
  },
  modalSubmitBtn: {
    flex: 2,
    backgroundColor: '#4f46e5',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 4,
  },
  modalSubmitText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13.5,
  },
});

export default memo(HomeScreen);
