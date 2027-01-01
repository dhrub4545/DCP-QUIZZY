import React, { useState, useEffect } from 'react';
import { View, Text, Platform, StyleSheet, AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ScreenCapture from 'expo-screen-capture';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import UpdateModal from './src/components/UpdateModal';
import { checkForAppUpdate } from './src/services/otaUpdateService';
import { ensureDeviceId } from './src/utils/deviceId';
import { checkSessionApi, getAuthToken } from './src/services/api';

import LoginScreen from './src/screens/LoginScreen';
import MainScreen from './src/screens/MainScreen';
import TestScreen from './src/screens/TestScreen';
import ResultScreen from './src/screens/ResultScreen';

const Stack = createNativeStackNavigator();

class GlobalErrorBoundary extends React.Component {
  state = { hasError: false, error: null, errorInfo: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('GLOBAL_ERROR_BOUNDARY_CAUGHT:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaProvider>
          <View style={{ flex: 1, backgroundColor: '#450a0a', padding: 24, justifyContent: 'center' }}>
            <Text style={{ color: '#f87171', fontSize: 20, fontWeight: 'bold' }}>⚠️ Render Error Caught</Text>
            <Text style={{ color: '#ffffff', fontSize: 14, marginVertical: 12 }}>
              {String(this.state.error?.message || this.state.error)}
            </Text>
            <Text style={{ color: '#fca5a5', fontSize: 11 }}>
              {String(this.state.errorInfo?.componentStack || '')}
            </Text>
          </View>
        </SafeAreaProvider>
      );
    }
    return this.props.children;
  }
}

const customDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#070b14',
    card: '#0d1322',
    text: '#f8fafc',
    border: 'rgba(255, 255, 255, 0.1)',
    primary: '#818cf8',
  },
};

const customLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#f3f6fc',
    card: '#ffffff',
    text: '#0f172a',
    border: '#e2e8f0',
    primary: '#4f46e5',
  },
};

function AppNavigator() {
  const { isGlass } = useTheme();

  return (
    <NavigationContainer theme={isGlass ? customLightTheme : customDarkTheme}>
      <StatusBar style={isGlass ? 'dark' : 'light'} backgroundColor={isGlass ? '#f3f6fc' : '#070b14'} />
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: isGlass ? '#f3f6fc' : '#070b14' },
          animation: 'slide_from_right',
          freezeOnBlur: false,
        }}
      >
        <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade' }} />
        <Stack.Screen name="Main" component={MainScreen} options={{ animation: 'none' }} />
        <Stack.Screen name="Home" component={MainScreen} options={{ animation: 'none' }} />
        <Stack.Screen name="Quizzes" component={MainScreen} options={{ animation: 'none' }} />
        <Stack.Screen name="Study" component={MainScreen} options={{ animation: 'none' }} />
        <Stack.Screen name="History" component={MainScreen} options={{ animation: 'none' }} />
        <Stack.Screen name="Profile" component={MainScreen} options={{ animation: 'none' }} />
        <Stack.Screen name="Test" component={TestScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Result" component={ResultScreen} options={{ animation: 'slide_from_right' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function OtaUpdateController() {
  const [updateInfo, setUpdateInfo] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(async () => {
      try {
        const result = await checkForAppUpdate({ force: false });
        if (mounted && result && result.updateAvailable) {
          setUpdateInfo(result);
          setModalVisible(true);
        }
      } catch (err) {
        console.warn('Silent OTA update check skipped:', err?.message);
      }
    }, 2500);

    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, []);

  return (
    <UpdateModal
      visible={modalVisible}
      updateInfo={updateInfo}
      onClose={() => setModalVisible(false)}
    />
  );
}

function ScreenCaptureGuard() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    ScreenCapture.preventScreenCaptureAsync('quizzy-content-protection').catch((err) => {
      if (active) {
        console.warn('Screen capture protection unavailable:', err?.message);
      }
    });
    return () => {
      active = false;
      ScreenCapture.allowScreenCaptureAsync('quizzy-content-protection').catch(() => {});
    };
  }, []);
  return null;
}

function SessionGuard() {
  useEffect(() => {
    ensureDeviceId().catch(() => {});

    const ping = () => {
      if (getAuthToken()) {
        checkSessionApi().catch(() => {});
      }
    };

    // Gentle 5-min foreground heartbeat keeps active session lock warm while reading
    const interval = setInterval(ping, 5 * 60 * 1000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') ping();
    });

    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <GlobalErrorBoundary>
      <SafeAreaProvider>
        <ThemeProvider>
          <ScreenCaptureGuard />
          <SessionGuard />
          <AppNavigator />
          <OtaUpdateController />
        </ThemeProvider>
      </SafeAreaProvider>
    </GlobalErrorBoundary>
  );
}
