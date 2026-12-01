import { db } from './database.ts';
import { getServerSupabase, checkSupabaseStatus } from './supabaseClient.ts';

const TABLE_SYNC_ORDER: Array<{ table: string; conflict: string }> = [
  { table: 'admins', conflict: 'username' },
  { table: 'departments', conflict: 'dept_code' },
  { table: 'semesters', conflict: 'semester_code' },
  { table: 'fee_categories', conflict: 'category_code' },
  { table: 'students', conflict: 'roll_number' },
  { table: 'fee_structures', conflict: 'id' },
  { table: 'student_invoices', conflict: 'invoice_number' },
  { table: 'invoice_items', conflict: 'id' },
  { table: 'payments', conflict: 'payment_uid' },
  { table: 'payment_audit_logs', conflict: 'id' },
];

export async function isSupabaseActive(): Promise<boolean> {
  const st = await checkSupabaseStatus(false);
  return st.configured && st.schemaReady;
}

export async function syncLocalDatabaseToSupabase(onlyTables?: string[]): Promise<{
  synced: Record<string, number>;
}> {
  const client = getServerSupabase();
  if (!client) {
    throw new Error('Supabase credentials are not configured.');
  }
  const status = await checkSupabaseStatus(true);
  if (!status.schemaReady) {
    throw new Error(
      `Supabase tables not found (${status.message}). Run supabase/schema.sql in your Supabase SQL Editor first.`
    );
  }

  const synced: Record<string, number> = {};
  const targets = onlyTables
    ? TABLE_SYNC_ORDER.filter((t) => onlyTables.includes(t.table))
    : TABLE_SYNC_ORDER;

  for (const { table, conflict } of targets) {
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY id ASC`).all() as Array<Record<string, unknown>>;
    if (rows.length === 0) {
      synced[table] = 0;
      continue;
    }
    const { error } = await client.from(table).upsert(rows, { onConflict: conflict });
    if (error) {
      throw new Error(`Failed syncing ${table}: ${error.message}`);
    }
    synced[table] = rows.length;
  }

  const { error: seqErr } = await client.rpc('sync_all_sequences');
  if (seqErr) {
    console.warn('Sequence sync notice:', seqErr.message);
  }

  return { synced };
}

export async function mirrorTablesToSupabase(tables: string[]): Promise<void> {
  try {
    const active = await isSupabaseActive();
    if (!active) return;
    await syncLocalDatabaseToSupabase(tables);
  } catch (err) {
    console.warn('Supabase background mirror warning:', err instanceof Error ? err.message : err);
  }
}

export async function bootstrapSupabaseOnStartup(): Promise<void> {
  try {
    const status = await checkSupabaseStatus(true);
    if (!status.configured || !status.schemaReady) {
      return;
    }
    const client = getServerSupabase();
    if (!client) return;

    const { count, error } = await client
      .from('students')
      .select('id', { count: 'exact', head: true });

    if (error) return;

    if (!count || count === 0) {
      await syncLocalDatabaseToSupabase();
      console.log('Seeded empty Supabase project from initial BAUST dataset.');
    } else {
      // Hydrate local SQLite cache from Supabase PostgreSQL for full persistence across restarts
      const fetched: Record<string, Array<Record<string, unknown>>> = {};
      for (const { table } of TABLE_SYNC_ORDER) {
        const { data, error: fetchErr } = await client.from(table).select('*').order('id', { ascending: true });
        if (fetchErr || !data) {
          throw new Error(`Failed hydrating ${table}: ${fetchErr?.message}`);
        }
        fetched[table] = data as Array<Record<string, unknown>>;
      }

      db.pragma('foreign_keys = OFF');
      db.exec('DROP TRIGGER IF EXISTS trg_payments_prevent_delete;');
      const hydrateTx = db.transaction(() => {
        for (const { table } of [...TABLE_SYNC_ORDER].reverse()) {
          db.prepare(`DELETE FROM ${table}`).run();
        }
        for (const { table } of TABLE_SYNC_ORDER) {
          const rows = fetched[table];
          if (!rows || rows.length === 0) continue;
          const cols = Object.keys(rows[0]);
          const placeholders = cols.map(() => '?').join(', ');
          const stmt = db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`);
          for (const row of rows) {
            stmt.run(...cols.map((c) => row[c] ?? null));
          }
        }
      });
      hydrateTx();
      db.exec(`
        CREATE TRIGGER IF NOT EXISTS trg_payments_prevent_delete
        BEFORE DELETE ON payments
        BEGIN
          SELECT RAISE(ABORT, 'Historical payment records cannot be deleted.');
        END;
      `);
      db.pragma('foreign_keys = ON');
      console.log('Hydrated BAUST database state from Supabase PostgreSQL.');
    }
  } catch (err) {
    db.pragma('foreign_keys = ON');
    console.warn('Supabase startup sync skipped:', err instanceof Error ? err.message : err);
  }
}
