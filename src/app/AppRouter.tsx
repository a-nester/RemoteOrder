import { View, ActivityIndicator } from 'react-native';
import { useAuthStore } from '../store/auth.store';

import LoginScreen from '../screens/LoginScreen';
import CrmShell from '../navigation/CrmShell';
import ClientHomeScreen from '../screens/client/ClientHomeScreen';

export default function AppRouter() {
  const { user, token, isHydrated } = useAuthStore();

  if (!isHydrated) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!user || !token) return <LoginScreen />;

  switch (user.role) {
    case 'admin':
    case 'manager':
      return <CrmShell />;
    case 'client':
      return <ClientHomeScreen />;
    default:
      return null;
  }
}
