import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { COLORS } from '../constants/theme';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { IncidentsScreen } from '../screens/IncidentsScreen';
import { PredictScreen } from '../screens/PredictScreen';
import { RouteCompareScreen } from '../screens/RouteCompareScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { TrafficMapScreen } from '../screens/TrafficMapScreen';
import { MainTabParamList, RootStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const GridLockTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: COLORS.bg,
    card: COLORS.surface,
    text: COLORS.text,
    border: COLORS.border,
    primary: COLORS.primary,
  },
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color, size, focused }) => {
          const iconMap: Record<keyof MainTabParamList, [string, string]> = {
            Home: ['map', 'map-outline'],
            Predict: ['analytics', 'analytics-outline'],
            Reports: ['warning', 'warning-outline'],
            Analytics: ['bar-chart', 'bar-chart-outline'],
            Profile: ['person', 'person-outline'],
          };
          const [activeIcon, inactiveIcon] = iconMap[route.name];
          return (
            <Ionicons
              name={(focused ? activeIcon : inactiveIcon) as keyof typeof Ionicons.glyphMap}
              size={size}
              color={color}
            />
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={TrafficMapScreen} />
      <Tab.Screen name="Predict" component={PredictScreen} />
      <Tab.Screen name="Reports" component={IncidentsScreen} />
      <Tab.Screen name="Analytics" component={AnalyticsScreen} />
      <Tab.Screen name="Profile" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  return (
    <NavigationContainer theme={GridLockTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="RouteCompare" component={RouteCompareScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
