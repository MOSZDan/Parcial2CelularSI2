import { Stack } from 'expo-router';

export default function ConductorLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Mi Panel' }} />
    </Stack>
  );
}
