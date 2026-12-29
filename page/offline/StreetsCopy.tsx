import { dayText } from '../explore/texts.ts';
import { kept } from '../data.tsx';
import { forgetStreets, keepStreets, stopStreets, streetsStore } from '../map/streets.ts';
import { sizeText, streetsDay } from './texts.ts';

/** The streets are too big to come by themselves: here, one asks for them, sees them arrive, and takes them off. */
export function StreetsCopy({ now }: { now: string }) {
  const { saved, progress, error } = streetsStore.use();
  const newest = kept.streets.use().items?.[0];
  if (!saved && !newest) return null;
  const isNewer = newest && saved && newest.version !== saved.version;
  const day = (version: string) => dayText(streetsDay(version), now);
  return (
    <section className="streets">
      <h2>Rues de la carte</h2>
      {saved
        ? <p>Gardées sur ce téléphone ({day(saved.version)}) : la carte marche sans réseau, dans tout le pays.</p>
        : <p>Pas gardées : sans réseau, la carte n’a que le relief, les tracés et les villes.</p>}
      {progress !== null && (
        <>
          <progress aria-label="Rues arrivées" value={progress} />
          <p role="status">{Math.floor(progress * 100)} %. Laisse Kairos ouvert.</p>
        </>
      )}
      {error && <p className="warn" role="alert">Arrêté en route. {error} Ce qui est arrivé est gardé.</p>}
      <div className="actions">
        {progress !== null && <button className="button" onClick={() => void stopStreets()}>Arrêter</button>}
        {progress === null && newest && (!saved || isNewer) && (
          <button className="button" onClick={() => void keepStreets(newest)}>
            {error ? 'Reprendre' : saved ? `Prendre celles du ${day(newest.version)}` : 'Garder les rues'} ({sizeText(newest.size)})
          </button>
        )}
        {progress === null && saved && <button className="link" onClick={() => void forgetStreets()}>Les enlever</button>}
      </div>
      {progress === null && !saved && <small>Tout le pays, une seule fois. Préfère le Wi-Fi.</small>}
    </section>
  );
}
