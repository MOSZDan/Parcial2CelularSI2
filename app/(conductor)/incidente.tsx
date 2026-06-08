import { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import * as Location from 'expo-location';
import { api, API_URL } from '../../src/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function IncidenteWizard() {
  const router = useRouter();
  
  // Vehículos
  const [vehiculos, setVehiculos] = useState<any[]>([]);
  const [selectedVehiculo, setSelectedVehiculo] = useState<string | null>(null);
  const [loadingVehiculos, setLoadingVehiculos] = useState(true);

  // Evidencias
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      cargarVehiculos();
    }, [])
  );

  // Limpiar recursos de audio al desmontar (o durante hot-reloads) para no trabar el micrófono
  useEffect(() => {
    return () => {
      if (recording) {
        recording.stopAndUnloadAsync().catch(() => {});
      }
    };
  }, [recording]);

  const cargarVehiculos = async () => {
    try {
      const res = await api.get('/vehiculos/mis_vehiculos');
      if (res.data.length === 0) {
        Alert.alert('Aviso', 'No tienes vehículos registrados. Debes registrar uno primero.');
        router.replace('/(conductor)/vehiculos');
      } else {
        setVehiculos(res.data);
        setSelectedVehiculo(res.data[0].id); // Seleccionar el primero por defecto
      }
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudieron cargar los vehículos.');
    } finally {
      setLoadingVehiculos(false);
    }
  };

  const tomarFoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso denegado', 'Se necesita acceso a la cámara para tomar fotos de la falla.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.5,
    });
    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
    }
  };

  const seleccionarDeGaleria = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso denegado', 'Se necesita acceso a la galería.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.5,
    });
    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
    }
  };

  const toggleGrabacion = async () => {
    try {
      if (isRecording) {
        setIsRecording(false);
        // Pequeña pausa para asegurar que hay data antes de detener (previene error en emulador)
        await new Promise(resolve => setTimeout(resolve, 500));
        await recording?.stopAndUnloadAsync();
        const uri = recording?.getURI();
        setAudioUri(uri || null);
      } else {
        const { status } = await Audio.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permiso denegado', 'Se necesita acceso al micrófono para explicar la falla.');
          return;
        }
        await Audio.setAudioModeAsync({ 
            allowsRecordingIOS: true, 
            playsInSilentModeIOS: true,
            playThroughEarpieceAndroid: false
        });
        // Usar calidad baja para mayor compatibilidad con los emuladores Android
        const { recording: newRecording } = await Audio.Recording.createAsync(
          Audio.RecordingOptionsPresets.LOW_QUALITY
        );
        setRecording(newRecording);
        setIsRecording(true);
      }
    } catch (err: any) {
      console.error('Failed to record', err);
      Alert.alert('Error de Grabación', 'Hubo un error real al grabar: ' + err.message);
    }
  };

  const confirmarRescate = async () => {
    if (!selectedVehiculo) {
        Alert.alert('Error', 'Selecciona el vehículo que presenta la falla.');
        return;
    }
    if (!imageUri || !audioUri) {
      Alert.alert('Evidencia Incompleta', 'La IA requiere al menos una foto y una nota de voz explicando el problema.');
      return;
    }

    setLoading(true);
    let lat = '-17.78';
    let lng = '-63.18';

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = String(location.coords.latitude);
        lng = String(location.coords.longitude);
      } else {
        Alert.alert('Permiso denegado', 'No se pudo obtener tu ubicación, usaremos una aproximada.');
      }
    } catch (err) {
      console.log('Error obteniendo GPS', err);
    }

    const formData = new FormData();
    formData.append('vehiculo_id', selectedVehiculo);
    formData.append('tipo_problema', 'Problema Mecánico');
    formData.append('latitud', lat);
    formData.append('longitud', lng);
    formData.append('creado_offline', 'false');

    formData.append('archivos', {
        uri: imageUri,
        name: 'foto_evidencia.jpg',
        type: 'image/jpeg'
    } as any);

    if (audioUri) {
      formData.append('archivos', {
          uri: audioUri,
          name: 'audio_evidencia.m4a',
          type: 'audio/m4a'
      } as any);
    }

    try {
      const token = await AsyncStorage.getItem('token');
      const response = await fetch(`${API_URL}/incidentes/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
          // Fetch se encarga automáticamente del Content-Type y el boundary
        },
        body: formData
      });
      
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw { response: { data: errData } };
      }
      
      const data = await response.json();
      await AsyncStorage.setItem('incidente_activo', data.id);
      Alert.alert('¡Alerta Enviada!', 'Buscando el taller más óptimo cercano...');
      router.replace('/(conductor)/mapa');
    } catch (error: any) {
      let errorMsg = 'No se pudo contactar con el servidor central.';
      if (error.response?.data?.detail) {
        if (Array.isArray(error.response.data.detail)) {
          errorMsg = error.response.data.detail.map((err: any) => `${err.loc.join('.')}: ${err.msg}`).join('\n');
        } else {
          errorMsg = error.response.data.detail;
        }
      }
      Alert.alert('Error', errorMsg);
      console.error('Error al solicitar rescate:', errorMsg);
    } finally {
      setLoading(false);
    }
  };

  if (loadingVehiculos) {
    return <View style={[styles.container, {justifyContent:'center'}]}><ActivityIndicator size="large" color="#ef4444" /></View>;
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>¿Qué vehículo falló?</Text>
      
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.vehiculosScroll}>
        {vehiculos.map((v) => (
            <TouchableOpacity 
                key={v.id} 
                style={[styles.vehiculoCard, selectedVehiculo === v.id && styles.vehiculoSelected]}
                onPress={() => setSelectedVehiculo(v.id)}
            >
                <Text style={[styles.vPlaca, selectedVehiculo === v.id && styles.textWhite]}>{v.placa}</Text>
                <Text style={[styles.vModelo, selectedVehiculo === v.id && styles.textWhite]}>{v.marca} {v.modelo}</Text>
            </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.vehiculoCardAdd} onPress={() => router.push('/(conductor)/vehiculos')}>
            <Text style={styles.vPlaca}>+ Añadir</Text>
        </TouchableOpacity>
      </ScrollView>

      <Text style={[styles.title, {marginTop: 20}]}>Evidencia del Problema</Text>
      <Text style={styles.subtitle}>Sube una foto clara y graba una nota de voz breve para la IA.</Text>

      <View style={styles.buttonRow}>
        <TouchableOpacity style={styles.mediaButton} onPress={tomarFoto}>
          <Text style={styles.mediaButtonText}>📸 Tomar Foto</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.mediaButton} onPress={seleccionarDeGaleria}>
          <Text style={styles.mediaButtonText}>🖼 Galería</Text>
        </TouchableOpacity>
      </View>

      {imageUri && <Image source={{ uri: imageUri }} style={styles.previewImage} />}

      <TouchableOpacity 
        style={[styles.recordButton, isRecording ? styles.recordingActive : null]} 
        onPress={toggleGrabacion}
      >
        <Text style={styles.recordButtonText}>
          {isRecording ? '🛑 Detener Grabación' : (audioUri ? '🎙 Volver a Grabar' : '🎙 Grabar Audio')}
        </Text>
      </TouchableOpacity>

      {audioUri && <Text style={styles.successText}>✅ Audio grabado ({audioUri.split('/').pop()})</Text>}

      <TouchableOpacity 
        style={[styles.submitButton, loading && { opacity: 0.7 }]} 
        onPress={confirmarRescate}
        disabled={loading}
      >
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitButtonText}>🚨 CONFIRMAR Y PEDIR GRÚA 🚨</Text>}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#f8fafc' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#0f172a', marginBottom: 5 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 15 },
  vehiculosScroll: { marginBottom: 10, maxHeight: 90 },
  vehiculoCard: { backgroundColor: 'white', padding: 15, borderRadius: 10, marginRight: 10, borderWidth: 1, borderColor: '#e2e8f0', minWidth: 140, height: 75, justifyContent: 'center' },
  vehiculoCardAdd: { backgroundColor: '#f1f5f9', padding: 15, borderRadius: 10, marginRight: 10, borderWidth: 1, borderColor: '#cbd5e1', borderStyle: 'dashed', minWidth: 100, height: 75, justifyContent: 'center', alignItems: 'center' },
  vehiculoSelected: { backgroundColor: '#3b82f6', borderColor: '#2563eb' },
  vPlaca: { fontWeight: 'bold', fontSize: 16, color: '#0f172a' },
  vModelo: { fontSize: 12, color: '#64748b' },
  textWhite: { color: 'white' },
  buttonRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  mediaButton: { flex: 1, backgroundColor: '#e2e8f0', padding: 15, borderRadius: 8, alignItems: 'center', marginHorizontal: 5 },
  mediaButtonText: { fontWeight: 'bold', color: '#334155' },
  previewImage: { width: '100%', height: 200, borderRadius: 8, marginBottom: 15 },
  recordButton: { backgroundColor: '#10b981', padding: 15, borderRadius: 8, alignItems: 'center', marginBottom: 10 },
  recordingActive: { backgroundColor: '#ef4444' },
  recordButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  successText: { color: '#10b981', fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  submitButton: { backgroundColor: '#ef4444', padding: 20, borderRadius: 8, alignItems: 'center', marginTop: 10, elevation: 5, marginBottom: 40 },
  submitButtonText: { color: 'white', fontWeight: 'bold', fontSize: 18 }
});
