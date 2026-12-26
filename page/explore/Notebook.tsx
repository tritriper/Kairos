import { Link, useLocation } from 'react-router';
import type { Entry } from '../../shared/notebook.ts';
import type { Opportunity } from '../../shared/opportunity.ts';
import { useOpportunities } from '../data.tsx';
import { dayOf, firstMinute } from './days.ts';
import { pages, write } from './notebook.ts';
import { notebookStore, notebookSync } from './notebook-store.ts';
import { Row } from './Row.tsx';
import { distance, outlook, type Found, type Point } from './select.ts';
import { useView } from './use-view.ts';

const TITLES = { favourites: 'Favoris', done: 'Faits', notes: 'Avec une note' } as const;

/** What the person keeps: next dates first, then what is always there, then what is over. */
export function Notebook() {
  const all = useOpportunities();
  const notebook = notebookStore.use();
  const isCopied = notebookSync.state.use() === 'copied';
  const { center, now } = useView();
  const { search } = useLocation();
  const byPage = pages(notebook);
  const isEmpty = Object.values(byPage).every((entries) => entries.length === 0);
  return (
    <>
      <header className="bar">
        <h1>Carnet</h1>
        <Link className="link" to={{ pathname: '/', search }}>Explorer</Link>
      </header>
      <main className="explorer">
        {isEmpty && <p className="notice">Rien ici pour l’instant. Ouvre une fiche, puis touche Favori ou Fait, ou écris une note.</p>}
        {Object.entries(TITLES).map(([key, title]) => {
          const entries = byPage[key as keyof typeof TITLES];
          if (entries.length === 0) return null;
          const lines = entries.map(([id, entry]) => toLine(id, entry, all.find((o) => o.id === id), center, now));
          return (
            <section key={key}>
              <div className="heading"><h2>{title} <span>{entries.length}</span></h2></div>
              <ol className="list">
                {lines.toSorted((a, b) => (a.rank < b.rank ? -1 : 1)).map((line) => <Line key={line.id} {...line} now={now} />)}
              </ol>
            </section>
          );
        })}
        {(!isEmpty || !isCopied) && (
          <footer>
            {isCopied
              ? 'Copié sur le serveur : tu le retrouveras sur un autre téléphone.'
              : 'Gardé sur ce téléphone, pas encore copié sur le serveur. Ce sera fait tout seul dès qu’il répond.'}
          </footer>
        )}
      </main>
    </>
  );
}

interface LineData {
  id: string;
  entry: Entry;
  /** Null when its source no longer gives it. */
  found: Found | null;
  isOver: boolean;
  rank: string;
}

function toLine(id: string, entry: Entry, o: Opportunity | undefined, center: Point | null, now: string): LineData {
  if (!o) return { id, entry, found: null, isOver: true, rank: `4${entry.name}` };
  const { when, ...match } = outlook(o, { start: now, end: `${dayOf(now)}T23:59` }, now);
  const found = { opportunity: o, km: center && distance(center, o.place), ...match, axis: null, isLiked: false, points: 0 };
  const start = match.slot && firstMinute(match.slot.start);
  const rank = when === 'over' ? `3${start}` : start ? `1${start < now ? now : start}` : `2${o.name}`;
  return { id, entry, found, isOver: when === 'over', rank };
}

function Line({ id, entry, found, isOver, now }: LineData & { now: string }) {
  const note = entry.note.trim() && <p className="note">{entry.note}</p>;
  if (found) {
    const firstDay = dayOf(isOver ? found.slot!.start : now);
    return <Row found={found} isOneDay={false} firstDay={firstDay} isOver={isOver}>{note}</Row>;
  }
  const remove = () => {
    if (note && !window.confirm('Retirer aussi la note ?')) return;
    notebookStore.set(write(notebookStore.get(), { id, name: entry.name }, { favourite: false, done: false, note: '' }));
  };
  return (
    <li className="gone">
      <div>
        <strong>{entry.name}</strong>
        <small>Sa source ne le donne plus</small>
        {note}
      </div>
      <button className="link" onClick={remove}>Retirer</button>
    </li>
  );
}
