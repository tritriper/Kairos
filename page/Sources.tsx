import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { SourceView } from '../shared/api.ts';
import { api, isRefused } from './api.ts';
import { forgetAll } from './data.tsx';
import { MapRow } from './MapRow.tsx';
import { SourceRow } from './SourceRow.tsx';

const POLL_MS = 1500;

/** The maintainer's dashboard: what is fetched, and what is missing. */
export function Sources() {
  const navigate = useNavigate();
  const [sources, setSources] = useState<SourceView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const askCode = useCallback(async () => {
    await forgetAll();
    await navigate('/code', { replace: true });
  }, [navigate]);

  const load = useCallback(async () => {
    try {
      setSources(await api.sources());
      setError(null);
    } catch (failure) {
      if (isRefused(failure)) await askCode();
      else setError((failure as Error).message);
    }
  }, [askCode]);

  // `load` only sets the state once the server has answered.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => void load(), [load]);

  const isWorking = sources?.some((source) => source.activity !== 'idle') ?? false;
  useEffect(() => {
    if (!isWorking) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [isWorking, load]);

  const update = (changed: SourceView) =>
    setSources((all) => all?.map((source) => (source.id === changed.id ? changed : source)) ?? null);

  async function leave() {
    try {
      // Without the server, the copy could not come back: stay in.
      await api.close();
    } catch (failure) {
      if (!isRefused(failure)) {
        setError((failure as Error).message);
        return;
      }
    }
    await askCode();
  }

  const total = sources?.reduce((sum, source) => sum + source.count, 0) ?? 0;
  const failing = sources?.filter((source) => source.lastError).length ?? 0;
  return (
    <>
      <header className="bar">
        <h1>Sources</h1>
        <span className="bar-links">
          <Link className="link" to="/">Explorer</Link>
          <button className="link" onClick={leave}>Sortir</button>
        </span>
      </header>
      <main>
        {error && <p className="warn notice" role="alert">{error}</p>}
        {sources && (
          <>
            <p className="summary">
              <b>{total.toLocaleString('fr')}</b>
              <span>
                {total > 1 ? 'opportunités' : 'opportunité'}
                <br />
                {failing > 0 ? `${failing} source${failing > 1 ? 's' : ''} en panne` : 'aucune panne'}
              </span>
            </p>
            <ul className="sources">
              {sources.map((source) => (
                <SourceRow key={source.id} source={source} onChange={update} onRefused={() => void askCode()} />
              ))}
              <MapRow onRefused={() => void askCode()} />
            </ul>
            <p className="credit">
              Position des villes :{' '}
              <a href="https://data.linz.govt.nz/layer/51681-nz-place-names-nzgb/" target="_blank" rel="noreferrer">
                Toitū Te Whenua LINZ
              </a>
              , licence{' '}
              <a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noreferrer">CC BY 4.0</a>
            </p>
          </>
        )}
      </main>
    </>
  );
}
