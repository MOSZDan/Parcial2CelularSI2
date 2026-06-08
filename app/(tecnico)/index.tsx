import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useCallback } from 'react';
import { api } from '../../src/api';
import { useFocusEffect } from 'expo-router';

export default function TecnicoDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [mision, setMision] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem('user').then(data => {
      if(data) setUser(JSON.parse(data));
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const fetchMision = async () => {
        setLoading(true);
        try {
          const res = await api.get('/incidentes/activo');
          if (isActive && res.data && res.data.id) {
            setMision(res.data);
            await AsyncStorage.setItem('incidente_activo', res.data.id);
          } else if (isActive) {
            setMision(null);
            await AsyncStorage.removeItem('incidente_activo');
          }
        } catch(e) {
          console.log('Error al buscar mision activa', e);
        } finally {
          if (isActive) setLoading(false);
        }
      };
      fetchMision();
      return () => { isActive = false; };
    }, [])
  );

  const handleLogout = async () => {
    await AsyncStorage.clear();
    router.replace('/(auth)/login');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Panel Técnico</Text>
      <Text style={styles.subtitle}>Taller Asignado: Activo</Text>
      
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Estado Actual</Text>
        
        {loading ? (
            <ActivityIndicator color="white" />
        ) : mision ? (
            <>
                <Text style={styles.text}>Tienes un incidente en curso: {mision.tipo_problema}</Text>
                <Text style={styles.text}>Prioridad: {mision.prioridad}</Text>
                <TouchableOpacity style={styles.missionButton} onPress={() => router.push('/(tecnico)/mision')}>
                <Text style={styles.missionButtonText}>Ver y Transmitir GPS</Text>
                </TouchableOpacity>
            </>
        ) : (
            <>
                <Text style={styles.text}>No tienes ninguna misión asignada en este momento. Esperando despacho...</Text>
            </>
        )}
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutText}>Cerrar Sesión</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#0f172a' },
  title: { fontSize: 24, fontWeight: 'bold', color: 'white', marginBottom: 4 },
  subtitle: { fontSize: 14, color: '#34d399', marginBottom: 24 },
  card: { backgroundColor: '#1e293b', padding: 20, borderRadius: 12 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: 'white', marginBottom: 8 },
  text: { color: '#94a3b8', marginBottom: 15 },
  missionButton: { backgroundColor: '#3b82f6', padding: 12, borderRadius: 8, alignItems: 'center' },
  missionButtonText: { color: 'white', fontWeight: 'bold' },
  logoutButton: { marginTop: 'auto', padding: 15, alignItems: 'center' },
  logoutText: { color: '#ef4444', fontWeight: 'bold' }
});
