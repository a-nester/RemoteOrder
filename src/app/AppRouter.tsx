import { View, ActivityIndicator } from 'react-native';
import { useAuthStore } from '../store/auth.store';
import { OfflineStatusBanner, useOfflineSyncManager } from '../components/OfflineStatusBanner';

import LoginScreen from '../screens/LoginScreen';
import CrmShell from '../navigation/CrmShell';
import ClientHomeScreen from '../screens/client/ClientHomeScreen';

export default function AppRouter() {
  const { user, token, isHydrated } = useAuthStore();
  useOfflineSyncManager();

  if (!isHydrated) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!user || !token) return <LoginScreen />;

  const renderMain = () => {
    switch (user.role) {
      case 'admin':
      case 'manager':
        return <CrmShell />;
      case 'client':
        return <ClientHomeScreen />;
      default:
        return null;
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <OfflineStatusBanner />
      <View style={{ flex: 1 }}>{renderMain()}</View>
    </View>
  );
}
