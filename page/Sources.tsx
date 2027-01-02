import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { SourceView } from '../shared/api.ts';
import { api, isRefused } from './api.ts';
import { Back } from './Back.tsx';
import { forgetAll } from './data.tsx';
import { leftOut, toEnable } from './enable-all.ts';
import { Icon } from './Icon.tsx';
import { MapRow } from './MapRow.tsx';
import { SourceRow } from './SourceRow.tsx';

const POLL_MS = 1500;

/** The dashboard of the admins: what is fetched, and what is missing. */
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

  const total = sources?.reduce((sum, source) => sum + source.count, 0) ?? 0;
  const failing = sources?.filter((source) => source.lastError).length ?? 0;
  return (
    <>
      <header className="bar">
        <Back parent="/reglages" />
        <h1>Sources</h1>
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
            <EnableAll sources={sources} onChange={update} onRefused={() => void askCode()} />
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

const list = new Intl.ListFormat('fr');
const namesOf = (sources: SourceView[]) => list.format(sources.map(({ name, title }) => title ?? name));

/** Turns on in one touch what would take a dozen. Gone once there is nothing left to turn on. */
function EnableAll({ sources, onChange, onRefused }: {
  sources: SourceView[];
  onChange: (source: SourceView) => void;
  onRefused: () => void;
}) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = toEnable(sources);
  const others = namesOf(leftOut(sources));
  if (ready.length === 0) return null;

  async function enable() {
    setIsBusy(true);
    setError(null);
    try {
      for (const { id } of ready) onChange(await api.enable(id, true));
    } catch (failure) {
      if (isRefused(failure)) onRefused();
      else setError((failure as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="enable-all">
      <button className="button main" disabled={isBusy} onClick={() => void enable()}>
        <Icon name="power" />Tout activer ({ready.length})
      </button>
      <small>
        {/* Few are left: maybe turned off on purpose, so say which. */}
        {ready.length <= 3 ? `${namesOf(ready)}.` : 'Elles se remplissent l’une après l’autre : compte une heure environ.'}
        {others && ` Sauf ${others} : leur accord d’abord.`}
      </small>
      {error && <p className="warn" role="alert">{error}</p>}
    </div>
  );
}
