import { closeSync, fsyncSync, mkdirSync, openSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Rejection } from '../shared/api.ts';
import type { MapSummary, Model, Tile, Track } from '../shared/map.ts';
import type { Opportunity } from '../shared/opportunity.ts';
import type { Person, PersonView } from '../shared/person.ts';
import type { Dated } from '../shared/personal.ts';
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
  // What was kept before belongs to the maintainer, who had the only code.
  `CREATE TABLE person (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     code_hash TEXT UNIQUE
   ) STRICT;
   CREATE TABLE personal (
     person_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     id TEXT NOT NULL,
     changed_at TEXT NOT NULL,
     content TEXT NOT NULL,
     PRIMARY KEY (person_id, kind, id)
   ) STRICT;
   INSERT INTO personal SELECT 'maintainer', 'notebook', opportunity_id, changed_at, content FROM notebook;
   DROP TABLE notebook;`,
  // A map imported before has no model: the phone gets an empty list.
  `ALTER TABLE map ADD COLUMN model TEXT NOT NULL DEFAULT '[]';`,
  `ALTER TABLE person ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;`,
];

/** What a person keeps: favourites and notes, or the levels of the radar. */
export type PersonalKind = 'notebook' | 'interests';

export interface SourceState {
  enabled: boolean;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  rejected: Rejection[];
  count: number;
}

/** The SQLite database: fetched data, place names, the map, sealed tokens, the state of each source, people and what they keep. */
export class Store {
  readonly #db: DatabaseSync;

  /** Opens the database of a folder, or one in memory. */
  constructor(dataDir: string | null) {
    if (dataDir) mkdirSync(dataDir, { recursive: true });
    this.#db = new DatabaseSync(dataDir ? path.join(dataDir, 'kairos.db') : ':memory:');
    // The volume may be on a network, where locks are fragile: a single one, kept until the end. See ADR 0019.
    this.#db.exec('PRAGMA busy_timeout = 5000; PRAGMA locking_mode = EXCLUSIVE; PRAGMA journal_mode = DELETE; BEGIN EXCLUSIVE; COMMIT;');
    const row = this.#db.prepare('PRAGMA user_version').get() as { user_version: number };
    for (const [index, sql] of MIGRATIONS.entries()) {
      if (index < row.user_version) continue;
      this.#transaction(() => this.#db.exec(`${sql}; PRAGMA user_version = ${index + 1}`));
    }
  }

  close(): void {
    this.#db.close();
  }

  /** Writes a complete copy in a new file, then checks that it is whole. On failure, no file is left. */
  copyTo(file: string): void {
    try {
      this.#db.prepare('VACUUM INTO ?').run(file);
      const written = openSync(file, 'r+');
      try {
        fsyncSync(written);
      } finally {
        closeSync(written);
      }
      // Not read-only: SQLite would then skip a part of the check.
      const copy = new DatabaseSync(file);
      try {
        const [first] = copy.prepare('PRAGMA integrity_check').all();
        if (first?.integrity_check !== 'ok') throw new Error(`damaged copy: ${first?.integrity_check}`);
      } finally {
        copy.close();
      }
    } catch (error) {
      rmSync(file, { force: true });
      throw error;
    }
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

  /** Erases what a source gave, and its history. Its token stays. */
  eraseData(id: string): void {
    this.#transaction(() => {
      this.#db.prepare('DELETE FROM opportunity WHERE source_id = ?').run(id);
      this.#db.prepare('DELETE FROM source WHERE id = ?').run(id);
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
    const row = this.#db.prepare("SELECT imported_at, tile_count, track_count, model <> '[]' AS has_model FROM map").get();
    if (!row) return { importedAt: null, tiles: 0, tracks: 0, hasModel: false };
    return {
      importedAt: row.imported_at as string,
      tiles: row.tile_count as number,
      tracks: row.track_count as number,
      hasModel: row.has_model === 1,
    };
  }

  /** The images, the tracks or the only model, as a JSON array. */
  mapJson(part: 'tiles' | 'tracks' | 'model'): string {
    return (this.#db.prepare(`SELECT ${part} AS content FROM map`).get()?.content as string | undefined) ?? '[]';
  }

  /** Replaces the whole map. */
  saveMap(importedAt: string, tiles: Tile[], tracks: Track[], model: Model | null): void {
    this.#db
      .prepare('INSERT OR REPLACE INTO map (id, imported_at, tile_count, track_count, tiles, tracks, model) VALUES (1, ?, ?, ?, ?, ?, ?)')
      .run(importedAt, tiles.length, tracks.length, JSON.stringify(tiles), JSON.stringify(tracks), JSON.stringify(model ? [model] : []));
  }

  /** Everyone but the maintainer, by name. */
  people(): PersonView[] {
    const rows = this.#db.prepare('SELECT id, name, is_admin, code_hash FROM person').all();
    return rows
      .map((row) => ({ ...toPerson(row), hasCode: row.code_hash !== null }))
      .toSorted((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  person(id: string): Person | null {
    const row = this.#db.prepare('SELECT id, name, is_admin FROM person WHERE id = ?').get(id);
    return row ? toPerson(row) : null;
  }

  personByCode(codeHash: string): Person | null {
    const row = this.#db.prepare('SELECT id, name, is_admin FROM person WHERE code_hash = ?').get(codeHash);
    return row ? toPerson(row) : null;
  }

  codeHash(id: string): string | null {
    const row = this.#db.prepare('SELECT code_hash FROM person WHERE id = ?').get(id);
    return (row?.code_hash as string | null | undefined) ?? null;
  }

  addPerson({ id, name }: Pick<Person, 'id' | 'name'>): void {
    this.#db.prepare('INSERT INTO person (id, name) VALUES (?, ?)').run(id, name);
  }

  /** Replaces the code of a person, or takes it back with null. */
  setCodeHash(id: string, codeHash: string | null): void {
    this.#db.prepare('UPDATE person SET code_hash = ? WHERE id = ?').run(codeHash, id);
  }

  setAdmin(id: string, isAdmin: boolean): void {
    this.#db.prepare('UPDATE person SET is_admin = ? WHERE id = ?').run(Number(isAdmin), id);
  }

  /** Erases a person and everything they kept. */
  deletePerson(id: string): void {
    this.#transaction(() => {
      this.#db.prepare('DELETE FROM personal WHERE person_id = ?').run(id);
      this.#db.prepare('DELETE FROM person WHERE id = ?').run(id);
    });
  }

  personal(personId: string, kind: PersonalKind): Record<string, Dated> {
    const rows = this.#db.prepare('SELECT id, content FROM personal WHERE person_id = ? AND kind = ?').all(personId, kind);
    return Object.fromEntries(rows.map((row) => [row.id as string, JSON.parse(row.content as string) as Dated]));
  }

  /** Takes each entry that changed later than the one already here. */
  mergePersonal(personId: string, kind: PersonalKind, entries: Record<string, Dated>): void {
    const save = this.#db.prepare(
      `INSERT INTO personal VALUES (?, ?, ?, ?, ?)
       ON CONFLICT DO UPDATE SET changed_at = excluded.changed_at, content = excluded.content
       WHERE excluded.changed_at > changed_at`,
    );
    this.#transaction(() => {
      for (const [id, entry] of Object.entries(entries)) save.run(personId, kind, id, entry.changedAt, JSON.stringify(entry));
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

const toPerson = (row: Record<string, unknown>): Person => ({
  id: row.id as string,
  name: row.name as string,
  isAdmin: row.is_admin === 1,
});
