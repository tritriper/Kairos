import { Link } from 'react-router';
import { kept } from '../data.tsx';
import { phoneStore } from './phone.ts';
import { instantText, isOld, statusText } from './texts.ts';

/** Discreet, at the bottom of the list: whether everything opens without network, and how old it is. */
export function StatusLink({ now }: { now: string }) {
  const { checkedAt, isSaved } = kept.use();
  const { isPageKept, isProtected, hasNewPage } = phoneStore.use();
  return (
    <Link className="status-link" to="/etat">
      {statusText({ isReady: isPageKept && isSaved, isProtected, checkedAt }, now)}
      {hasNewPage && ', nouvelle version prête'}
    </Link>
  );
}

/** At the top of the list, only when what is shown may be out of date. */
export function OldDataNotice({ now }: { now: string }) {
  const { checkedAt, failure } = kept.use();
  if (!failure && !isOld(checkedAt)) return null;
  return (
    <p className="notice" role="status">
      {!failure ? 'Mise à jour en cours' : failure.status === 0 ? 'Hors ligne' : 'Mise à jour ratée'}
      {checkedAt && ` : données du ${instantText(checkedAt, now)}`}
    </p>
  );
}
