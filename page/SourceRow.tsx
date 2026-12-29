import { useId, useState, type ChangeEvent } from 'react';
import type { SourceStatus, SourceView, TestReport } from '../shared/api.ts';
import { ago } from './ago.ts';
import { api, isRefused } from './api.ts';
import { Icon } from './Icon.tsx';
import { Rejections, TestResult } from './TestResult.tsx';
import { TokenForm } from './TokenForm.tsx';

const STATUS: Record<SourceStatus, string> = {
  automatic: 'Automatique',
  once: 'Une fois',
  locked: 'À débloquer',
  failed: 'Pas réussi',
};

/** One source: its state in one line, the rest when opened. */
export function SourceRow({ source, onChange, onRefused }: {
  source: SourceView;
  onChange: (source: SourceView) => void;
  /** The code is no longer accepted. */
  onRefused: () => void;
}) {
  const panelId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState<'test' | 'import' | 'other' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<TestReport | null>(null);

  /** Runs one action at a time and shows its error. Says whether it worked. */
  async function act(kind: NonNullable<typeof busy>, action: () => Promise<void>): Promise<boolean> {
    setBusy(kind);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      if (isRefused(failure)) onRefused();
      else setError((failure as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }
  const change = (action: Promise<SourceView>) => act('other', async () => onChange(await action));

  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Lets the same file be picked again after an error.
    event.target.value = '';
    if (file) void act('import', async () => onChange(await api.importFile(source.id, file)));
  }

  function erase() {
    if (!window.confirm(`Effacer les ${source.count.toLocaleString('fr')} éléments de la source ${source.title ?? source.name} ? Ils disparaîtront aussi des téléphones.`)) return;
    void change(api.eraseData(source.id));
  }

  const title = source.title ?? source.name;
  const isFetched = source.everyHours !== null;
  const isRunning = source.activity !== 'idle';
  return (
    <li>
      <div className="row">
        <button className="title" aria-expanded={isOpen} aria-controls={panelId} onClick={() => setIsOpen(!isOpen)}>
          <strong>{title}</strong>
          <small>{source.gives}</small>
          <small className="facts">
            <span>{source.status === 'locked' && source.unlocked ? 'Débloquée' : STATUS[source.status]}</span>
            <span>{source.count.toLocaleString('fr')} élément{source.count > 1 ? 's' : ''}</span>
            <span>{progress(source)}</span>
            {source.askFirst && !source.enabled && <span className="warn">accord à demander</span>}
          </small>
          {source.lastError && <small className="warn">{source.lastError}</small>}
        </button>
        {isFetched && (
          <label className="switch">
            <input
              type="checkbox"
              role="switch"
              aria-label={`Activer ${title}`}
              checked={source.enabled}
              disabled={busy !== null || (!source.enabled && !source.unlocked)}
              onChange={(event) => change(api.enable(source.id, event.target.checked))}
            />
          </label>
        )}
      </div>

      {isOpen && (
        <div className="panel" id={panelId}>
          {source.askFirst && <p className="warn">{source.askFirst}</p>}
          {source.unlock && <TokenForm source={source} isBusy={busy !== null} change={change} />}
          {source.file && (
            <section>
              <ol>{source.file.steps.map((step) => <li key={step}>{step}</li>)}</ol>
              {source.file.url && <a href={source.file.url} target="_blank" rel="noreferrer"><Icon name="external" />Télécharger le fichier</a>}
            </section>
          )}
          <div className="actions">
            {isFetched && (
              <button
                className="button"
                disabled={busy !== null || !source.unlocked}
                onClick={() => act('test', async () => setReport(await api.test(source.id)))}
              >
                <Icon name="try" />{busy === 'test' ? 'Test en cours…' : 'Tester'}
              </button>
            )}
            {isFetched && (
              <button
                className="button"
                disabled={busy !== null || !source.enabled || isRunning}
                onClick={() => change(api.run(source.id))}
              >
                <Icon name="refresh" />Récupérer maintenant
              </button>
            )}
            {isFetched && !source.enabled && source.count > 0 && (
              <button className="link" disabled={busy !== null || isRunning} onClick={erase}><Icon name="trash" />Effacer ses données</button>
            )}
            {source.file && (
              <label className="button" aria-disabled={busy !== null || isRunning}>
                <Icon name="import" />{busy === 'import' ? 'Envoi…' : 'Importer un fichier'}
                <input type="file" accept={source.file.accept} disabled={busy !== null || isRunning} onChange={pickFile} />
              </label>
            )}
          </div>
          {error && <p className="warn" role="alert">{error}</p>}
          {report && <TestResult report={report} />}
          {source.rejected.length > 0 && (
            <section>
              <h3>Refusés à la dernière récupération</h3>
              <Rejections rejected={source.rejected} />
            </section>
          )}
          {source.tried && (
            <section>
              <h3>Déjà essayé</h3>
              <ul>{source.tried.map((attempt) => <li key={attempt}>{attempt}</li>)}</ul>
            </section>
          )}
          {source.terms.length > 0 && (
            <section>
              <h3>Conditions du site</h3>
              {source.terms.map((term) => (
                <blockquote key={term.quote}>
                  {term.quote} <a href={term.url} target="_blank" rel="noreferrer">Lire</a>
                </blockquote>
              ))}
            </section>
          )}
          <a href={source.site} target="_blank" rel="noreferrer"><Icon name="external" />Ouvrir le site</a>
        </div>
      )}
    </li>
  );
}

function progress(source: SourceView): string {
  if (source.activity === 'running') return 'récupération en cours…';
  if (source.activity === 'queued') return 'en attente…';
  return source.lastSuccessAt ? ago(source.lastSuccessAt) : 'jamais récupérée';
}
