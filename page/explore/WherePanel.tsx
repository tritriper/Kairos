import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { PlaceName } from '../../shared/place-name.ts';
import { IconButton } from '../Icon.tsx';
import { RADIUSES, type Spot } from './address.ts';
import { placeText, type PlaceSearch } from './place-search.ts';
import { loadPlaces } from './places.ts';

interface Props {
  spot: Spot;
  /** Null: it does not matter, as on the map. */
  radius: number | null;
  onSpot: (spot: Spot) => void;
  onRadius: (radius: number) => void;
}

/** Where to look: a place by its name, around the phone or everywhere, and how far. */
export function WherePanel({ spot, radius, onSpot, onRadius }: Props) {
  const [text, setText] = useState('');
  const [search, setSearch] = useState<PlaceSearch | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => void loadPlaces().then((found) => setSearch(() => found), (error: Error) => setProblem(error.message));
  useEffect(load, []);
  // Opened to look for a place: one can type at once.
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current!.focus(), []);
  const retry = () => {
    setProblem(null);
    load();
  };

  const isAsked = text.trim().length > 1;
  const results = isAsked && search ? search(text) : [];
  const choose = ({ name, lat, lon }: PlaceName) => onSpot({ name, lat, lon });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (results[0]) choose(results[0]);
  };

  return (
    <section className="chooser" aria-label="Où">
      <form className="field" role="search" onSubmit={submit}>
        <label htmlFor="place">Ville, quartier ou île</label>
        <input
          ref={input} id="place" type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          value={text} onChange={(event) => setText(event.target.value)}
        />
      </form>
      <div role="status">
        {problem && (
          <p className="warn">{problem} <IconButton icon="refresh" label="Réessayer" onClick={retry} /></p>
        )}
        {isAsked && !search && !problem && <p className="hint">Chargement des noms de lieux…</p>}
        {isAsked && search && results.length === 0 && <p className="hint">Aucun lieu de ce nom.</p>}
      </div>
      {isAsked ? (
        <ul className="places">
          {results.map((place) => (
            <li key={`${place.name} ${place.lat} ${place.lon}`}>
              <button onClick={() => choose(place)}><b>{place.name}</b> <small>{placeText(place)}</small></button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="tabs" role="group" aria-label="Lieu">
          <button aria-pressed={spot === 'here'} onClick={() => onSpot('here')}>Autour de moi</button>
          <button aria-pressed={spot === 'country'} onClick={() => onSpot('country')}>Toute la Nouvelle-Zélande</button>
        </div>
      )}
      {!isAsked && radius !== null && spot !== 'country' && (
        <div className="tabs radius" role="group" aria-label="Rayon">
          <span>Rayon</span>
          {RADIUSES.map((km) => (
            <button key={km} aria-pressed={km === radius} aria-label={`${km} km`} onClick={() => onRadius(km)}>{km}</button>
          ))}
          <span>km</span>
        </div>
      )}
    </section>
  );
}
