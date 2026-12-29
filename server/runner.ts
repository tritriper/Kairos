import { rm } from 'node:fs/promises';
import type { Rejection, SourceView, TestReport } from '../shared/api.ts';
import type { PlaceName } from '../shared/place-name.ts';
import type { Source } from '../sources/source.ts';
import { countFields, DEFAULT_PAUSE_MS, messageOf, politeFetch, readSource } from './reader.ts';
import { Places } from './places.ts';
import type { Store } from './store.ts';
import { decrypt, encrypt, noRedaction, redactor } from './vault.ts';

const HOUR_MS = 3_600_000;
const RUN_TIMEOUT_MS = HOUR_MS;
// Someone waits: shorter than the 60 s after which most reverse proxies give up.
const ANSWER_TIMEOUT_MS = 45_000;
const TEST_ITEMS = 20;
/** After a failure, wait this long at most before trying again. */
const RETRY_HOURS = 6;

/** Runs the sources one at a time, so that a slow or broken one never disturbs the others. */
export class Runner {
  readonly #store: Store;
  readonly #places: Places;
  readonly #key: Buffer;
  readonly #sources: Map<string, Source>;
  readonly #stop = new AbortController();
  readonly #activity = new Map<string, 'queued' | 'running'>();
  #queue: Promise<void> = Promise.resolve();
  #timer: NodeJS.Timeout | undefined;

  constructor(store: Store, sources: Source[], secretKey: Buffer) {
    this.#store = store;
    this.#places = new Places(store);
    this.#key = secretKey;
    this.#sources = new Map(sources.map((source) => [source.id, source]));
  }

  /** Looks every minute for enabled sources that are due. */
  start(): void {
    this.runDue();
    this.#timer = setInterval(() => this.runDue(), 60_000);
  }

  /** Aborts what is running and waits for it. The data in place is kept. */
  async stop(): Promise<void> {
    clearInterval(this.#timer);
    this.#stop.abort(new Error('Arrêt du serveur.'));
    await this.#queue;
  }

  find(id: string): Source | undefined {
    return this.#sources.get(id);
  }

  views(): SourceView[] {
    return [...this.#sources.values()].map((source) => this.view(source));
  }

  view(source: Source): SourceView {
    const { id, name, title, site, gives, status, terms, askFirst, unlock, file, tried } = source;
    return {
      id, name, site, gives, status, terms,
      ...(title && { title }),
      ...(askFirst && { askFirst }),
      ...(unlock && { unlock }),
      ...(file && { file }),
      ...(tried && { tried }),
      ...this.#store.state(id),
      unlocked: this.isUnlocked(source),
      activity: this.#activity.get(id) ?? 'idle',
      everyHours: source.everyHours ?? null,
    };
  }

  isUnlocked(source: Source): boolean {
    const saved = this.#store.secrets(source.id);
    return (source.unlock?.fields ?? []).every((field) => saved[field.name] !== undefined);
  }

  isBusy(source: Source): boolean {
    return this.#activity.has(source.id);
  }

  /** Turns a source on or off. Its data stays either way. */
  setEnabled(source: Source, enabled: boolean): void {
    this.#store.setEnabled(source.id, enabled);
    if (enabled) this.runDue();
  }

  saveSecrets(source: Source, values: Record<string, string>): void {
    for (const [field, value] of Object.entries(values)) {
      this.#store.setSecret(source.id, field, encrypt(this.#key, `${source.id}/${field}`, value));
    }
  }

  /** Without its token a source can only fail, so it is turned off as well. */
  deleteSecrets(source: Source): void {
    this.#store.deleteSecrets(source.id);
    this.#store.setEnabled(source.id, false);
  }

  /** Queues every enabled source whose time has come. */
  runDue(now = Date.now()): void {
    for (const source of this.#sources.values()) {
      const { enabled, lastAttemptAt, lastError } = this.#store.state(source.id);
      if (!enabled || !source.everyHours || this.isBusy(source)) continue;
      const hours = lastError ? Math.min(RETRY_HOURS, source.everyHours) : source.everyHours;
      if (!lastAttemptAt || now - Date.parse(lastAttemptAt) >= hours * HOUR_MS) void this.run(source);
    }
  }

  /** Queues a full read. An imported `file` is deleted once read. */
  run(source: Source, file?: string): Promise<void> {
    this.#activity.set(source.id, 'queued');
    const done = this.#queue.then(async () => {
      this.#activity.set(source.id, 'running');
      try {
        // It may have been turned off while it waited. An import was asked for by hand: it always runs.
        const isWanted = file !== undefined || this.#store.state(source.id).enabled;
        if (isWanted && !this.#stop.signal.aborted) await this.#read(source, file);
      } catch (error) {
        console.error(`${source.id}: could not save the result: ${messageOf(error)}`);
      } finally {
        if (file) await rm(file, { force: true }).catch(console.error);
        this.#activity.delete(source.id);
      }
    });
    this.#queue = done;
    return done;
  }

  async #read(source: Source, file?: string): Promise<void> {
    let redact = noRedaction;
    let rejected: Rejection[] = [];
    try {
      const secrets = this.#secrets(source);
      redact = redactor(source, secrets);
      const signal = AbortSignal.any([this.#stop.signal, AbortSignal.timeout(RUN_TIMEOUT_MS)]);
      const result = await readSource(source, { secrets, redact, signal, places: this.#places, ...(file && { file }) });
      const { read, opportunities } = result;
      rejected = result.rejected;
      const refused = rejected.reduce((sum, r) => sum + r.count, 0);
      if (opportunities.length === 0) {
        throw new Error(`Aucune fiche utilisable sur ${read} lues. ${rejected[0]?.reason ?? ''}`.trim());
      }
      // More refused than kept means the site changed its format: the old data is worth more.
      if (refused > opportunities.length) {
        throw new Error(`${refused} fiches refusées sur ${read}. Première raison : ${rejected[0]?.reason}`);
      }
      this.#store.saveSuccess(source.id, new Date().toISOString(), redact(opportunities), redact(rejected));
      console.log(`${source.id}: ${opportunities.length} kept, ${refused} rejected`);
    } catch (error) {
      if (this.#stop.signal.aborted) return;
      const message = redact(messageOf(error));
      this.#store.saveFailure(source.id, new Date().toISOString(), message, redact(rejected));
      console.error(`${source.id}: failed: ${message}`);
    }
  }

  /** A small real read. Saves nothing. */
  async test(source: Source): Promise<TestReport> {
    let redact = noRedaction;
    try {
      const secrets = this.#secrets(source);
      redact = redactor(source, secrets);
      const signal = AbortSignal.any([this.#stop.signal, AbortSignal.timeout(ANSWER_TIMEOUT_MS)]);
      const { read, opportunities, rejected } = await readSource(source, {
        secrets, redact, signal, places: this.#places, limit: TEST_ITEMS,
      });
      return redact({
        error: read === 0 ? 'Le site a répondu, mais sans aucun élément.' : null,
        read,
        kept: opportunities.length,
        rejected,
        fields: countFields(opportunities),
        example: opportunities[0] ?? null,
      });
    } catch (error) {
      return { error: redact(messageOf(error)), read: 0, kept: 0, rejected: [], fields: [], example: null };
    }
  }

  /** The official place names. The first call downloads them. */
  places(): Promise<PlaceName[]> {
    const signal = AbortSignal.any([this.#stop.signal, AbortSignal.timeout(ANSWER_TIMEOUT_MS)]);
    return this.#places.list(politeFetch(DEFAULT_PAUSE_MS, { signal, redact: noRedaction }));
  }

  #secrets(source: Source): Record<string, string> {
    const sealed = this.#store.secrets(source.id);
    try {
      return Object.fromEntries(
        Object.entries(sealed).map(([field, value]) => [field, decrypt(this.#key, `${source.id}/${field}`, value)]),
      );
    } catch {
      throw new Error('Token illisible : la clé du serveur a changé. Colle-le de nouveau.');
    }
  }
}
