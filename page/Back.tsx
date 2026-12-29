import { useLocation, useNavigate } from 'react-router';
import { hasPageBefore } from './history.ts';
import { IconButton } from './Icon.tsx';

/** Back where the person was, at the same line. Opened from a link, there is nothing to go back to: opens `parent`. */
export function Back({ parent = '/' }: { parent?: string }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const leave = () => (hasPageBefore(window.history.state) ? navigate(-1) : navigate({ pathname: parent, search }, { replace: true }));
  return <IconButton icon="back" label="Retour" onClick={() => void leave()} />;
}
