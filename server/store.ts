import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Rejection } from '../shared/api.ts';
import type { MapSummary, Tile, Track } from '../shared/map.ts';
import type { Entry, Notebook } from '../shared/notebook.ts';
import type { Opportunity } from '../shared/opportunity.ts';
import type { PlaceName } from '../shared/place-name.ts';

/** Each entry upgrades the database by one version. Append only: never edit one that was released. */
const MIGRATIONS = [
  `CREATE TABLE source (
     id TEXT PRIMARY KEY,
     enabled INTEGER NOT NULL DEFAULT 0,
     last_attempt_at TEXT,
     last_success_at TEXT,
     last_error TEXT,
     rejected TEXT NOT NULL DEFAULT '[]'
   ) STRICT;
   CREATE TABLE secret (
     source_id TEXT NOT NULL,
     field TEXT NOT NULL,
     sealed BLOB NOT NULL,
     PRIMARY KEY (source_id, field)
   ) STRICT;
   CREATE TABLE opportunity (
     id TEXT PRIMARY KEY,
     source_id TEXT NOT NULL,
     content TEXT NOT NULL
   ) STRICT;
   CREATE INDEX opportunity_source ON opportunity (source_id);`,
  `CREATE TABLE place_names (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     read_at TEXT NOT NULL,
     content TEXT NOT NULL
   ) STRICT;`,
  `CREATE TABLE notebook (
     opportunity_id TEXT PRIMARY KEY,
     changed_at TEXT NOT NULL,
     content TEXT NOT NULL
   ) STRICT;`,
  `CREATE TABLE map (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     imported_at TEXT NOT NULL,
     tile_count INTEGER NOT NULL,
     track_count INTEGER NOT NULL,
     tiles TEXT NOT NULL,
     tracks TEXT NOT NULL
   ) STRICT;`,
];

export interface SourceState {
  enabled: boolean;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  rejected: Rejection[];
  count: number;
}

/** The SQLite database: fetched data, place names, sealed tokens, the state of each source, the notebook and the map. */
export class Store {
  readonly #db: DatabaseSync;

  /** Opens the database of a folder, or one in memory. */
  constructor(dataDir: string | null) {
    if (dataDir) mkdirSync(dataDir, { recursive: true });
    this.#db = new DatabaseSync(dataDir ? path.join(dataDir, 'kairos.db') : ':memory:');
    this.#db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    const row = this.#db.prepare('PRAGMA user_version').get() as { user_version: number };
    for (const [index, sql] of MIGRATIONS.entries()) {
      if (index < row.user_version) continue;
      this.#transaction(() => this.#db.exec(`${sql}; PRAGMA user_version = ${index + 1}`));
    }
  }

  close(): void {
    this.#db.close();
  }

  state(id: string): SourceState {
    const row = this.#db.prepare('SELECT * FROM source WHERE id = ?').get(id);
    const total = this.#db.prepare('SELECT count(*) AS n FROM opportunity WHERE source_id = ?').get(id);
    return {
      enabled: row?.enabled === 1,
      lastAttemptAt: (row?.last_attempt_at as string | null | undefined) ?? null,
      lastSuccessAt: (row?.last_success_at as string | null | undefined) ?? null,
      lastError: (row?.last_error as string | null | undefined) ?? null,
      rejected: JSON.parse((row?.rejected as string | undefined) ?? '[]'),
      count: total?.n as number,
    };
  }

  setEnabled(id: string, enabled: boolean): void {
    this.#db
      .prepare('INSERT INTO source (id, enabled) VALUES (?, ?) ON CONFLICT DO UPDATE SET enabled = excluded.enabled')
      .run(id, Number(enabled));
  }

  /** Replaces everything a source gave, in one go. */
  saveSuccess(id: string, at: string, opportunities: Opportunity[], rejected: Rejection[]): void {
    this.#transaction(() => {
      this.#db.prepare('DELETE FROM opportunity WHERE source_id = ?').run(id);
      const insert = this.#db.prepare('INSERT INTO opportunity (id, source_id, content) VALUES (?, ?, ?)');
      for (const o of opportunities) insert.run(o.id, id, JSON.stringify(o));
      this.#db
        .prepare(
          `INSERT INTO source (id, last_attempt_at, last_success_at, rejected) VALUES (?, ?, ?, ?)
           ON CONFLICT DO UPDATE SET last_attempt_at = excluded.last_attempt_at,
             last_success_at = excluded.last_success_at, rejected = excluded.rejected, last_error = NULL`,
        )
        .run(id, at, at, JSON.stringify(rejected));
    });
  }

  /** Notes the failure and leaves the previous data alone. */
  saveFailure(id: string, at: string, error: string, rejected: Rejection[]): void {
    this.#db
      .prepare(
        `INSERT INTO source (id, last_attempt_at, last_error, rejected) VALUES (?, ?, ?, ?)
         ON CONFLICT DO UPDATE SET last_attempt_at = excluded.last_attempt_at, last_error = excluded.last_error,
           rejected = excluded.rejected`,
      )
      .run(id, at, error, JSON.stringify(rejected));
  }

  secrets(id: string): Record<string, Uint8Array> {
    const rows = this.#db.prepare('SELECT field, sealed FROM secret WHERE source_id = ?').all(id);
    return Object.fromEntries(rows.map((row) => [row.field as string, row.sealed as Uint8Array]));
  }

  setSecret(id: string, field: string, sealed: Uint8Array): void {
    this.#db
      .prepare('INSERT INTO secret VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET sealed = excluded.sealed')
      .run(id, field, sealed);
  }

  deleteSecrets(id: string): void {
    this.#db.prepare('DELETE FROM secret WHERE source_id = ?').run(id);
  }

  /** Every stored opportunity, as a JSON array. */
  opportunitiesJson(): string {
    const rows = this.#db.prepare('SELECT content FROM opportunity ORDER BY id').all();
    return `[${rows.map((row) => row.content).join(',')}]`;
  }

  /** The official place names, or null before the first fetch. */
  placeNames(): { readAt: string; places: PlaceName[] } | null {
    const row = this.#db.prepare('SELECT read_at, content FROM place_names').get();
    return row ? { readAt: row.read_at as string, places: JSON.parse(row.content as string) } : null;
  }

  savePlaceNames(readAt: string, places: PlaceName[]): void {
    this.#db
      .prepare(
        `INSERT INTO place_names VALUES (1, ?, ?)
         ON CONFLICT DO UPDATE SET read_at = excluded.read_at, content = excluded.content`,
      )
      .run(readAt, JSON.stringify(places));
  }

  map(): MapSummary {
    const row = this.#db.prepare('SELECT imported_at, tile_count, track_count FROM map').get();
    if (!row) return { importedAt: null, tiles: 0, tracks: 0 };
    return { importedAt: row.imported_at as string, tiles: row.tile_count as number, tracks: row.track_count as number };
  }

  /** The images or the tracks, as a JSON array. */
  mapJson(part: 'tiles' | 'tracks'): string {
    return (this.#db.prepare(`SELECT ${part} AS content FROM map`).get()?.content as string | undefined) ?? '[]';
  }

  /** Replaces the whole map. */
  saveMap(importedAt: string, tiles: Tile[], tracks: Track[]): void {
    this.#db
      .prepare('INSERT OR REPLACE INTO map VALUES (1, ?, ?, ?, ?, ?)')
      .run(importedAt, tiles.length, tracks.length, JSON.stringify(tiles), JSON.stringify(tracks));
  }

  notebook(): Notebook {
    const rows = this.#db.prepare('SELECT opportunity_id, content FROM notebook').all();
    return Object.fromEntries(rows.map((row) => [row.opportunity_id as string, JSON.parse(row.content as string) as Entry]));
  }

  /** Takes each entry that changed later than the one already here. */
  mergeNotebook(notebook: Notebook): void {
    const save = this.#db.prepare(
      `INSERT INTO notebook VALUES (?, ?, ?)
       ON CONFLICT DO UPDATE SET changed_at = excluded.changed_at, content = excluded.content
       WHERE excluded.changed_at > changed_at`,
    );
    this.#transaction(() => {
      for (const [id, entry] of Object.entries(notebook)) save.run(id, entry.changedAt, JSON.stringify(entry));
    });
  }

  #transaction(work: () => void): void {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      work();
      this.#db.exec('COMMIT');
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }
}
