import { Link } from 'react-router';
import { kept } from '../data.tsx';
import { phoneStore } from './phone.ts';
import { instantText, isOld, statusText } from './texts.ts';

/** Whether the page, the opportunities and the place names are all on the phone. */
export function useIsReady(): boolean {
  const { isPageKept } = phoneStore.use();
  const opportunities = kept.opportunities.use();
  const places = kept.places.use();
  return isPageKept && opportunities.isSaved && places.isSaved;
}

/** Discreet, at the bottom of the list: whether everything opens without network, and how old it is. */
export function StatusLink({ now }: { now: string }) {
  const { checkedAt } = kept.opportunities.use();
  const { isProtected, hasNewPage } = phoneStore.use();
  const isReady = useIsReady();
  return (
    <Link className="status-link" to="/etat">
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
