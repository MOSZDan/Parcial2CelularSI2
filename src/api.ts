import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// 10.0.2.2 es el localhost del emulador de Android Studio.
// Si usas un celular físico en la misma red Wi-Fi, debes poner la IP de tu PC (ej: http://192.168.0.15:8000)
export const API_URL = 'http://192.168.1.14:8000';

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor para inyectar el JWT en todas las llamadas móviles
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
