import { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL, api } from '../../src/api';

export default function MisionActiva() {
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [tracking, setTracking] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);

  const [incidenteId, setIncidenteId] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('incidente_activo').then(id => {
      if (id) setIncidenteId(id);
    });

    return () => {
      // Limpieza al desmontar
      stopTracking();
    };
  }, []);

  const startTracking = async () => {
    if (!incidenteId) {
      Alert.alert('Error', 'No se ha cargado el incidente activo.');
      return;
    }
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso denegado', 'Se necesita acceso al GPS para transmitir la ubicación.');
      return;
    }

    const userStr = await AsyncStorage.getItem('user');
    const user = userStr ? JSON.parse(userStr) : null;
    if (!user) return;

    // Conectar WebSocket Emisor (usando IP configurada en API_URL pero con protocolo ws://)
    const wsUrl = API_URL.replace('http://', 'ws://').replace('https://', 'wss://');
    ws.current = new WebSocket(`${wsUrl}/tracking/ws/emisor/${incidenteId}/${user.id}`);

    ws.current.onopen = () => {
      setTracking(true);
      Alert.alert('En línea', 'Transmisión GPS iniciada. El conductor ahora puede verte.');
    };

    ws.current.onerror = (e) => {
      console.log('Error WS:', e);
      Alert.alert('Error', 'Fallo al conectar con el satélite.');
    };

    // Comenzar a escuchar GPS cada 3 segundos
    locationSubscription.current = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 3000,
        distanceInterval: 10,
      },
      (loc) => {
        setLocation(loc);
        if (ws.current && ws.current.readyState === WebSocket.OPEN) {
          ws.current.send(JSON.stringify({
            latitud: loc.coords.latitude,
            longitud: loc.coords.longitude
          }));
        }
      }
    );
  };

  const stopTracking = async () => {
    if (locationSubscription.current) {
      locationSubscription.current.remove();
      locationSubscription.current = null;
    }
    if (ws.current) {
      ws.current.close();
      ws.current = null;
    }
    setTracking(false);
  };

  const actualizarEstado = async (nuevoEstado: string) => {
    if (nuevoEstado === 'Finalizado') {
      Alert.prompt(
        "Cobro Final",
        "Ingresa el monto final de mano de obra y repuestos (Bs):",
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Finalizar", onPress: async (val) => {
              const costo = parseFloat(val || '0');
              if (isNaN(costo) || costo <= 0) {
                 Alert.alert('Error', 'Debes ingresar un monto válido mayor a 0');
                 return;
              }
              await enviarEstado(nuevoEstado, costo);
          }}
        ],
        "plain-text"
      );
    } else {
      await enviarEstado(nuevoEstado);
    }
  };

  const enviarEstado = async (nuevoEstado: string, costoFinal?: number) => {
    try {
      await api.patch('/logistica/estado', {
        incidente_id: incidenteId,
        nuevo_estado: nuevoEstado,
        ...(costoFinal && { costo_final: costoFinal })
      });
      Alert.alert('Estado actualizado', `Cambiaste a: ${nuevoEstado}`);
      if (nuevoEstado === 'Finalizado') {
        stopTracking();
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo actualizar el estado.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Misión en Curso</Text>
      
      <View style={styles.statusBox}>
        <Text style={styles.label}>Transmisión GPS:</Text>
        <Text style={[styles.status, tracking ? { color: '#34d399' } : { color: '#ef4444' }]}>
          {tracking ? 'EN VIVO (EMITIENDO)' : 'APAGADA'}
        </Text>
        {location && (
          <Text style={styles.coords}>Lat: {location.coords.latitude.toFixed(4)}, Lon: {location.coords.longitude.toFixed(4)}</Text>
        )}
      </View>

      <TouchableOpacity 
        style={[styles.button, tracking ? styles.buttonStop : styles.buttonStart]} 
        onPress={tracking ? stopTracking : startTracking}
      >
        <Text style={styles.buttonText}>{tracking ? 'Detener Transmisión' : 'Iniciar Transmisión'}</Text>
      </TouchableOpacity>

      <Text style={styles.subtitle}>Controles de Flujo:</Text>
      <TouchableOpacity style={styles.actionBtn} onPress={() => actualizarEstado('Analizando')}>
        <Text style={styles.actionText}>Llegué al lugar (Analizando)</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#10b981' }]} onPress={() => actualizarEstado('Finalizado')}>
        <Text style={styles.actionText}>Rescate Finalizado</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#0f172a' },
  title: { fontSize: 24, fontWeight: 'bold', color: 'white', marginBottom: 20 },
  subtitle: { fontSize: 18, color: 'white', marginTop: 30, marginBottom: 10 },
  statusBox: { backgroundColor: '#1e293b', padding: 20, borderRadius: 12, marginBottom: 20 },
  label: { color: '#94a3b8', fontSize: 16 },
  status: { fontSize: 20, fontWeight: 'bold', marginTop: 5 },
  coords: { color: 'white', marginTop: 10, fontFamily: 'monospace' },
  button: { padding: 16, borderRadius: 8, alignItems: 'center' },
  buttonStart: { backgroundColor: '#3b82f6' },
  buttonStop: { backgroundColor: '#ef4444' },
  buttonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  actionBtn: { backgroundColor: '#334155', padding: 15, borderRadius: 8, alignItems: 'center', marginBottom: 10 },
  actionText: { color: 'white', fontWeight: 'bold' }
});
