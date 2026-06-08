import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { startSyncListener } from '../src/store/sync';

export default function RootLayout() {
  useEffect(() => {
    // Inicia el monitoreo de conexión para el Modo Offline
    startSyncListener();
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(conductor)" />
      <Stack.Screen name="(tecnico)" />
    </Stack>
  );
}
