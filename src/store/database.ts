import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export const initDB = async () => {
  if (!db) {
    db = await SQLite.openDatabaseAsync('resqauto.db');
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS incidentes_pendientes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tipo_incidente TEXT NOT NULL,
        severidad TEXT NOT NULL,
        descripcion TEXT,
        latitud REAL,
        longitud REAL,
        ia_diagnostico TEXT,
        estado_sincronizacion TEXT DEFAULT 'PENDIENTE'
      );
    `);
    console.log('Base de datos local (SQLite) inicializada con éxito.');
  }
  return db;
};

export const guardarIncidenteLocal = async (incidente: any) => {
  const database = await initDB();
  const statement = await database.prepareAsync(
    'INSERT INTO incidentes_pendientes (tipo_incidente, severidad, descripcion, latitud, longitud, ia_diagnostico) VALUES ($tipo, $sev, $desc, $lat, $lon, $ia)'
  );
  try {
    const result = await statement.executeAsync({
      $tipo: incidente.tipo_incidente,
      $sev: incidente.severidad,
      $desc: incidente.descripcion || '',
      $lat: incidente.latitud || 0,
      $lon: incidente.longitud || 0,
      $ia: incidente.ia_diagnostico || ''
    });
    return result.lastInsertRowId;
  } finally {
    await statement.finalizeAsync();
  }
};

export const obtenerIncidentesPendientes = async () => {
  const database = await initDB();
  const result = await database.getAllAsync('SELECT * FROM incidentes_pendientes WHERE estado_sincronizacion = "PENDIENTE"');
  return result;
};

export const marcarComoSincronizado = async (id: number) => {
  const database = await initDB();
  const statement = await database.prepareAsync(
    'UPDATE incidentes_pendientes SET estado_sincronizacion = "COMPLETADO" WHERE id = $id'
  );
  try {
    await statement.executeAsync({ $id: id });
  } finally {
    await statement.finalizeAsync();
  }
};
