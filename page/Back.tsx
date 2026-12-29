import { useLocation, useNavigate } from 'react-router';
import { hasPageBefore } from './history.ts';
import { Icon } from './Icon.tsx';

/** Back where the person was, at the same line. Opened from a link, there is nothing to go back to: opens `parent`. */
export function Back({ parent = '/' }: { parent?: string }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const leave = () => (hasPageBefore(window.history.state) ? navigate(-1) : navigate({ pathname: parent, search }, { replace: true }));
  return <button className="icon-button" aria-label="Retour" title="Retour" onClick={() => void leave()}><Icon name="back" /></button>;
}
