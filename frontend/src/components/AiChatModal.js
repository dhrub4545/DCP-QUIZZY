import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  X,
  Zap,
  Lightbulb,
  HelpCircle,
  Brain,
  Image as ImageIcon,
  Camera,
  RotateCcw,
  ChevronDown,
  AlertCircle,
  BookOpen,
  Plus,
  ArrowUp,
} from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { sendAiChatApi } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import MarkdownRenderer from './MarkdownRenderer';

const THINKING_PHRASES = [
  'Analyzing question...',
  'Connecting key concepts...',
  'Crafting clear explanation...',
];

function formatMessageTime(ts) {
  try {
    return new Date(ts || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * GPU-accelerated iridescent liquid-glass ring emblem (pure RN Animated Views — ZERO SVG overhead).
 * Uses asymmetric rounded-oval border rings with pastel pink/cyan/lavender/pearl sides
 * hardware-composited at locked 60/120fps on Android & iOS.
 */
const AnimatedTutorOrb = React.memo(function AnimatedTutorOrb({ size = 64, isGlass = false, active = false }) {
  const rot1 = useRef(new Animated.Value(0)).current;
  const rot2 = useRef(new Animated.Value(0)).current;
  const rot3 = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const spinLoop = (anim, duration) =>
      Animated.loop(
        Animated.timing(anim, {
          toValue: 1,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );

    const s1 = spinLoop(rot1, active ? 1800 : 3400);
    const s2 = spinLoop(rot2, active ? 2300 : 4400);
    const s3 = spinLoop(rot3, active ? 1500 : 2900);

    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: active ? 1.07 : 1.03,
          duration: active ? 800 : 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: active ? 0.96 : 0.985,
          duration: active ? 800 : 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    s1.start();
    s2.start();
    s3.start();
    breatheLoop.start();

    return () => {
      s1.stop();
      s2.stop();
      s3.stop();
      breatheLoop.stop();
    };
  }, [active, rot1, rot2, rot3, breathe]);

  const cw1 = rot1.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const ccw2 = rot2.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const cw3 = rot3.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const isHero = size >= 50;
  const isMini = size <= 30;
  const stroke = isHero ? 6.5 : size >= 32 ? 3.4 : 2.5;
  const box = size;

  const ringBase = {
    position: 'absolute',
    width: box,
    height: box,
    backgroundColor: 'transparent',
  };

  return (
    <Animated.View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={{
        width: box + (isHero ? 12 : 4),
        height: box + (isHero ? 12 : 4),
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: breathe }],
      }}
    >
      {/* Layer 1: Cyan / Sky Blue organic liquid ribbon (CW) */}
      <Animated.View
        renderToHardwareTextureAndroid
        style={[
          ringBase,
          {
            borderWidth: stroke,
            borderTopColor: 'rgba(56, 189, 248, 0.95)',
            borderRightColor: 'rgba(96, 165, 250, 0.72)',
            borderBottomColor: 'rgba(129, 140, 248, 0.92)',
            borderLeftColor: 'rgba(34, 211, 238, 0.65)',
            borderTopLeftRadius: box * 0.44,
            borderTopRightRadius: box * 0.56,
            borderBottomRightRadius: box * 0.46,
            borderBottomLeftRadius: box * 0.54,
            transform: [{ rotate: cw1 }],
          },
        ]}
      />

      {/* Layer 2: Pastel Pink / Lavender counter-rotating liquid ribbon (CCW) */}
      <Animated.View
        renderToHardwareTextureAndroid
        style={[
          ringBase,
          {
            width: box * 0.96,
            height: box * 0.96,
            borderWidth: stroke * 0.9,
            borderTopColor: 'rgba(244, 114, 182, 0.92)',
            borderRightColor: 'rgba(240, 171, 252, 0.8)',
            borderBottomColor: 'rgba(192, 132, 252, 0.88)',
            borderLeftColor: 'rgba(249, 168, 212, 0.7)',
            borderTopLeftRadius: box * 0.55,
            borderTopRightRadius: box * 0.44,
            borderBottomRightRadius: box * 0.54,
            borderBottomLeftRadius: box * 0.42,
            transform: [{ rotate: ccw2 }],
          },
        ]}
      />

      {/* Layer 3: Glossy pearl specular rim (Hero & Header only for max smoothness in long threads) */}
      {!isMini && (
        <Animated.View
          renderToHardwareTextureAndroid
          style={[
            ringBase,
            {
              width: box * 0.92,
              height: box * 0.92,
              borderWidth: isHero ? 2.4 : 1.4,
              borderTopColor: isGlass ? 'rgba(255, 255, 255, 0.95)' : 'rgba(224, 242, 254, 0.78)',
              borderRightColor: 'rgba(186, 230, 253, 0.3)',
              borderBottomColor: isGlass ? 'rgba(250, 232, 255, 0.9)' : 'rgba(245, 208, 254, 0.68)',
              borderLeftColor: 'rgba(255, 255, 255, 0.2)',
              borderTopLeftRadius: box * 0.48,
              borderTopRightRadius: box * 0.42,
              borderBottomRightRadius: box * 0.52,
              borderBottomLeftRadius: box * 0.45,
              transform: [{ rotate: cw3 }],
            },
          ]}
        />
      )}

      {/* Soft outer aurora halo (Hero only) */}
      {isHero && (
        <Animated.View
          renderToHardwareTextureAndroid
          style={[
            ringBase,
            {
              width: box + 10,
              height: box + 10,
              borderWidth: 6,
              borderTopColor: 'rgba(56, 189, 248, 0.18)',
              borderRightColor: 'rgba(244, 114, 182, 0.18)',
              borderBottomColor: 'rgba(167, 139, 250, 0.2)',
              borderLeftColor: 'rgba(96, 165, 250, 0.18)',
              borderTopLeftRadius: (box + 10) * 0.48,
              borderTopRightRadius: (box + 10) * 0.54,
              borderBottomRightRadius: (box + 10) * 0.46,
              borderBottomLeftRadius: (box + 10) * 0.52,
              transform: [{ rotate: cw1 }],
            },
          ]}
        />
      )}
    </Animated.View>
  );
});

/**
 * Animated 3-dot bouncing thinking indicator with rotating status text.
 */
function AnimatedThinkingBubble({ isGlass }) {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;
  const [phraseIdx, setPhraseIdx] = useState(0);

  useEffect(() => {
    const createDotAnim = (val, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: -5,
            duration: 300,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 300,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, 360 - delay)),
        ])
      );

    const a1 = createDotAnim(dot1, 0);
    const a2 = createDotAnim(dot2, 120);
    const a3 = createDotAnim(dot3, 240);
    a1.start();
    a2.start();
    a3.start();

    const phraseTimer = setInterval(() => {
      setPhraseIdx((prev) => (prev + 1) % THINKING_PHRASES.length);
    }, 2400);

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
      clearInterval(phraseTimer);
    };
  }, [dot1, dot2, dot3]);

  const dotColor = isGlass ? '#4f46e5' : '#818cf8';

  return (
    <View style={styles.loadingRow}>
      <View style={styles.aiOrbMiniWrap}>
        <AnimatedTutorOrb size={26} isGlass={isGlass} active />
      </View>
      <View style={[styles.thinkingPill, isGlass && styles.thinkingPillGlass]}>
        <View style={styles.dotsWrap}>
          {[dot1, dot2, dot3].map((anim, i) => (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                { backgroundColor: dotColor, transform: [{ translateY: anim }] },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.typingText, isGlass && { color: '#4338ca' }]}>
          {THINKING_PHRASES[phraseIdx]}
        </Text>
      </View>
    </View>
  );
}

/**
 * Smooth entrance wrapper for chat bubbles.
 */
function AnimatedMessageEntry({ children, isUser }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        speed: 18,
        bounciness: 5,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, translateY]);

  return (
    <Animated.View
      style={[
        styles.messageRow,
        isUser ? styles.userRow : styles.aiRow,
        { opacity, transform: [{ translateY }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Staggered animated quick-starter card shown in the hero welcome canvas.
 */
function AnimatedSuggestionCard({ item, index, isGlass, disabled, onPress }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;
  const { Icon, title, subtitle, lightTint, darkTint, lightColor, darkColor } = item;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          speed: 14,
          bounciness: 6,
          useNativeDriver: true,
        }),
      ]).start();
    }, 100 + index * 70);

    return () => clearTimeout(timer);
  }, [index, opacity, translateY]);

  const accent = isGlass ? lightColor : darkColor;
  const tint = isGlass ? lightTint : darkTint;

  return (
    <Animated.View
      style={[
        styles.suggestionCardOuter,
        { opacity, transform: [{ translateY }] },
      ]}
    >
      <TouchableOpacity
        style={[styles.suggestionCard, isGlass && styles.suggestionCardGlass]}
        activeOpacity={0.78}
        disabled={disabled}
        onPress={onPress}
      >
        <View style={[styles.suggestionIconBox, { backgroundColor: tint }]}>
          <Icon size={17} color={accent} strokeWidth={2.2} />
        </View>
        <Text style={[styles.suggestionTitle, isGlass && { color: '#0f172a' }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.suggestionSub, isGlass && { color: '#64748b' }]} numberOfLines={2}>
          {subtitle}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function AiChatModal({ visible, questionContext, onClose }) {
  const { isGlass } = useTheme();
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);

  const scrollViewRef = useRef(null);
  const chevronAnim = useRef(new Animated.Value(0)).current;
  const plusRotateAnim = useRef(new Animated.Value(0)).current;
  const attachTrayAnim = useRef(new Animated.Value(0)).current;
  const heroFade = useRef(new Animated.Value(0)).current;
  const sendScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (visible && questionContext) {
      setMessages([]);
      setInputText('');
      setSelectedImage(null);
      setContextExpanded(false);
      setAttachMenuOpen(false);
      chevronAnim.setValue(0);
      plusRotateAnim.setValue(0);
      attachTrayAnim.setValue(0);
      heroFade.setValue(0);
      Animated.timing(heroFade, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [visible, questionContext, chevronAnim, plusRotateAnim, attachTrayAnim, heroFade]);

  useEffect(() => {
    Animated.timing(chevronAnim, {
      toValue: contextExpanded ? 1 : 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [contextExpanded, chevronAnim]);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(plusRotateAnim, {
        toValue: attachMenuOpen ? 1 : 0,
        speed: 20,
        bounciness: 6,
        useNativeDriver: true,
      }),
      Animated.timing(attachTrayAnim, {
        toValue: attachMenuOpen ? 1 : 0,
        duration: 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [attachMenuOpen, plusRotateAnim, attachTrayAnim]);

  const canSend = (Boolean(inputText.trim()) || Boolean(selectedImage)) && !loading;

  useEffect(() => {
    Animated.spring(sendScale, {
      toValue: canSend ? 1 : 0.92,
      speed: 22,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  }, [canSend, sendScale]);

  const handleResetChat = () => {
    if (loading || messages.length === 0) return;
    Alert.alert('New Conversation', 'Clear current messages and start fresh?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          setMessages([]);
          setInputText('');
          setSelectedImage(null);
          setAttachMenuOpen(false);
        },
      },
    ]);
  };

  const handlePickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Please grant photo library access to attach images.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const base64Data = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null;
        setSelectedImage({
          uri: asset.uri,
          base64: base64Data,
        });
      }
    } catch (err) {
      console.error('Error picking image:', err);
    }
  };

  const handleCameraCapture = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Please grant camera access to capture a photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const base64Data = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null;
        setSelectedImage({
          uri: asset.uri,
          base64: base64Data,
        });
      }
    } catch (err) {
      console.error('Error capturing camera photo:', err);
    }
  };

  const handleSendMessage = async (textToSend, retryPayload = null) => {
    const messageText = retryPayload ? retryPayload.text : (textToSend || inputText);
    const imageToAttach = retryPayload ? retryPayload.image : selectedImage;

    if ((!messageText || !messageText.trim()) && !imageToAttach) return;
    if (loading) return;

    setAttachMenuOpen(false);

    const cleanPrompt = messageText
      ? messageText.trim()
      : 'Please analyze this attached photo/diagram in detail.';

    let updatedMessages = messages;
    if (!retryPayload) {
      const userMsg = {
        id: `user_${Date.now()}`,
        sender: 'user',
        timestamp: Date.now(),
        text: messageText ? messageText.trim() : (imageToAttach ? 'Attached photo for analysis' : ''),
        imageUri: imageToAttach?.uri || null,
      };
      updatedMessages = [...messages, userMsg];
      setMessages(updatedMessages);
      setInputText('');
      setSelectedImage(null);
    } else {
      updatedMessages = messages.filter((m) => m.id !== retryPayload.errorId);
      setMessages(updatedMessages);
    }

    setLoading(true);

    try {
      const response = await sendAiChatApi({
        questionContext,
        chatHistory: updatedMessages
          .filter((m) => !m.isError)
          .map((m) => ({ sender: m.sender, text: m.text })),
        userMessage: cleanPrompt,
        imageBase64: imageToAttach?.base64 || null,
      });

      if (response && response.reply) {
        const aiMsg = {
          id: `ai_${Date.now()}`,
          sender: 'ai',
          timestamp: Date.now(),
          text: response.reply,
        };
        setMessages((prev) => [...prev, aiMsg]);
      }
    } catch (err) {
      console.error('AI Tutor Error:', err);
      const errId = `err_${Date.now()}`;
      const errorMsg = {
        id: errId,
        sender: 'ai',
        timestamp: Date.now(),
        isError: true,
        text: err.response?.data?.message || err.message || 'Failed to reach AI service. Please try again.',
        retryPayload: {
          errorId: errId,
          text: messageText ? messageText.trim() : '',
          image: imageToAttach || null,
        },
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const suggestionCards = [
    {
      title: 'Why is it right?',
      subtitle: `Break down Option ${questionContext?.correctAnswerLetter || 'A'} clearly`,
      label: 'Why is it right?',
      Icon: Lightbulb,
      lightColor: '#059669',
      darkColor: '#34d399',
      lightTint: '#ecfdf5',
      darkTint: 'rgba(16, 185, 129, 0.16)',
      text: `Explain why Option ${questionContext?.correctAnswerLetter || 'A'} is the correct answer in detail.`,
    },
    {
      title: 'Rule out others',
      subtitle: 'See why each distractor fails',
      label: 'Rule out others',
      Icon: HelpCircle,
      lightColor: '#e11d48',
      darkColor: '#fb7185',
      lightTint: '#fff1f2',
      darkTint: 'rgba(244, 63, 94, 0.16)',
      text: 'Explain step-by-step why the other distractor options are incorrect.',
    },
    {
      title: 'Memory trick',
      subtitle: 'Get a quick exam mnemonic',
      label: 'Memory trick',
      Icon: Brain,
      lightColor: '#7c3aed',
      darkColor: '#c084fc',
      lightTint: '#f5f3ff',
      darkTint: 'rgba(168, 85, 247, 0.16)',
      text: 'Provide a clever memory mnemonic to help me remember this concept easily.',
    },
    {
      title: 'Explain simply',
      subtitle: 'Easy intuition, zero jargon',
      label: 'Explain simply',
      Icon: Zap,
      lightColor: '#2563eb',
      darkColor: '#60a5fa',
      lightTint: '#eff6ff',
      darkTint: 'rgba(59, 130, 246, 0.16)',
      text: 'Explain this concept in simple terms so it is super easy to remember.',
    },
  ];

  if (!visible || !questionContext) return null;

  const optionLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const chevronRotate = chevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });
  const plusRotate = plusRotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });
  const attachTranslateY = attachTrayAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });

  const hasConversation = messages.length > 0;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safeContainer, isGlass && styles.safeContainerGlass]}
        edges={['top', 'bottom']}
      >
        <KeyboardAvoidingView
          style={[styles.container, isGlass && styles.containerGlass]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* Minimal, Airy Header */}
          <View style={[styles.header, isGlass && styles.headerGlass]}>
            <View style={styles.headerLeft}>
              <AnimatedTutorOrb size={34} isGlass={isGlass} active={loading} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={styles.titleRow}>
                  <Text style={[styles.headerTitle, isGlass && { color: '#0f172a' }]}>
                    AI Tutor
                  </Text>
                  <View style={[styles.statusPill, isGlass && styles.statusPillGlass]}>
                    <View style={[styles.statusDot, loading && { backgroundColor: '#6366f1' }]} />
                    <Text style={[styles.statusText, isGlass && { color: loading ? '#4f46e5' : '#059669' }]}>
                      {loading ? 'Typing' : 'Online'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.headerSub, isGlass && { color: '#64748b' }]} numberOfLines={1}>
                  Ask follow-ups or snap a diagram
                </Text>
              </View>
            </View>

            <View style={styles.headerActions}>
              {hasConversation && (
                <TouchableOpacity
                  style={[styles.headerIconBtn, isGlass && styles.headerIconBtnGlass]}
                  onPress={handleResetChat}
                  disabled={loading}
                  activeOpacity={0.7}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <RotateCcw size={16} color={isGlass ? '#475569' : '#94a3b8'} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.headerIconBtn, isGlass && styles.headerIconBtnGlass]}
                onPress={onClose}
                activeOpacity={0.7}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <X size={18} color={isGlass ? '#0f172a' : '#cbd5e1'} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Compact Collapsible Question Context Card */}
          <TouchableOpacity
            style={[styles.contextCard, isGlass && styles.contextCardGlass]}
            activeOpacity={0.82}
            onPress={() => setContextExpanded((prev) => !prev)}
          >
            <View style={styles.contextTopRow}>
              <View style={[styles.contextPill, isGlass && styles.contextPillGlass]}>
                <BookOpen size={11.5} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
                <Text style={[styles.contextPillText, isGlass && { color: '#4f46e5' }]}>
                  Question
                </Text>
              </View>
              <View style={[styles.ansPill, isGlass && styles.ansPillGlass]}>
                <Text style={[styles.ansPillText, isGlass && { color: '#059669' }]}>
                  Ans {questionContext.correctAnswerLetter || 'A'}
                </Text>
              </View>
              <View style={{ flex: 1 }} />
              <Text style={[styles.peekHint, isGlass && { color: '#64748b' }]}>
                {contextExpanded ? 'Hide' : 'View'}
              </Text>
              <Animated.View style={{ transform: [{ rotate: chevronRotate }], marginLeft: 2 }}>
                <ChevronDown size={15} color={isGlass ? '#64748b' : '#94a3b8'} />
              </Animated.View>
            </View>

            <Text
              style={[styles.contextQuestionText, isGlass && { color: '#1e293b' }]}
              numberOfLines={contextExpanded ? undefined : 1}
            >
              {questionContext.questionText}
            </Text>

            {contextExpanded && Array.isArray(questionContext.options) && questionContext.options.length > 0 && (
              <View style={[styles.contextOptionsWrap, isGlass && { borderTopColor: '#e2e8f0' }]}>
                {questionContext.options.map((opt, idx) => {
                  const letter = optionLetters[idx] || String(idx + 1);
                  const isCorrect =
                    String(questionContext.correctAnswerLetter || '').trim().toUpperCase() === letter;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.contextOptionChip,
                        isGlass && styles.contextOptionChipGlass,
                        isCorrect && (isGlass ? styles.contextOptionCorrectGlass : styles.contextOptionCorrect),
                      ]}
                    >
                      <Text
                        style={[
                          styles.contextOptionText,
                          isGlass && { color: '#334155' },
                          isCorrect && { color: isGlass ? '#065f46' : '#6ee7b7', fontWeight: '700' },
                        ]}
                      >
                        {letter}. {opt}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </TouchableOpacity>

          {/* Main Area: Hero Welcome Canvas OR Live Chat Thread */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.threadContainer}
            contentContainerStyle={hasConversation ? styles.threadContent : styles.welcomeScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => {
              if (hasConversation) {
                scrollViewRef.current?.scrollToEnd({ animated: true });
              }
            }}
          >
            {!hasConversation ? (
              <Animated.View style={[styles.welcomeContainer, { opacity: heroFade }]}>
                <View style={styles.heroOrbWrap}>
                  <AnimatedTutorOrb size={88} isGlass={isGlass} active={false} />
                </View>

                <Text style={[styles.heroTitle, isGlass && { color: '#0f172a' }]}>
                  Stuck on this question?
                </Text>
                <Text style={[styles.heroSubtitle, isGlass && { color: '#64748b' }]}>
                  Get instant step-by-step clarity, memory tricks, or attach a diagram to discuss.
                </Text>

                {/* 2x2 Client-Friendly Shortcut Cards */}
                <View style={styles.suggestionsGrid}>
                  {suggestionCards.map((item, idx) => (
                    <AnimatedSuggestionCard
                      key={item.title}
                      item={item}
                      index={idx}
                      isGlass={isGlass}
                      disabled={loading}
                      onPress={() => handleSendMessage(item.text)}
                    />
                  ))}
                </View>
              </Animated.View>
            ) : (
              <>
                {messages.map((msg) => {
                  const isUser = msg.sender === 'user';

                  if (msg.isError) {
                    return (
                      <AnimatedMessageEntry key={msg.id} isUser={false}>
                        <View style={styles.errorAvatar}>
                          <AlertCircle size={14} color="#ef4444" />
                        </View>
                        <View style={[styles.errorBubble, isGlass && styles.errorBubbleGlass]}>
                          <Text style={[styles.errorBubbleTitle, isGlass && { color: '#991b1b' }]}>
                            Couldn&apos;t reach AI Tutor
                          </Text>
                          <Text style={[styles.errorBubbleText, isGlass && { color: '#b91c1c' }]}>
                            {msg.text}
                          </Text>
                          {msg.retryPayload && (
                            <TouchableOpacity
                              style={[styles.retryBtn, isGlass && styles.retryBtnGlass]}
                              onPress={() => handleSendMessage(null, msg.retryPayload)}
                              disabled={loading}
                              activeOpacity={0.75}
                            >
                              <RotateCcw size={12} color="#ef4444" style={{ marginRight: 5 }} />
                              <Text style={styles.retryBtnText}>Retry</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </AnimatedMessageEntry>
                    );
                  }

                  if (isUser) {
                    return (
                      <AnimatedMessageEntry key={msg.id} isUser>
                        <View style={[styles.userBubble, isGlass && styles.userBubbleGlass]}>
                          {msg.imageUri && (
                            <Image
                              source={{ uri: msg.imageUri }}
                              style={styles.bubbleAttachedImage}
                              resizeMode="cover"
                            />
                          )}
                          <Text style={styles.userText}>{msg.text}</Text>
                          <Text style={styles.userTimestamp}>
                            {formatMessageTime(msg.timestamp)}
                          </Text>
                        </View>
                      </AnimatedMessageEntry>
                    );
                  }

                  return (
                    <AnimatedMessageEntry key={msg.id} isUser={false}>
                      <View style={styles.aiOrbMiniWrap}>
                        <AnimatedTutorOrb size={26} isGlass={isGlass} active={false} />
                      </View>
                      <View style={[styles.aiEditorialCard, isGlass && styles.aiEditorialCardGlass]}>
                        <MarkdownRenderer content={msg.text} theme={isGlass ? 'light' : 'dark'} />
                        <Text style={[styles.aiTimestamp, isGlass && { color: '#94a3b8' }]}>
                          {formatMessageTime(msg.timestamp)}
                        </Text>
                      </View>
                    </AnimatedMessageEntry>
                  );
                })}

                {loading && <AnimatedThinkingBubble isGlass={isGlass} />}
              </>
            )}
          </ScrollView>

          {/* Compact Follow-up Chips (shown once conversation has started) */}
          {hasConversation && !loading && (
            <View style={[styles.followUpBar, isGlass && styles.followUpBarGlass]}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 12, gap: 7 }}
              >
                {suggestionCards.map(({ label, Icon, text, lightColor, darkColor }, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.followUpChip, isGlass && styles.followUpChipGlass]}
                    onPress={() => handleSendMessage(text)}
                    activeOpacity={0.75}
                  >
                    <Icon size={12.5} color={isGlass ? lightColor : darkColor} />
                    <Text style={[styles.followUpChipText, isGlass && { color: '#334155' }]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Attached Image Preview */}
          {selectedImage && (
            <View style={[styles.attachmentPreview, isGlass && styles.attachmentPreviewGlass]}>
              <Image source={{ uri: selectedImage.uri }} style={styles.attachmentThumb} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[styles.attachmentTitle, isGlass && { color: '#0f172a' }]}>
                  Photo ready to analyze
                </Text>
                <Text style={[styles.attachmentSub, isGlass && { color: '#64748b' }]}>
                  Add a question or tap send
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.removeAttachmentBtn, isGlass && styles.removeAttachmentBtnGlass]}
                onPress={() => setSelectedImage(null)}
              >
                <X size={14} color="#ef4444" />
              </TouchableOpacity>
            </View>
          )}

          {/* Animated Attachment Tray (opened via + button) */}
          {attachMenuOpen && (
            <Animated.View
              style={[
                styles.attachMenu,
                isGlass && styles.attachMenuGlass,
                {
                  opacity: attachTrayAnim,
                  transform: [{ translateY: attachTranslateY }],
                },
              ]}
            >
              <TouchableOpacity
                style={[styles.attachMenuItem, isGlass && styles.attachMenuItemGlass]}
                onPress={() => {
                  setAttachMenuOpen(false);
                  handlePickImage();
                }}
                activeOpacity={0.78}
              >
                <View style={[styles.attachMenuIcon, isGlass && styles.attachMenuIconGlass]}>
                  <ImageIcon size={16} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
                </View>
                <Text style={[styles.attachMenuText, isGlass && { color: '#0f172a' }]}>
                  Upload Photo
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.attachMenuItem, isGlass && styles.attachMenuItemGlass]}
                onPress={() => {
                  setAttachMenuOpen(false);
                  handleCameraCapture();
                }}
                activeOpacity={0.78}
              >
                <View style={[styles.attachMenuIcon, isGlass && styles.attachMenuIconGlass]}>
                  <Camera size={16} color={isGlass ? '#4f46e5' : '#a5b4fc'} />
                </View>
                <Text style={[styles.attachMenuText, isGlass && { color: '#0f172a' }]}>
                  Take Photo
                </Text>
              </TouchableOpacity>
            </Animated.View>
          )}

          {/* Floating Pill Input Composer */}
          <View style={[styles.composerOuter, isGlass && styles.composerOuterGlass]}>
            <View style={[styles.composerPill, isGlass && styles.composerPillGlass]}>
              <TouchableOpacity
                style={[
                  styles.plusBtn,
                  attachMenuOpen && (isGlass ? styles.plusBtnActiveGlass : styles.plusBtnActive),
                ]}
                onPress={() => setAttachMenuOpen((prev) => !prev)}
                disabled={loading}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Animated.View style={{ transform: [{ rotate: plusRotate }] }}>
                  <Plus size={22} color={isGlass ? '#334155' : '#e2e8f0'} />
                </Animated.View>
              </TouchableOpacity>

              <TextInput
                style={[styles.textInput, isGlass && styles.textInputGlass]}
                placeholder="Ask AI Tutor"
                placeholderTextColor={isGlass ? '#94a3b8' : '#7c8492'}
                value={inputText}
                onChangeText={setInputText}
                onFocus={() => setAttachMenuOpen(false)}
                multiline
                maxLength={1500}
              />

              <Animated.View style={{ transform: [{ scale: sendScale }] }}>
                <TouchableOpacity
                  style={[
                    styles.sendBtn,
                    isGlass && styles.sendBtnGlass,
                    !canSend && (isGlass ? styles.sendBtnDisabledGlass : styles.sendBtnDisabled),
                  ]}
                  onPress={() => handleSendMessage()}
                  disabled={!canSend}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <ArrowUp size={18} color="#ffffff" strokeWidth={2.6} />
                  )}
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#0b1120',
  },
  container: {
    flex: 1,
    backgroundColor: '#0b1120',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.14)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#f8fafc',
    letterSpacing: 0.1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    gap: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#34d399',
  },
  headerSub: {
    fontSize: 11.5,
    color: '#94a3b8',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginLeft: 8,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },

  // Question Context Card
  contextCard: {
    marginHorizontal: 12,
    marginTop: 10,
    marginBottom: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
  },
  contextTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  contextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  contextPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#a5b4fc',
  },
  ansPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ansPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#34d399',
  },
  peekHint: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94a3b8',
  },
  contextQuestionText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#e2e8f0',
    fontWeight: '500',
  },
  contextOptionsWrap: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.18)',
    gap: 5,
  },
  contextOptionChip: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
  },
  contextOptionCorrect: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  contextOptionText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#cbd5e1',
  },

  // Welcome Hero Canvas
  welcomeScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 20,
  },
  welcomeContainer: {
    alignItems: 'center',
  },
  heroOrbWrap: {
    marginBottom: 22,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#f8fafc',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  heroSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 300,
    marginBottom: 24,
  },
  suggestionsGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  suggestionCardOuter: {
    width: '48.2%',
  },
  suggestionCard: {
    backgroundColor: '#111827',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
    minHeight: 110,
  },
  suggestionIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  suggestionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#f8fafc',
    marginBottom: 3,
  },
  suggestionSub: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#94a3b8',
  },

  // Live Chat Thread
  threadContainer: {
    flex: 1,
  },
  threadContent: {
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 14,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  userRow: {
    justifyContent: 'flex-end',
  },
  aiRow: {
    justifyContent: 'flex-start',
  },
  aiOrbMiniWrap: {
    marginRight: 9,
    marginTop: 4,
  },
  userBubble: {
    maxWidth: '82%',
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 5,
  },
  userText: {
    fontSize: 14,
    color: '#ffffff',
    lineHeight: 20,
  },
  userTimestamp: {
    fontSize: 9.5,
    marginTop: 4,
    color: 'rgba(255, 255, 255, 0.72)',
    textAlign: 'right',
    fontWeight: '500',
  },
  aiEditorialCard: {
    flex: 1,
    backgroundColor: '#111827',
    borderRadius: 16,
    borderTopLeftRadius: 5,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.16)',
  },
  aiTimestamp: {
    fontSize: 9.5,
    marginTop: 6,
    color: '#64748b',
    fontWeight: '500',
  },

  // Error Bubble
  errorAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
    marginTop: 4,
  },
  errorBubble: {
    flex: 1,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 16,
    borderTopLeftRadius: 5,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  errorBubbleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fca5a5',
    marginBottom: 2,
  },
  errorBubbleText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#fecaca',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  retryBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ef4444',
  },

  // Thinking Indicator
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  thinkingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#111827',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.25)',
  },
  dotsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 14,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  typingText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#a5b4fc',
  },

  // Follow-up Chips
  followUpBar: {
    paddingVertical: 6,
    backgroundColor: '#0b1120',
  },
  followUpChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#111827',
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  followUpChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#cbd5e1',
  },

  // Image Attachment Preview & Tray
  bubbleAttachedImage: {
    width: 220,
    height: 150,
    borderRadius: 10,
    marginBottom: 8,
  },
  attachmentPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 4,
    backgroundColor: '#111827',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.35)',
  },
  attachmentThumb: {
    width: 42,
    height: 42,
    borderRadius: 8,
  },
  attachmentTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#f8fafc',
  },
  attachmentSub: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 1,
  },
  removeAttachmentBtn: {
    padding: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderRadius: 14,
  },
  attachMenu: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 2,
  },
  attachMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    gap: 8,
  },
  attachMenuIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  attachMenuText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#f1f5f9',
  },

  // Floating Pill Composer
  composerOuter: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: '#0b1120',
  },
  composerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1f2b',
    borderRadius: 28,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 5,
    minHeight: 52,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  plusBtnActive: {
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: '#f8fafc',
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxHeight: 110,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#3b82f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#334155',
    opacity: 0.55,
  },

  // Light / Glassmorphic Theme Overrides
  safeContainerGlass: {
    backgroundColor: '#ffffff',
  },
  containerGlass: {
    backgroundColor: '#f5f6fa',
  },
  headerGlass: {
    backgroundColor: '#ffffff',
    borderBottomColor: '#e2e8f0',
  },
  statusPillGlass: {
    backgroundColor: '#ecfdf5',
  },
  headerIconBtnGlass: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  contextCardGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  contextPillGlass: {
    backgroundColor: '#eef2ff',
  },
  ansPillGlass: {
    backgroundColor: '#ecfdf5',
  },
  contextOptionChipGlass: {
    backgroundColor: '#f8fafc',
  },
  contextOptionCorrectGlass: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  suggestionCardGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  userBubbleGlass: {
    backgroundColor: '#2563eb',
  },
  aiEditorialCardGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 1,
  },
  errorBubbleGlass: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  retryBtnGlass: {
    backgroundColor: '#fee2e2',
    borderColor: '#fca5a5',
  },
  thinkingPillGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#c7d2fe',
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  followUpBarGlass: {
    backgroundColor: '#f5f6fa',
  },
  followUpChipGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
  },
  attachmentPreviewGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#c7d2fe',
  },
  removeAttachmentBtnGlass: {
    backgroundColor: '#fef2f2',
  },
  attachMenuGlass: {
    backgroundColor: '#f5f6fa',
  },
  attachMenuItemGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
  },
  attachMenuIconGlass: {
    backgroundColor: '#eef2ff',
  },
  composerOuterGlass: {
    backgroundColor: '#f5f6fa',
  },
  composerPillGlass: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  plusBtnActiveGlass: {
    backgroundColor: '#eef2ff',
  },
  textInputGlass: {
    color: '#0f172a',
  },
  sendBtnGlass: {
    backgroundColor: '#2563eb',
  },
  sendBtnDisabledGlass: {
    backgroundColor: '#cbd5e1',
  },
});
