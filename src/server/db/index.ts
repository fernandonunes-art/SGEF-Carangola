import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

const connectionString = process.env['DATABASE_URL'] || 
  `postgresql://${process.env['DB_USER']}:${process.env['DB_PASS']}@${process.env['DB_HOST']}:${process.env['DB_PORT']}/${process.env['DB_NAME']}?sslmode=require`;

export const pool = new Pool({
  connectionString,
  ssl: process.env['NODE_ENV'] === 'production' ? { rejectUnauthorized: false } : false
});

export const db = {
  query: <R extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<R>> => pool.query(text, params),
  transaction: async <T>(callback: (client: PoolClient) => Promise<T>): Promise<T> => {
    const client = await pool.connect();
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
