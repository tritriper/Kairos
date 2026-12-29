import { useState } from 'react';
import { isOn, LABELS, LOWEST, MAX_AXES, MIN_AXES, NEUTRAL, setLevel, toggle, toggleAxis, type InterestKey, type Interests } from './interests.ts';
import { Radar } from './Radar.tsx';

const MODES = { radar: 'Araignée', steps: 'Crans', choice: 'Choisir' } as const;
const HINTS: Record<keyof typeof MODES, string> = {
  radar: 'Glisse dans un secteur. Au centre, ou en touchant le nom : coupé.',
  steps: 'Touche un cran. Le 1, ou le nom : coupé.',
  choice: `De ${MIN_AXES} à ${MAX_AXES} sur l’araignée. Les autres comptent pour ${NEUTRAL}.`,
};
const KEYS = Object.keys(LABELS) as InterestKey[];

interface Props {
  interests: Interests;
  onChange: (interests: Interests) => void;
}

/** What each interest is worth. The list below follows at once. */
export function InterestsPanel({ interests, onChange }: Props) {
  const [mode, setMode] = useState<keyof typeof MODES>('radar');
  const isFull = interests.axes.length >= MAX_AXES;
  return (
    <section className="interests" aria-label="Mes intérêts">
      <div className="tabs">
        {Object.entries(MODES).map(([key, label]) => (
          <button key={key} aria-pressed={mode === key} onClick={() => setMode(key as keyof typeof MODES)}>{label}</button>
        ))}
      </div>
      {mode === 'radar' && <Radar interests={interests} onChange={onChange} />}
      {mode === 'steps' && interests.axes.map(({ key, level }) => {
        const on = isOn(interests, key);
        return (
          <div className="steps" role="group" aria-label={LABELS[key]} key={key}>
            <button className={on ? '' : 'off'} aria-pressed={on} onClick={() => onChange(toggle(interests, key))}>
              {LABELS[key]}
            </button>
            {[1, 2, 3, 4, 5].map((step) => (
              <button
                key={step}
                className="step"
                aria-label={step === LOWEST ? `niveau ${step}, coupé` : `niveau ${step}`}
                aria-pressed={step === level && (on || step === LOWEST)}
                onClick={() => onChange(setLevel(interests, key, step))}
              >
                <span>{step}</span>
              </button>
            ))}
          </div>
        );
      })}
      {mode === 'choice' && (
        <ul className="choice">
          {KEYS.map((key) => {
            const isChosen = interests.axes.some((axis) => axis.key === key);
            return (
              <li key={key}>
                <button
                  aria-pressed={isChosen}
                  disabled={isChosen ? interests.axes.length <= MIN_AXES : isFull}
                  onClick={() => onChange(toggleAxis(interests, key))}
                >
                  {LABELS[key]}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="hint">
        {mode === 'choice' && isFull ? 'L’araignée est pleine : retire un intérêt pour en ajouter un autre.' : HINTS[mode]}
      </p>
    </section>
  );
}
