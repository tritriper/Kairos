import { Link, useLocation } from 'react-router';
import { kept } from '../data.tsx';
import { phoneStore } from './phone.ts';
import { instantText, isOld, statusText } from './texts.ts';

/** Whether the page, the opportunities, the place names and the map are all on the phone. */
export function useIsReady(): boolean {
  const { isPageKept } = phoneStore.use();
  const copies = [kept.opportunities.use(), kept.places.use(), kept.tracks.use(), kept.model.use(), kept.tiles.use()];
  return isPageKept && copies.every((copy) => copy.isSaved);
}

/** Discreet, at the bottom of the list: whether everything opens without network, and how old it is. */
export function StatusLink({ now }: { now: string }) {
  const { checkedAt } = kept.opportunities.use();
  const { isProtected, hasNewPage } = phoneStore.use();
  const isReady = useIsReady();
  const { search } = useLocation();
  return (
    <Link className="status-link" to={{ pathname: '/reglages', search }}>
      {statusText({ isReady, isProtected, checkedAt }, now)}
      {hasNewPage && ', nouvelle version prête'}
    </Link>
  );
}

/** At the top of the list, only when what is shown may be out of date. */
export function OldDataNotice({ now }: { now: string }) {
  const { checkedAt, failure } = kept.opportunities.use();
  if (!failure && !isOld(checkedAt)) return null;
  return (
    <p className="notice" role="status">
      {!failure ? 'Mise à jour en cours' : failure.status === 0 ? 'Hors ligne' : 'Mise à jour ratée'}
      {checkedAt && ` : données du ${instantText(checkedAt, now)}`}
    </p>
  );
}
