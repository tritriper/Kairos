import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { version } from '../../package.json';
import { toNzLocal } from '../../shared/nz-time.ts';
import { isMaintainer } from '../../shared/person.ts';
import { api, isRefused } from '../api.ts';
import { checkAll, forgetAll, kept, useOpportunities } from '../data.tsx';
import { dayText } from '../explore/texts.ts';
import { IconButton } from '../Icon.tsx';
import { personStore } from '../person.ts';
import { useNow } from '../use-now.ts';
import { phoneStore } from './phone.ts';
import { useIsReady } from './StatusLink.tsx';
import { StreetsCopy } from './StreetsCopy.tsx';
import { instantText, sites } from './texts.ts';

/** What is on the phone, how old it is, and what is missing to do without network. */
export function Status() {
  const all = useOpportunities();
  const now = useNow();
  const { checkedAt, isSaved, isChecking, failure } = kept.opportunities.use();
  const places = kept.places.use();
  const map = [kept.tracks.use(), kept.model.use(), kept.tiles.use()];
  const isReady = useIsReady();
  const { isPageKept, isProtected, hasNewPage } = phoneStore.use();
  const failing = useFailingSources(!isChecking && !failure);
  return (
    <div className="status">
      <div className="ready">
        <h2>{isReady ? 'Prêt hors ligne' : 'Pas encore prêt hors ligne'}</h2>
        <IconButton
          icon="refresh" label={isChecking ? 'Mise à jour…' : 'Mettre à jour'} className={isChecking ? 'turning' : ''}
          disabled={isChecking} onClick={() => void checkAll()}
        />
      </div>
      {!isPageKept && <p className="warn">La page n’est pas encore gardée sur ce téléphone. Laisse-la ouverte avec du réseau.</p>}
      {!isSaved && <p className="warn">Les données n’ont pas pu être gardées : il manque peut-être de la place sur ce téléphone.</p>}
      {!places.isSaved && (
        <p className="warn">
          {places.isChecking ? 'Les noms de lieux arrivent.' : 'Les noms de lieux manquent : sans réseau, tu ne pourras pas chercher une ville.'}
        </p>
      )}
      {!map.every((part) => part.isSaved) && (
        <p className="warn">
          {map.some((part) => part.isChecking) ? 'La carte arrive.' : 'La carte manque : sans réseau, elle n’aura ni relief ni tracés.'}
        </p>
      )}
      <dl>
        <div>
          <dt>Données</dt>
          <dd>{checkedAt ? `à jour le ${instantText(checkedAt, now)}` : 'date inconnue'}</dd>
        </div>
        <div>
          <dt>Stockage</dt>
          <dd>
            {isProtected
              ? 'protégé : seule une suppression à la main l’efface'
              : 'non protégé : le téléphone peut effacer la copie s’il manque de place. Installe Kairos sur l’écran d’accueil, puis rouvre-le.'}
          </dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>{version}</dd>
        </div>
      </dl>
      {failure && <p className="warn" role="status">Dernière mise à jour ratée. {failure.message}</p>}
      {failing.length > 0 && (
        <p className="warn">
          {failing.length === 1 ? 'Source en panne' : 'Sources en panne'} : {failing.join(', ')}. Les dernières données sont gardées.
        </p>
      )}
      {hasNewPage && (
        <div className="actions"><button className="button main" onClick={() => location.reload()}>Ouvrir la nouvelle version</button></div>
      )}
      <StreetsCopy now={now} />
      <Access />
      <section>
        <h2>{all.length.toLocaleString('fr')} fiches, par site</h2>
        <ul>
          {sites(all).map(({ name, count, readAt, isExpired }) => (
            <li key={name}>
              <span>{name}</span>
              <small className={isExpired ? 'warn' : undefined}>
                {isExpired ? 'à revérifier, lu ' : 'lu '}{dayText(toNzLocal(readAt), now)}
              </small>
              <b>{count.toLocaleString('fr')}</b>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Whose code this phone has, and how to leave. */
function Access() {
  const navigate = useNavigate();
  const person = personStore.use();
  const [error, setError] = useState<string | null>(null);

  async function leave() {
    if (!window.confirm('Sortir ? Il faudra ton code pour revenir.')) return;
    try {
      // Without the server, the copy could not come back: stay in.
      await api.close();
    } catch (failure) {
      if (!isRefused(failure)) {
        setError((failure as Error).message);
        return;
      }
    }
    await forgetAll();
    await navigate('/code', { replace: true });
  }

  return (
    <section className="access">
      <p>{isMaintainer(person) ? 'Entré avec le code du mainteneur' : `Entré avec le code de ${person.name}${person.isAdmin ? ', admin' : ''}`}</p>
      <IconButton icon="leave" label="Sortir" onClick={leave} />
      {error && <p className="warn" role="alert">{error}</p>}
    </section>
  );
}

/** Names of the sources whose last fetch failed, asked again after each check. Without network, the last known ones. */
function useFailingSources(isReachable: boolean): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    if (!isReachable) return;
    let isGone = false;
    api.failingSources().then((failing) => !isGone && setNames(failing), () => undefined);
    return () => {
      isGone = true;
    };
  }, [isReachable]);
  return names;
}
