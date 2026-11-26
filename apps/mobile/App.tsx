import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import { SplashScreen } from './src/screens/SplashScreen';

export default function App() {
  const [ready, setReady] = useState(false);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {ready ? <AppNavigator /> : <SplashScreen onReady={() => setReady(true)} />}
    </SafeAreaProvider>
  );
}
