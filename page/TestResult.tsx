import type { OptionalField, Rejection, TestReport } from '../shared/api.ts';
import type { Opportunity } from '../shared/opportunity.ts';
import { TAGS, TYPES } from '../shared/vocabulary.ts';

const FIELDS: Record<OptionalField, string> = {
  summary: 'Description',
  position: 'Position exacte',
  hours: 'Horaires',
  minutes: 'Durée',
  price: 'Prix',
  interest: 'Intérêt',
  details: 'Détails',
  officialUrl: 'Lien officiel',
};

/** What « Tester » brought back: a real example, the fields found, the error. */
export function TestResult({ report }: { report: TestReport }) {
  if (report.error) return <p className="warn" role="alert">{report.error}</p>;
  return (
    <section aria-live="polite">
      <h3>Test : {report.kept} sur {report.read} utilisables</h3>
      {report.example && <Example opportunity={report.example} />}
      {report.kept > 0 && <ul className="fields">
        {report.fields.map((field) => (
          <li key={field.name} className={field.filled === 0 ? 'none' : ''}>
            {FIELDS[field.name]} <b>{field.filled}/{report.kept}</b>
          </li>
        ))}
      </ul>}
      <Rejections rejected={report.rejected} />
    </section>
  );
}

/** What was refused, why, and the start of one refused item. */
export function Rejections({ rejected }: { rejected: Rejection[] }) {
  return (
    <ul className="rejections">
      {rejected.map((r) => (
        <li key={r.reason}>
          <span className="warn">{r.count} × {r.reason}</span>
          <code>{r.example}</code>
        </li>
      ))}
    </ul>
  );
}

function Example({ opportunity: o }: { opportunity: Opportunity }) {
  return (
    <article className="example">
      <h4>{o.name}</h4>
      <p className="facts">
        <span>{TYPES[o.type]}</span>
        <span>{o.place.name}</span>
        <span>{timeText(o.time)}</span>
        <span>{priceText(o.price)}</span>
      </p>
      {o.summary && <p>{o.summary}</p>}
      <dl>
        {o.tags.length > 0 && <Detail name="Tags" value={o.tags.map((tag) => TAGS[tag]).join(', ')} />}
        {Object.entries(o.details).map(([name, value]) => (
          <Detail key={name} name={name} value={typeof value === 'boolean' ? (value ? 'oui' : 'non') : String(value)} />
        ))}
        <Detail name="Position" value={`${o.place.lat.toFixed(4)}, ${o.place.lon.toFixed(4)}`} />
      </dl>
      <a href={o.source.url} target="_blank" rel="noreferrer">Voir sur {o.source.site}</a>
    </article>
  );
}

function Detail({ name, value }: { name: string; value: string }) {
  return <div><dt>{name}</dt><dd>{value}</dd></div>;
}

function timeText(time: Opportunity['time']): string {
  switch (time.kind) {
    case 'always': return 'toujours';
    case 'daylight': return 'de jour';
    case 'recurring': return time.hours ?? 'horaires à vérifier';
    case 'dated': return time.slots.map((s) => (s.end === null || s.start === s.end ? s.start : `${s.start} → ${s.end}`)).join(', ');
  }
}

function priceText(price: Opportunity['price']): string {
  if (price.kind === 'unknown') return 'prix inconnu';
  if (price.kind === 'free') return 'gratuit';
  const amounts = [...new Set([price.min, price.max])].filter((amount) => amount !== null);
  return amounts.length > 0 ? `${amounts.join(' à ')} NZ$` : 'payant';
}
