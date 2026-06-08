import NetInfo from '@react-native-community/netinfo';
import { obtenerIncidentesPendientes, marcarComoSincronizado, initDB } from './database';
import { api } from '../api';

let isSyncing = false;

export const startSyncListener = () => {
  // Inicializamos la BD si no existe
  initDB();

  // Escucha los cambios de conexión
  NetInfo.addEventListener(async (state) => {
    // Si la conexión vuelve y no estamos ya sincronizando
    if (state.isConnected && state.isInternetReachable && !isSyncing) {
      await ejecutarSincronizacion();
    }
  });
};

export const ejecutarSincronizacion = async () => {
  isSyncing = true;
  try {
    const pendientes: any[] = await obtenerIncidentesPendientes();
    
    if (pendientes.length === 0) {
      isSyncing = false;
      return;
    }

    console.log(`[Sync] Iniciando sincronización de ${pendientes.length} incidentes locales...`);

    // Formatear payload masivo
    const payload = pendientes.map(inc => ({
      tipo_incidente: inc.tipo_incidente,
      descripcion: `${inc.descripcion} [IA PRE-SCAN: ${inc.ia_diagnostico}]`.trim(),
      severidad: inc.severidad,
      ubicacion_lat: inc.latitud,
      ubicacion_lon: inc.longitud,
      tecnico_sugerido_id: null
    }));

    // Consumir el endpoint transaccional del backend
    await api.post('/sincronizacion/bulk', payload);

    // Marcar como completados localmente (idempotencia)
    for (const inc of pendientes) {
      await marcarComoSincronizado(inc.id);
    }
    
    console.log('[Sync] Sincronización masiva exitosa.');
  } catch (error: any) {
    console.error('[Sync Error] Fallo al sincronizar:', error?.response?.data || error.message);
  } finally {
    isSyncing = false;
  }
};
