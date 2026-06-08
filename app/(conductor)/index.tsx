import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { api } from '../../src/api';

export default function ConductorDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    AsyncStorage.getItem('user').then(data => {
      if(data) setUser(JSON.parse(data));
    });
    
    // Auto-restaurar sesión si el incidente sigue vivo en BD
    api.get('/incidentes/activo')
      .then(res => {
        if (res.data && res.data.id) {
          AsyncStorage.setItem('incidente_activo', res.data.id);
        } else {
          AsyncStorage.removeItem('incidente_activo');
        }
      })
      .catch(err => console.log('Sin rescate activo o error al conectar'));
  }, []);

  const handleLogout = async () => {
    await AsyncStorage.clear();
    router.replace('/(auth)/login');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Bienvenido, {user?.nombre || 'Conductor'}</Text>
      
      <View style={styles.card}>
        <Text style={styles.subtitle}>¿Necesitas ayuda?</Text>
        <Text style={styles.text}>Reporta un incidente y nuestra IA analizará tu caso al instante.</Text>
        
        <TouchableOpacity style={styles.primaryButton} onPress={() => router.push('/(conductor)/incidente')}>
          <Text style={styles.primaryButtonText}>Solicitar Rescate</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { marginTop: 20 }]}>
        <Text style={styles.subtitle}>¿Rescate en curso?</Text>
        <Text style={styles.text}>Observa por dónde viene tu grúa en tiempo real.</Text>
        <TouchableOpacity style={[styles.primaryButton, { backgroundColor: '#3b82f6' }]} onPress={() => router.push('/(conductor)/mapa')}>
          <Text style={styles.primaryButtonText}>Abrir Radar Satelital</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutText}>Cerrar Sesión</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#f8fafc' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, color: '#0f172a' },
  card: { backgroundColor: 'white', padding: 20, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 3 },
  subtitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 8, color: '#0f172a' },
  text: { color: '#64748b', marginBottom: 20 },
  primaryButton: { backgroundColor: '#ef4444', padding: 15, borderRadius: 8, alignItems: 'center' },
  primaryButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  logoutButton: { marginTop: 'auto', padding: 15, alignItems: 'center' },
  logoutText: { color: '#ef4444', fontWeight: 'bold' }
});
