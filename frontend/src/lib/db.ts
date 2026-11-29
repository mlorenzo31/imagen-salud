import { Pool, types, type PoolConfig } from 'pg';
import { conectarConReintento, esErrorDeConexion } from './dbReintento';

// Las columnas DATE se entregan como 'YYYY-MM-DD'. Como Date serían medianoche UTC y se verían un día antes en Venezuela (UTC-4).
types.setTypeParser(1082, (v: string) => v);

declare global {
  var _pgPool: Pool | undefined;
}

function buildConfig(): PoolConfig {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL no está definida. Configúrala en .env.local (ver .env.example).');
  }

  // Verificación de certificado activa si se aporta la CA; si no, se mantiene el modo previo con aviso.
  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, '\n');
  // DATABASE_SSL=false desactiva SSL (solo para una BD local de desarrollo).
  const ssl = process.env.DATABASE_SSL === 'false'
    ? false
    : ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };

  return {
    connectionString,
    ssl,
    max: 3, // el pooler de Supabase en modo sesión admite 15 clientes en total entre todas las instancias
    idleTimeoutMillis: 10000,
    // Holgado: si Supabase hibernó la base, despertarla tarda varios segundos (y se reintenta una vez).
    connectionTimeoutMillis: 12000,
  };
}

// Pool perezoso: no exige DATABASE_URL al importar (p. ej. durante `next build`), solo al primer uso.
function getPool(): Pool {
  if (!global._pgPool) {
    global._pgPool = new Pool(buildConfig());
  }
  return global._pgPool;
}

// pool.connect() y pool.query() reintentan una vez si la conexión no se pudo abrir (BD despertando).
// pool.query se arma con connect + release para que el reintento cubra solo la conexión, nunca la consulta.
async function conectar() {
  return conectarConReintento(() => getPool().connect());
}

async function consultar(...args: unknown[]) {
  const client = await conectar();
  try {
    const r = await (client.query as (...a: unknown[]) => Promise<unknown>)(...args);
    client.release();
    return r;
  } catch (err) {
    client.release(esErrorDeConexion(err));
    throw err;
  }
}

const pool = new Proxy({} as Pool, {
  get(_target, prop) {
    if (prop === 'connect') return conectar;
    if (prop === 'query') return consultar;
    const real = getPool();
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});

export default pool;
