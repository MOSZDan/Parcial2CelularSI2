import { Stack } from 'expo-router';

export default function TecnicoLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Centro de Operaciones' }} />
    </Stack>
  );
}
