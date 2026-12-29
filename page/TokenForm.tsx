import type { FormEvent } from 'react';
import type { SourceView } from '../shared/api.ts';
import { api } from './api.ts';
import { Icon } from './Icon.tsx';

interface Props {
  source: SourceView;
  isBusy: boolean;
  change: (action: Promise<SourceView>) => Promise<boolean>;
}

/** How to get the token, and where to paste it. Once saved it can only be replaced or deleted. */
export function TokenForm({ source, isBusy, change }: Props) {
  if (!source.unlock) return null;
  const { url, steps, fields } = source.unlock;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, String(value)]));
    if (await change(api.saveSecrets(source.id, values))) form.reset();
  }

  return (
    <section>
      <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <a href={url} target="_blank" rel="noreferrer"><Icon name="external" />Ouvrir la page d’inscription</a>
      <form className="token" onSubmit={save}>
        {fields.map((field) => (
          <label className="field" key={field.name}>
            {field.label}
            <input
              name={field.name}
              type={field.kind}
              required
              // Not a login of this site: password managers must leave it alone.
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={source.unlocked ? 'enregistré, coller pour remplacer' : ''}
            />
          </label>
        ))}
        <div className="actions">
          <button className="button" disabled={isBusy}>{source.unlocked ? 'Remplacer' : 'Enregistrer'}</button>
          {source.unlocked && (
            <button type="button" className="link" disabled={isBusy} onClick={() => change(api.deleteSecrets(source.id))}>
              <Icon name="trash" />Supprimer
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
