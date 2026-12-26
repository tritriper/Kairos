import { useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { toNzLocal } from '../../shared/nz-time.ts';
import type { Opportunity } from '../../shared/opportunity.ts';
import { TAGS, TYPES } from '../../shared/vocabulary.ts';
import { useOpportunities } from '../data.tsx';
import { addDays, dayOf, lastMinuteOf, type Slot } from './days.ts';
import { mainAxis } from './interests.ts';
import { interestsStore } from './interests-store.ts';
import { Lead } from './Lead.tsx';
import { geoUrl, mapsUrl } from './links.ts';
import { likedKeys, mainKey, write } from './notebook.ts';
import { notebookStore } from './notebook-store.ts';
import { Warnings } from './Row.tsx';
import { distance, possible } from './select.ts';
import { dayText, distanceText, durationText, priceText, rangeText, slotText, whyText } from './texts.ts';
import { useView } from './use-view.ts';

const DATES_SHOWN = 5;

/** Everything known about one opportunity, where it comes from, and what the person keeps about it. */
export function Detail() {
  const all = useOpportunities();
  const { id } = useParams();
  const o = all.find((one) => one.id === id);
  const navigate = useNavigate();
  const { key, search } = useLocation();
  // Back to the same line of the list; opened from a link, there is nothing to go back to.
  const leave = () => (key === 'default' ? navigate({ pathname: '/', search }) : navigate(-1));
  return (
    <>
      <header className="bar">
        <button className="link" onClick={() => void leave()}>Retour</button>
      </header>
      <main className="detail">
        {o ? <Sheet key={o.id} opportunity={o} all={all} /> : <p className="notice">Cette fiche n’existe plus. Sa source ne la donne peut-être plus.</p>}
      </main>
    </>
  );
}

function Sheet({ opportunity: o, all }: { opportunity: Opportunity; all: Opportunity[] }) {
  const { center, now, range } = useView();
  const interests = interestsStore.use();
  const notebook = notebookStore.use();
  const entry = notebook[o.id];
  const liked = useMemo(() => likedKeys(notebook, all), [notebook, all]);

  const asked = useMemo(() => possible(o, range), [o, range]);
  // Not in the chosen range: the next time, within a year.
  const next = useMemo(
    () => asked ?? possible(o, { start: now, end: `${addDays(dayOf(now), 365)}T23:59` }),
    [asked, o, now],
  );
  const km = center && distance(center, o.place);
  const found = {
    opportunity: o,
    km,
    slot: null,
    otherDays: 0,
    rarity: 0 as const,
    doubts: [],
    ...next,
    axis: mainAxis(interests, o),
    isLiked: !entry?.favourite && liked.has(mainKey(o)),
  };
  const firstDay = dayOf(asked ? range.start : now);
  const why = whyText(found);
  const facts = [
    TYPES[o.type],
    o.minutes && durationText(o.minutes),
    found.slot && slotText(found.slot, firstDay),
    o.place.name,
    found.slot && km !== null && `${o.place.exact ? '' : 'env. '}${distanceText(km)}`,
    priceText(o.price) ?? 'prix inconnu',
  ].filter((fact) => typeof fact === 'string');
  const keep = (part: Parameters<typeof write>[2]) => notebookStore.set(write(notebookStore.get(), o, part));

  return (
    <article>
      <div className="top">
        <Lead found={found} isOneDay={false} firstDay={firstDay} />
        <h1>{o.name}</h1>
        <a className="maps" href={mapsUrl(o)} target="_blank" rel="noreferrer">Maps</a>
      </div>
      <p className="facts">{[...new Set(facts)].map((fact) => <span key={fact}>{fact}</span>)}</p>
      <Warnings found={found} isOneDay={false} firstDay={firstDay} />
      {!asked && <p className="warn">Pas au moment choisi : {rangeText(range, now).toLowerCase()}</p>}
      {o.source.expiresAt.slice(0, 10) < dayOf(now) && <p className="warn">Information ancienne, à revérifier sur le site</p>}
      {!o.place.exact && <p className="quiet">Position de la ville, pas du lieu exact.</p>}

      <div className="marks">
        <button className="button" aria-pressed={entry?.favourite ?? false} onClick={() => keep({ favourite: !entry?.favourite })}>Favori</button>
        <button className="button" aria-pressed={entry?.done ?? false} onClick={() => keep({ done: !entry?.done })}>Fait</button>
        {why && <p className="quiet">{why}</p>}
      </div>

      {o.summary && <p className="summary-text">{o.summary}</p>}
      <When opportunity={o} now={now} />
      {o.time.kind === 'daylight' && (
        <p className="warn">
          Avant de partir : <a href={o.time.alertsUrl ?? 'https://www.doc.govt.nz/parks-and-recreation/know-before-you-go/alerts/'} target="_blank" rel="noreferrer">vérifier les alertes du DOC</a>
        </p>
      )}
      {(Object.keys(o.details).length > 0 || o.tags.length > 0) && (
        <dl>
          {Object.entries(o.details).map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{typeof value === 'boolean' ? (value ? 'oui' : 'non') : value.toLocaleString('fr')}</dd>
            </div>
          ))}
          {o.tags.length > 0 && <div><dt>Tags</dt><dd>{o.tags.map((tag) => TAGS[tag]).join(', ')}</dd></div>}
        </dl>
      )}

      <label className="field">
        Ma note
        <textarea rows={2} defaultValue={entry?.note} onChange={(event) => keep({ note: event.target.value })} />
      </label>

      <ul className="links">
        <li>
          <a href={o.source.url} target="_blank" rel="noreferrer">Voir sur {o.source.site}</a>
          <small>relevé le {dayText(toNzLocal(o.source.readAt))}</small>
        </li>
        {o.officialUrl && <li><a href={o.officialUrl} target="_blank" rel="noreferrer">Site officiel</a></li>}
        {o.place.exact && <li><a href={geoUrl(o)}>Ouvrir dans une autre app de carte</a></li>}
      </ul>
    </article>
  );
}

/** Dates still to come, or the opening hours. */
function When({ opportunity: { time }, now }: { opportunity: Opportunity; now: string }) {
  if (time.kind === 'recurring') return time.hours && <p>Horaires : {time.hours}</p>;
  if (time.kind !== 'dated') return null;
  const slots = time.slots.filter((slot) => lastMinuteOf(slot) >= now).toSorted((a, b) => (a.start < b.start ? -1 : 1));
  if (slots.length < 2) return null;
  return (
    <section>
      <h2>{slots.length} dates</h2>
      <ul>{slots.slice(0, DATES_SHOWN).map(dateLine)}</ul>
      {slots.length > DATES_SHOWN && (
        <details>
          <summary>{slots.length - DATES_SHOWN} de plus</summary>
          <ul>{slots.slice(DATES_SHOWN).map(dateLine)}</ul>
        </details>
      )}
    </section>
  );
}

function dateLine(slot: Slot) {
  const more = slotText(slot, dayOf(slot.start));
  return <li key={slot.start}><b>{dayText(slot.start)}</b>{more && `, ${more}`}</li>;
}
