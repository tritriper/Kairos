import { useEffect, useId, useState, type ChangeEvent } from 'react';
import type { MapSummary } from '../shared/map.ts';
import { ago } from './ago.ts';
import { api, isRefused } from './api.ts';

/** The file of the map: not opportunities, but the same gesture as a source to import. */
export function MapRow({ onRefused }: { onRefused: () => void }) {
  const panelId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [map, setMap] = useState<MapSummary | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The rest of the page already says when the server does not answer.
    void api.map().then(setMap, () => undefined);
  }, []);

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
          <small>Le relief du pays, sa maquette et les tracés des randos, pour les vues Carte et Relief.</small>
          {map && (
            <small className="facts">
              <span>Une fois</span>
              <span>{map.tiles.toLocaleString('fr')} images</span>
              <span>{map.tracks.toLocaleString('fr')} tracés</span>
              {map.importedAt && !map.hasModel && <span className="warn">sans maquette : importer un fichier plus récent</span>}
              <span>{map.importedAt ? ago(map.importedAt) : 'jamais importée'}</span>
            </small>
          )}
        </button>
      </div>
      {isOpen && (
        <div className="panel" id={panelId}>
          <section>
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
