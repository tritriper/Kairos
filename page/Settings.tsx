import { Link } from 'react-router';
import { Back } from './Back.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { Status } from './offline/Status.tsx';
import { useIsMaintainer } from './person.ts';

/** Everything that is set once: where the data comes from, who may enter, and what this phone keeps. */
export function Settings() {
  const isMaintainer = useIsMaintainer();
  return (
    <>
      <header className="bar">
        <Back />
        <h1>Réglages</h1>
      </header>
      <main>
        {isMaintainer && (
          <nav aria-label="Réglages">
            <ul className="settings">
              <Entry to="/sources" icon="sources" name="Sources" gives="Activer un site, importer un fichier, coller un token" />
              <Entry to="/personnes" icon="people" name="Personnes" gives="Donner un code à chacun, ou le retirer" />
            </ul>
          </nav>
        )}
        <Status />
      </main>
    </>
  );
}

function Entry({ to, icon, name, gives }: { to: string; icon: IconName; name: string; gives: string }) {
  return (
    <li>
      <Link to={to}>
        <Icon name={icon} />
        <span><strong>{name}</strong><small>{gives}</small></span>
        <Icon name="next" />
      </Link>
    </li>
  );
}
