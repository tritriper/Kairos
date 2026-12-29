import { useEffect, useId, useState, type ChangeEvent } from 'react';
import type { MapSummary } from '../shared/map.ts';
import type { StreetsState } from '../shared/streets.ts';
import { ago } from './ago.ts';
import { api, isRefused } from './api.ts';
import { kept } from './data.tsx';
import { sizeText, streetsDay } from './offline/texts.ts';

const REFRESH_MS = 2000;

/** What the map is made of: a file to import, like some sources, and the streets, which the server fetches. */
export function MapRow({ onRefused }: { onRefused: () => void }) {
  const panelId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [map, setMap] = useState<MapSummary | null>(null);
  const [streets, setStreets] = useState<StreetsState | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The rest of the page already says when the server does not answer.
    void api.map().then(setMap, () => undefined);
    void api.streets().then(setStreets, () => undefined);
  }, []);

  const isFetching = streets !== null && streets.progress !== null;
  useEffect(() => {
    if (!isFetching) return;
    const timer = setInterval(() => void api.streets().then((state) => {
      setStreets(state);
      // The map of this phone uses them at once.
      if (state.progress === null) void kept.streets.check();
    }, () => undefined), REFRESH_MS);
    return () => clearInterval(timer);
  }, [isFetching]);

  async function fetchStreets() {
    setError(null);
    try {
      setStreets(await api.fetchStreets());
    } catch (failure) {
      if (isRefused(failure)) onRefused();
      else setError((failure as Error).message);
    }
  }

  async function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Lets the same file be picked again after an error.
    event.target.value = '';
    if (!file) return;
    setIsSending(true);
    setError(null);
    try {
      setMap(await api.importMap(file));
    } catch (failure) {
      if (isRefused(failure)) onRefused();
      else setError((failure as Error).message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <li>
      <div className="row">
        <button className="title" aria-expanded={isOpen} aria-controls={panelId} onClick={() => setIsOpen(!isOpen)}>
          <strong>Carte</strong>
          <small>Les rues, le relief du pays, sa maquette et les tracés des randos, pour les vues Carte et Relief.</small>
          {map && (
            <small className="facts">
              <span>Une fois</span>
              <span>{map.tiles.toLocaleString('fr')} images</span>
              <span>{map.tracks.toLocaleString('fr')} tracés</span>
              {map.importedAt && !map.hasModel && <span className="warn">sans maquette : importer un fichier plus récent</span>}
              <span>{map.importedAt ? ago(map.importedAt) : 'jamais importée'}</span>
            </small>
          )}
          {streets && (
            <small className="facts">
              <span>{streetsText(streets)}</span>
            </small>
          )}
        </button>
      </div>
      {isOpen && (
        <div className="panel" id={panelId}>
          <section>
            <h3>Rues</h3>
            <p>
              Les rues, les noms et les bâtiments de tout le pays, d’OpenStreetMap. Le serveur les prend chez Protomaps, environ 320 Mo.
              Les reprendre de temps en temps suffit.
            </p>
          </section>
          <div className="actions">
            <button className="button" disabled={isFetching || !streets} onClick={() => void fetchStreets()}>
              {isFetching ? `${Math.floor(streets.progress! * 100)} %` : streets?.file ? 'Mettre à jour les rues' : 'Récupérer les rues'}
            </button>
          </div>
          {streets?.error && <p className="warn" role="alert">{streets.error}</p>}
          <section>
            <h3>Relief et tracés</h3>
            <ol>
              <li>Prendre le fichier kairos-carte.json préparé dans le projet.</li>
              <li>L’importer ici. Il remplace le précédent. Le téléphone garde ensuite la carte, environ 15 Mo.</li>
            </ol>
          </section>
          <div className="actions">
            <label className="button" aria-disabled={isSending}>
              {isSending ? 'Envoi…' : 'Importer un fichier'}
              <input type="file" accept=".json,application/json" disabled={isSending} onChange={(event) => void pickFile(event)} />
            </label>
          </div>
          {error && <p className="warn" role="alert">{error}</p>}
        </div>
      )}
    </li>
  );
}

function streetsText({ file, progress }: StreetsState): string {
  if (progress !== null) return 'les rues arrivent';
  return file ? `rues du ${dayMonth(streetsDay(file.version))}, ${sizeText(file.size)}` : 'pas encore de rues';
}

const dayMonth = (day: string) => new Date(day).toLocaleDateString('fr', { day: 'numeric', month: 'short', timeZone: 'UTC' });
