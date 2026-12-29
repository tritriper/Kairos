import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { toNzLocal } from '../../shared/nz-time.ts';
import type { Opportunity } from '../../shared/opportunity.ts';
import { TAGS, TYPES } from '../../shared/vocabulary.ts';
import { Back } from '../Back.tsx';
import { useIdeas } from '../data.tsx';
import { Icon, IconButton } from '../Icon.tsx';
import { openOn } from '../map/map-store.ts';
import { TypeIcon } from '../spacetime/TypeIcon.tsx';
import { writeView } from './address.ts';
import { Credit } from './Credit.tsx';
import { dayOf, lastMinuteOf, type Slot } from './days.ts';
import { byAnyId, linksOf, type Idea } from './ideas.ts';
import { hasWantedTag, isOn, mainAxis } from './interests.ts';
import { interestsStore } from './interests-store.ts';
import { Lead } from './Lead.tsx';
import { geoUrl, mapsUrl } from './links.ts';
import { entryOf, likedKeys, mainKey, write } from './notebook.ts';
import { notebookStore } from './notebook-store.ts';
import { distance, outlook } from './select.ts';
import {
  dayText, distanceText, durationText, endOfOngoing, hoursText, priceText, rangeText, slotText, warningTexts, whyText,
} from './texts.ts';
import { useView } from './use-view.ts';

const DATES_SHOWN = 5;
/** About five lines on a phone. */
const LONG_TEXT = 260;

/** Everything known about one opportunity, where it comes from, and what the person keeps about it. */
export function Detail() {
  const all = useIdeas();
  const { id } = useParams();
  // Links and favourites may name any of its sources.
  const o = useMemo(() => byAnyId(all).get(id!), [all, id]);
  const { search } = useLocation();
  return (
    <>
      <header className="bar">
        <Back />
        <Link className="icon-button" to={{ pathname: '/carnet', search }} aria-label="Carnet" title="Carnet"><Icon name="notebook" /></Link>
      </header>
      <main className="detail">
        {o ? <Sheet key={o.id} opportunity={o} all={all} /> : <p className="notice">Cette fiche n’existe plus. Sa source ne la donne peut-être plus.</p>}
      </main>
    </>
  );
}

function Sheet({ opportunity: o, all }: { opportunity: Idea; all: Idea[] }) {
  const { view, center, now, range } = useView();
  const interests = interestsStore.use();
  const notebook = notebookStore.use();
  const entry = entryOf(notebook, o);
  const links = useMemo(() => linksOf(o), [o]);
  const maybe = useMemo(() => all.filter((other) => o.maybe?.includes(other.id)), [all, o]);
  const { search } = useLocation();
  const liked = useMemo(() => likedKeys(notebook, all), [notebook, all]);

  const { when, ...match } = useMemo(() => outlook(o, range, now), [o, range, now]);
  const km = center && distance(center, o.place);
  const isLiked = !entry?.favourite && liked.has(mainKey(o));
  const found = { opportunity: o, km, ...match, axis: mainAxis(interests, o), isLiked };
  // What is over keeps its own date; what comes later is seen from today.
  const firstDay = when === 'asked' ? dayOf(range.start) : when === 'later' ? dayOf(now) : dayOf(found.slot!.start);
  const warnings = warningTexts(found, { firstDay, isOneDay: false });
  const facts = [
    o.minutes && durationText(o.minutes),
    found.slot && !endOfOngoing(found.slot, firstDay) && slotText(found.slot, firstDay),
    o.place.name,
    found.slot && km !== null && `${o.place.exact ? '' : 'env. '}${distanceText(km)}`,
    priceText(o.price) ?? 'prix inconnu',
  ].filter((fact) => typeof fact === 'string');
  const keep = (part: Parameters<typeof write>[2]) => notebookStore.set(write(notebookStore.get(), o, part, all));

  return (
    <article>
      <div className="top">
        <Lead found={found} isOneDay={false} firstDay={firstDay} />
        <h1>{o.name}</h1>
      </div>
      <p className="facts"><span><TypeIcon type={o.type} />{TYPES[o.type]}</span>{[...new Set(facts)].map((fact) => <span key={fact}>{fact}</span>)}</p>
      {warnings.length > 0 && <p className="warn">{warnings.join(', ')}</p>}
      {when === 'over' && <p className="warn">Terminé</p>}
      {when === 'later' && <p className="warn">Pas au moment choisi : {rangeText(range, now).toLowerCase()}</p>}
      {o.source.expiresAt.slice(0, 10) < dayOf(now) && <p className="warn">Information ancienne, à revérifier sur le site</p>}
      {!o.place.exact && <p className="quiet">Position approximative, pas celle du lieu exact.</p>}

      <div className="marks">
        <IconButton icon="star" label="Favori" className="boxed" aria-pressed={entry?.favourite ?? false} onClick={() => keep({ favourite: !entry?.favourite })} />
        <IconButton icon="check" label="Fait" className="boxed" aria-pressed={entry?.done ?? false} onClick={() => keep({ done: !entry?.done })} />
        <Link
          className="icon-button boxed" aria-label="Voir sur la carte" title="Voir sur la carte"
          to={{ pathname: '/', search: writeView({ ...view, display: 'map', panel: null }).toString() }} onClick={() => openOn(o.id)}
        >
          <Icon name="map" />
        </Link>
        <a className="icon-button boxed" aria-label="Y aller avec Google Maps" title="Y aller avec Google Maps" href={mapsUrl(o)} target="_blank" rel="noreferrer">
          <Icon name="navigate" />
        </a>
      </div>
      <p className="quiet">{whyText(found, !isOn(interests, o.type) || !hasWantedTag(interests, o))}</p>

      {o.summary && <About text={o.summary} />}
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
        <textarea rows={2} value={entry?.note ?? ''} onChange={(event) => keep({ note: event.target.value })} />
      </label>

      <ul className="links">
        {links.sources.map(({ id, site, url, readAt, conflict }) => (
          <li key={id}>
            <a href={url} target="_blank" rel="noreferrer"><Icon name="external" />{site}</a>
            <small>relevé le {dayText(toNzLocal(readAt), now)}</small>
            {conflict && <small className="warn">{conflict === 'days' ? 'donne d’autres dates' : 'donne une autre heure'}</small>}
          </li>
        ))}
        {links.official.map((url, index) => (
          <li key={url}><a href={url} target="_blank" rel="noreferrer"><Icon name="external" />{index === 0 ? 'Site officiel' : 'Autre lien'}</a></li>
        ))}
        {o.place.exact && <li><a href={geoUrl(o)}><Icon name="compass" />Ouvrir dans une autre app de carte</a></li>}
      </ul>
      {maybe.length > 0 && (
        <section>
          <h2>Peut-être le même événement</h2>
          <ul className="links">
            {maybe.map((other) => (
              <li key={other.id}>
                <Link to={{ pathname: `/fiche/${encodeURIComponent(other.id)}`, search }}>{other.name}</Link>
                <small>{other.source.site}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Credit ideas={[o, ...maybe]} />
    </article>
  );
}

/** The text of the site. A long one is cut, so that dates and details stay close. */
function About({ text }: { text: string }) {
  const [isOpen, setIsOpen] = useState(text.length <= LONG_TEXT);
  return (
    <div>
      <p className={isOpen ? 'about' : 'about cut'}>{text}</p>
      {!isOpen && <button className="link" onClick={() => setIsOpen(true)}>Lire la suite</button>}
    </div>
  );
}

/** Dates still to come, or the opening hours. */
function When({ opportunity: { time }, now }: { opportunity: Opportunity; now: string }) {
  if (time.kind === 'recurring') return time.hours && <p>Horaires : {hoursText(time.hours)}</p>;
  if (time.kind !== 'dated') return null;
  const slots = time.slots.filter((slot) => lastMinuteOf(slot) >= now).toSorted((a, b) => (a.start < b.start ? -1 : 1));
  if (slots.length < 2) return null;
  return (
    <section>
      <h2>{slots.length} dates</h2>
      <ul>{slots.slice(0, DATES_SHOWN).map((slot) => dateLine(slot, now))}</ul>
      {slots.length > DATES_SHOWN && (
        <details>
          <summary>{slots.length - DATES_SHOWN} de plus</summary>
          <ul>{slots.slice(DATES_SHOWN).map((slot) => dateLine(slot, now))}</ul>
        </details>
      )}
    </section>
  );
}

function dateLine(slot: Slot, now: string) {
  const more = slotText(slot, dayOf(slot.start));
  return <li key={slot.start}><b>{dayText(slot.start, now)}</b>{more && `, ${more}`}</li>;
}
