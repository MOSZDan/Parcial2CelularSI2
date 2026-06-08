import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions, Alert, TouchableOpacity, ScrollView } from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { api, API_URL } from '../../src/api';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export default function MapaTracking() {
  const router = useRouter();
  const [incidenteId, setIncidenteId] = useState<string | null>(null);
  
  const [miLoc, setMiLoc] = useState<{latitude: number, longitude: number} | null>(null);
  const [tecnicoLoc, setTecnicoLoc] = useState<{latitude: number, longitude: number} | null>(null);
  
  const [conectado, setConectado] = useState(false);
  const ws = useRef<WebSocket | null>(null);

  // Ofertas reales desde el backend
  const [ofertas, setOfertas] = useState<any[]>([]);
  const [asignado, setAsignado] = useState(false);
  const [detallesServicio, setDetallesServicio] = useState<any>(null);
  const [etaDinamico, setEtaDinamico] = useState<number | null>(null);

  // Función para calcular distancia (Haversine)
  const calcularDistancia = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Radio de la tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // en km
  };

  useEffect(() => {
    obtenerUbicacionReal();
    validarIncidente();
    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, []);

  // Polling para buscar postulaciones si no hay grúa asignada
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (incidenteId && !tecnicoLoc && !asignado) {
      interval = setInterval(async () => {
        try {
          const res = await api.get(`/incidentes/${incidenteId}/postulaciones`);
          setOfertas(res.data);
        } catch (e) {
          // ignore
        }
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [incidenteId, tecnicoLoc, asignado]);

  // Cargar detalles del servicio cuando sea asignado
  useEffect(() => {
    if (asignado && incidenteId && !detallesServicio) {
      api.get(`/incidentes/${incidenteId}/detalles-servicio`)
        .then(res => {
          setDetallesServicio(res.data);
          setEtaDinamico(res.data.eta_minutos);
        })
        .catch(e => console.log('Error obteniendo detalles', e));
    }
  }, [asignado, incidenteId]);

  // Recalcular ETA dinámico basado en la posición del técnico
  useEffect(() => {
    if (tecnicoLoc && miLoc) {
      const distKm = calcularDistancia(tecnicoLoc.latitude, tecnicoLoc.longitude, miLoc.latitude, miLoc.longitude);
      // Asumiendo velocidad promedio ciudad de 30 km/h = 0.5 km/min
      const minutos = Math.ceil(distKm / 0.5);
      setEtaDinamico(minutos > 0 ? minutos : 1);
    }
  }, [tecnicoLoc, miLoc]);

  const obtenerUbicacionReal = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setMiLoc({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude
        });
      }
    } catch (err) {
      console.log('Error GPS map', err);
    }
  };

  const validarIncidente = async () => {
    let activeId = await AsyncStorage.getItem('incidente_activo');
    
    try {
        const res = await api.get('/incidentes/activo');
        if (res.data && res.data.id) {
            activeId = res.data.id;
            await AsyncStorage.setItem('incidente_activo', activeId);
            if (res.data.tecnico_id) {
                setAsignado(true);
            }
        }
    } catch (e) {
        console.log('Error verificando incidente en servidor', e);
    }

    if (!activeId) {
        Alert.alert('Aviso', 'No tienes ninguna emergencia activa.');
        router.replace('/(conductor)');
        return;
    }
    
    setIncidenteId(activeId);
    conectarSatelite(activeId);
  };

  const conectarSatelite = async (id: string) => {
    const userStr = await AsyncStorage.getItem('user');
    const user = userStr ? JSON.parse(userStr) : null;
    if (!user) return;

    const wsUrl = API_URL.replace('http://', 'ws://').replace('https://', 'wss://');
    ws.current = new WebSocket(`${wsUrl}/tracking/ws/receptor/${id}/${user.id}`);

    ws.current.onopen = () => {
      setConectado(true);
    };

    ws.current.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.latitud && data.longitud) {
          setTecnicoLoc({ latitude: data.latitud, longitude: data.longitud });
          setOfertas([]); 
        }
      } catch (e) {
        console.error('Error parseando coords', e);
      }
    };

    ws.current.onerror = (e) => {
      // Ignorar silencio en dev
    };
  };

  const handleCancelar = () => {
    if (!incidenteId) return;
    Alert.alert("Confirmar", "¿Seguro que quieres cancelar tu solicitud de rescate?", [
      { text: "No", style: "cancel" },
      { text: "Sí, Cancelar", style: "destructive", onPress: async () => {
        try {
          await api.post(`/incidentes/${incidenteId}/cancelar`);
          await AsyncStorage.removeItem('incidente_activo');
          Alert.alert("Cancelado", "El rescate ha sido cancelado.");
          router.replace('/(conductor)');
        } catch (e) {
          Alert.alert("Error", "No se pudo cancelar en este momento.");
        }
      }}
    ]);
  };

  const aceptarOferta = async (tallerId: string, tecnicoId: string) => {
    try {
      const formData = new FormData();
      formData.append('taller_id', tallerId);
      formData.append('tecnico_id', tecnicoId);
      await api.post(`/incidentes/${incidenteId}/confirmar-taller`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      Alert.alert("¡Aceptado!", "El taller ha sido asignado. La grúa está en camino.");
      setOfertas([]); 
      setAsignado(true);
    } catch(e: any) {
      Alert.alert("Error", e.response?.data?.detail || "No se pudo aceptar la oferta");
    }
  };

  if (!miLoc) {
    return (
      <View style={[styles.container, {justifyContent: 'center', alignItems: 'center'}]}>
        <Text>Cargando radar satelital...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        initialRegion={{
          latitude: miLoc.latitude,
          longitude: miLoc.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
      >
        <UrlTile urlTemplate="https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png" maximumZ={19} flipY={false} />
        
        <Marker coordinate={miLoc} title="Tu Posición" description="Aquí estás tú">
           <MaterialCommunityIcons name="car" size={45} color="#ef4444" />
        </Marker>

         {ofertas.map(op => (
           <Marker
             key={op.id}
             coordinate={{ latitude: op.latitud || miLoc.latitude, longitude: op.longitud || miLoc.longitude }}
             title={op.nombre_taller}
             description="Taller postulante"
           >
             <MaterialCommunityIcons name="storefront" size={45} color="#f59e0b" />
           </Marker>
         ))}

         {detallesServicio && detallesServicio.latitud_taller && (
           <Marker 
             coordinate={{latitude: parseFloat(detallesServicio.latitud_taller), longitude: parseFloat(detallesServicio.longitud_taller)}} 
             title={detallesServicio.nombre_taller}
             description="Ubicación del Taller"
           >
             <MaterialCommunityIcons name="storefront" size={45} color="#f59e0b" />
           </Marker>
         )}

        {tecnicoLoc && (
            <Marker coordinate={tecnicoLoc} title="Grúa Asignada" description="La grúa va en camino hacia ti">
               <MaterialCommunityIcons name="tow-truck" size={45} color="#3b82f6" />
            </Marker>
        )}
      </MapView>
      
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Radar de Rescate</Text>
        <Text style={[styles.status, conectado ? { color: '#10b981' } : { color: '#ef4444' }]}>
          {conectado ? '• SATÉLITE EN LÍNEA' : 'Buscando señal...'}
        </Text>
        <Text style={styles.panelText}>
          {asignado ? "El rescate ha sido confirmado" : (ofertas.length > 0 ? "¡Talleres disponibles! Elige uno:" : "Buscando talleres cercanos...")}
        </Text>
        
        {asignado && detallesServicio ? (
          <View style={styles.cardServicio}>
             <View style={styles.cardRow}>
                <View>
                  <Text style={styles.cardLabel}>Taller Asignado</Text>
                  <Text style={styles.cardValue}>{detallesServicio.nombre_taller}</Text>
                </View>
                <View style={{alignItems: 'flex-end'}}>
                  <Text style={styles.cardLabel}>Precio Aprox.</Text>
                  <Text style={styles.cardPrice}>Bs. {detallesServicio.precio_estimado}</Text>
                </View>
             </View>
             <View style={styles.cardRow}>
                <View>
                  <Text style={styles.cardLabel}>Mecánico</Text>
                  <Text style={styles.cardValue}>{detallesServicio.nombre_tecnico}</Text>
                  <Text style={{color: '#64748b', fontSize: 12}}>📞 {detallesServicio.telefono_tecnico}</Text>
                </View>
                <View style={{alignItems: 'flex-end', backgroundColor: '#e0f2fe', padding: 10, borderRadius: 8}}>
                  <Text style={styles.cardLabel}>ETA Dinámico</Text>
                  <Text style={styles.cardEta}>{etaDinamico !== null ? etaDinamico : detallesServicio.eta_minutos} min</Text>
                </View>
             </View>
          </View>
        ) : (
          <ScrollView style={{maxHeight: 120, marginBottom: 10}}>
              {ofertas.map(op => (
                 <View key={op.id} style={styles.ofertaCard}>
                     <View>
                       <Text style={{fontWeight: 'bold', fontSize: 16, color: '#0f172a'}}>{op.nombre_taller}</Text>
                       <Text style={{color: '#64748b', fontSize: 12}}>Teléfono: {op.telefono || 'N/A'}</Text>
                     </View>
                     <TouchableOpacity onPress={() => aceptarOferta(op.taller_id, op.tecnico_id)} style={styles.aceptarBtn}>
                        <Text style={{color: 'white', fontWeight: 'bold'}}>Aceptar</Text>
                     </TouchableOpacity>
                 </View>
              ))}
          </ScrollView>
        )}

        {incidenteId && !tecnicoLoc && (
          <TouchableOpacity style={styles.cancelButton} onPress={handleCancelar}>
            <Text style={styles.cancelText}>Cancelar Rescate</Text>
          </TouchableOpacity>
        )}
        
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  map: { width: '100%', height: '55%' },
  panel: { height: '45%', backgroundColor: 'white', padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, marginTop: -20, elevation: 10, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10 },
  panelTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 5, color: '#0f172a' },
  status: { fontSize: 12, fontWeight: 'bold', marginBottom: 10 },
  panelText: { color: '#64748b', fontSize: 16, marginBottom: 10 },
  backButton: { backgroundColor: '#f1f5f9', padding: 15, borderRadius: 8, alignItems: 'center' },
  backText: { color: '#475569', fontWeight: 'bold' },
  cancelButton: { backgroundColor: '#fee2e2', padding: 15, borderRadius: 8, alignItems: 'center', marginBottom: 10 },
  cancelText: { color: '#ef4444', fontWeight: 'bold' },
  ofertaCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8 },
  aceptarBtn: { backgroundColor: '#10b981', paddingVertical: 8, paddingHorizontal: 15, borderRadius: 6 },
  cardServicio: { backgroundColor: '#f8fafc', padding: 15, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 15 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  cardLabel: { fontSize: 12, color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase' },
  cardValue: { fontSize: 16, color: '#0f172a', fontWeight: 'bold' },
  cardPrice: { fontSize: 18, color: '#10b981', fontWeight: 'bold' },
  cardEta: { fontSize: 18, color: '#2563eb', fontWeight: 'bold' },
});
