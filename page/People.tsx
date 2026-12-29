import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import type { NewCode, PersonView } from '../shared/person.ts';
import { api, isRefused } from './api.ts';
import { Back } from './Back.tsx';
import { forgetAll } from './data.tsx';
import { Icon, IconButton } from './Icon.tsx';

/** For the maintainer: one code per person, to give or to take back. */
export function People() {
  const navigate = useNavigate();
  const [people, setPeople] = useState<PersonView[] | null>(null);
  const [given, setGiven] = useState<NewCode | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Runs one action at a time, then shows the list as the server has it. Says whether it worked. */
  const act = useCallback(async (action?: () => Promise<unknown>): Promise<boolean> => {
    setIsBusy(true);
    try {
      await action?.();
      setPeople(await api.people());
      setError(null);
      return true;
    } catch (failure) {
      if (isRefused(failure)) {
        await forgetAll();
        await navigate('/code', { replace: true });
      } else setError((failure as Error).message);
      return false;
    } finally {
      setIsBusy(false);
    }
  }, [navigate]);

  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => void act(), [act]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get('name'));
    if (await act(async () => setGiven(await api.addPerson(name)))) form.reset();
  }

  function renew({ id, name, hasCode }: PersonView) {
    if (hasCode && !window.confirm(`Donner un nouveau code à ${name} ? L’ancien ne marchera plus.`)) return;
    void act(async () => setGiven(await api.renewCode(id)));
  }

  function takeBack({ id, name }: PersonView) {
    if (!window.confirm(`Retirer le code de ${name} ? Ses favoris et ses réglages restent sur le serveur.`)) return;
    if (given?.person.id === id) setGiven(null);
    void act(() => api.takeCodeBack(id));
  }

  function erase({ id, name }: PersonView) {
    if (!window.confirm(`Effacer ${name}, avec ses favoris, ses notes et ses réglages ? Rien ne pourra les redonner.`)) return;
    void act(() => api.deletePerson(id));
  }

  return (
    <>
      <header className="bar">
        <Back parent="/reglages" />
        <h1>Personnes</h1>
      </header>
      <main className="people">
        {error && <p className="warn" role="alert">{error}</p>}
        {given && <Given key={given.code} {...given} />}
        {people && (
          <>
            <p>Un code par personne : chacun a ses favoris, ses notes et son araignée. Toi seul ouvres Sources et cette page.</p>
            <ul>
              {people.map((person) => (
                <li key={person.id}>
                  <strong>{person.name}</strong>
                  {!person.hasCode && <small className="warn">sans code, n’entre plus</small>}
                  <div className="actions">
                    <button className="link" disabled={isBusy} onClick={() => renew(person)}>
                      <Icon name="key" />{person.hasCode ? 'Nouveau code' : 'Donner un code'}
                    </button>
                    {person.hasCode
                      ? <button className="link" disabled={isBusy} onClick={() => takeBack(person)}><Icon name="ban" />Retirer le code</button>
                      : <button className="link" disabled={isBusy} onClick={() => erase(person)}><Icon name="trash" />Effacer</button>}
                  </div>
                </li>
              ))}
            </ul>
            <form onSubmit={add}>
              <label className="field">
                Prénom
                <input name="name" required maxLength={40} autoComplete="off" />
              </label>
              <IconButton icon="add" label="Ajouter" className="boxed" disabled={isBusy} />
            </form>
          </>
        )}
      </main>
    </>
  );
}

/** The code, shown this once: the server only keeps its trace. */
function Given({ person, code }: NewCode) {
  const [isCopied, setIsCopied] = useState(false);
  const copy = () => navigator.clipboard.writeText(code).then(() => setIsCopied(true), () => undefined);
  return (
    <section className="given" role="status">
      <h2>Code de {person.name}</h2>
      <output>{code}</output>
      <p>Il ne sera plus jamais affiché. Envoie-le avec l’adresse du site.</p>
      <button className="button main" onClick={copy}><Icon name={isCopied ? 'check' : 'copy'} />{isCopied ? 'Copié' : 'Copier'}</button>
    </section>
  );
}
