import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { api } from './api.ts';
import { recognise } from './person.ts';
import { copyPersonal } from './personal.ts';

/** Asks for the personal code, once per phone. */
export function Login() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code'));
    setIsBusy(true);
    setError(null);
    try {
      if (!recognise(await api.open(code), '/')) return;
      void copyPersonal();
      await navigate('/', { replace: true });
    } catch (failure) {
      setError((failure as Error).message);
      setIsBusy(false);
    }
  }

  return (
    <main className="login">
      <h1>Kairos</h1>
      <form onSubmit={submit}>
        <label className="field">
          Code personnel
          <input name="code" type="password" autoComplete="current-password" required autoFocus />
        </label>
        <button className="button main" disabled={isBusy}>Entrer</button>
        {error && <p className="warn" role="alert">{error}</p>}
      </form>
    </main>
  );
}
