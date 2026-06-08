import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../src/api';

export default function VehiculoRegistro() {
  const router = useRouter();
  const [placa, setPlaca] = useState('');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [ano, setAno] = useState('');
  const [color, setColor] = useState('');
  const [loading, setLoading] = useState(false);

  const guardarVehiculo = async () => {
    if (!placa || !marca || !modelo || !ano) {
      Alert.alert('Error', 'Por favor llena los campos obligatorios (Placa, Marca, Modelo, Año)');
      return;
    }

    setLoading(true);
    try {
      await api.post('/vehiculos/', {
        placa,
        marca,
        modelo,
        ano: parseInt(ano),
        color
      });
      Alert.alert('¡Vehículo Registrado!', 'Tu auto fue guardado con éxito. Ahora puedes pedir rescate.');
      router.back();
    } catch (e: any) {
      const msg = e.response?.data?.detail || 'No se pudo guardar el vehículo';
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Registra tu Vehículo</Text>
      <Text style={styles.subtitle}>Para poder asistirte, necesitamos los datos de tu auto.</Text>

      <View style={styles.form}>
        <TextInput 
          style={styles.input} 
          placeholder="Placa (Ej: 1234-ABC) *" 
          value={placa} 
          onChangeText={setPlaca}
          autoCapitalize="characters"
        />
        <TextInput 
          style={styles.input} 
          placeholder="Marca (Ej: Toyota) *" 
          value={marca} 
          onChangeText={setMarca} 
        />
        <TextInput 
          style={styles.input} 
          placeholder="Modelo (Ej: Corolla) *" 
          value={modelo} 
          onChangeText={setModelo} 
        />
        <TextInput 
          style={styles.input} 
          placeholder="Año (Ej: 2022) *" 
          value={ano} 
          onChangeText={setAno} 
          keyboardType="numeric"
        />
        <TextInput 
          style={styles.input} 
          placeholder="Color (Opcional)" 
          value={color} 
          onChangeText={setColor} 
        />

        <TouchableOpacity 
          style={[styles.primaryButton, loading && styles.buttonDisabled]} 
          onPress={guardarVehiculo}
          disabled={loading}
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Guardar Vehículo</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryButton} onPress={() => router.back()}>
          <Text style={styles.secondaryButtonText}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#f8fafc', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: 'bold', color: '#0f172a', marginBottom: 5 },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 20 },
  form: { backgroundColor: 'white', padding: 20, borderRadius: 12, elevation: 3 },
  input: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8, padding: 12, marginBottom: 15, fontSize: 16, backgroundColor: '#f8fafc' },
  primaryButton: { backgroundColor: '#3b82f6', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  buttonDisabled: { backgroundColor: '#94a3b8' },
  primaryButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  secondaryButton: { padding: 15, alignItems: 'center', marginTop: 5 },
  secondaryButtonText: { color: '#64748b', fontWeight: 'bold', fontSize: 16 }
});
