import { Link, useLocation } from 'react-router';
import type { Entry } from '../../shared/notebook.ts';
import { useIdeas } from '../data.tsx';
import { Credit } from './Credit.tsx';
import { dayOf, firstMinute } from './days.ts';
import type { Idea } from './ideas.ts';
import { pages, write, type Page } from './notebook.ts';
import { notebookStore, notebookSync } from './notebook-store.ts';
import { Row } from './Row.tsx';
import { lookUp, type Found, type Point } from './select.ts';
import { useView } from './use-view.ts';

const TITLES = { favourites: 'Favoris', done: 'Faits', notes: 'Avec une note' } as const;

/** What the person keeps: next dates first, then what is always there, then what is over. */
export function Notebook() {
  const all = useIdeas();
  const notebook = notebookStore.use();
  const isCopied = notebookSync.state.use() === 'copied';
  const { center, now } = useView();
  const { search } = useLocation();
  const byPage = pages(notebook, all);
  const shown = Object.values(byPage).flat().flatMap(({ idea }) => idea ?? []);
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
          const lines = entries.map((page) => toLine(page, center, now));
          return (
            <section key={key}>
              <div className="heading"><h2>{title} <span>{entries.length}</span></h2></div>
              <ol className="list">
                {lines.toSorted((a, b) => (a.rank < b.rank ? -1 : 1)).map((line) => <Line key={line.id} {...line} now={now} all={all} />)}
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
        <Credit ideas={shown} />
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

function toLine({ id, entry, idea: o }: Page, center: Point | null, now: string): LineData {
  if (!o) return { id, entry, found: null, isOver: true, rank: `4${entry.name}` };
  const { when, ...found } = lookUp(o, center, { start: now, end: `${dayOf(now)}T23:59` }, now);
  const start = found.slot && firstMinute(found.slot.start);
  const rank = when === 'over' ? `3${start}` : start ? `1${start < now ? now : start}` : `2${o.name}`;
  return { id, entry, found, isOver: when === 'over', rank };
}

function Line({ id, entry, found, isOver, now, all }: LineData & { now: string; all: Idea[] }) {
  const note = entry.note.trim() && <p className="note">{entry.note}</p>;
  if (found) {
    const firstDay = dayOf(isOver ? found.slot!.start : now);
    return <Row found={found} isOneDay={false} firstDay={firstDay} isOver={isOver}>{note}</Row>;
  }
  const remove = () => {
    if (note && !window.confirm('Retirer aussi la note ?')) return;
    notebookStore.set(write(notebookStore.get(), { id, name: entry.name }, { favourite: false, done: false, note: '' }, all));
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
