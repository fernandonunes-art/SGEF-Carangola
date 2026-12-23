import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

let poolInstance: Pool | null = null;

function resolveConnectionString(): string | null {
  const databaseUrl = process.env['DATABASE_URL']?.trim();
  if (databaseUrl) {
    return databaseUrl;
  }

  const host = process.env['DB_HOST']?.trim();
  const user = process.env['DB_USER']?.trim();
  const pass = process.env['DB_PASS']?.trim();
  const dbName = process.env['DB_NAME']?.trim();
  const port = process.env['DB_PORT']?.trim() || '5432';

  if (host && user && pass && dbName) {
    return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@${host}:${port}/${encodeURIComponent(dbName)}?sslmode=require`;
  }

  return null;
}

export function isPostgresConfigured(): boolean {
  return resolveConnectionString() !== null;
}

function shouldUseSsl(connectionString: string): boolean {
  const lowered = connectionString.toLowerCase();
  if (lowered.includes('sslmode=disable')) return false;
  return (
    process.env['NODE_ENV'] === 'production' ||
    lowered.includes('sslmode=require') ||
    lowered.includes('supabase.co') ||
    lowered.includes('supabase.com')
  );
}

export function getPool(): Pool {
  if (poolInstance) {
    return poolInstance;
  }

  const connectionString = resolveConnectionString();
  if (!connectionString) {
    throw new Error(
      'PostgreSQL não configurado. Defina DATABASE_URL (ex.: string Session pooler do Supabase) nas variáveis de ambiente.'
    );
  }

  poolInstance = new Pool({
    connectionString,
    ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  return poolInstance;
}

export const db = {
  query: <R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<R>> => getPool().query(text, params),
  transaction: async <T>(callback: (client: PoolClient) => Promise<T>): Promise<T> => {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  },
};
