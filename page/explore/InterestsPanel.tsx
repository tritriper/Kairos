import { useEffect, useRef, useState } from 'react';
import type { OpportunityType } from '../../shared/vocabulary.ts';
import { Icon } from '../Icon.tsx';
import { TypeIcon } from '../spacetime/TypeIcon.tsx';
import { detailsOf, FAMILY_KEYS, familyOf, LABELS, type Family, type InterestKey } from './families.ts';
import { follow, isApart, isOn, levelOf, setLevel, toggle, type Interests } from './interests.ts';
import { Radar } from './Radar.tsx';
import { typeText } from './texts.ts';

const MODES = { radar: 'Araignée', steps: 'Crans' } as const;
const HINTS: Record<keyof typeof MODES, string> = {
  radar: 'Glisse un point, touche un nom pour ses détails.',
  steps: 'Touche un cran, ou un nom pour ses détails.',
};

interface Props {
  interests: Interests;
  onChange: (interests: Interests) => void;
  /** Everything shows, whatever is set here. */
  everything: boolean;
  onEverything: (everything: boolean) => void;
  /** Those there are around here in this range, on or off. */
  types: OpportunityType[];
  onType: (type: OpportunityType) => void;
}

/** What the signs mean, where nothing can be turned off. */
export const Legend = ({ types }: Pick<Props, 'types'>) => (
  <ul className="types" aria-label="Légende">
    {types.map((type) => <li key={type}><TypeIcon type={type} />{typeText(type, 2)}</li>)}
  </ul>
);

/** What the signs mean, and what each interest is worth. The page below follows at once. */
export function InterestsPanel({ interests, onChange, everything, onEverything, types, onType }: Props) {
  const [mode, setMode] = useState<keyof typeof MODES>('radar');
  const [open, setOpen] = useState<Family | null>(null);
  const touch = (family: Family) => setOpen(open === family ? null : family);
  const branch = (family: Family) => (
    <Branch key={family} family={family} interests={interests} onChange={onChange} isOpen={open === family} onOpen={() => touch(family)} />
  );
  return (
    <section className={`interests ${everything ? 'asleep' : ''}`} aria-label="Mes intérêts">
      <div className="types" role="group" aria-label="Types">
        {types.map((type) => (
          <button key={type} aria-pressed={everything || isOn(interests, type)} onClick={() => onType(type)}>
            <TypeIcon type={type} />{typeText(type, 2)}
          </button>
        ))}
      </div>
      <div className="tabs">
        {Object.entries(MODES).map(([key, label]) => (
          <button key={key} aria-pressed={mode === key} onClick={() => setMode(key as keyof typeof MODES)}>{label}</button>
        ))}
        <button className="everything" role="switch" aria-checked={everything} onClick={() => onEverything(!everything)}>Tout</button>
      </div>
      <p className="hint" role="status">
        {everything ? 'Tout s’affiche. Tes réglages sont gardés : touche « Tout » pour les retrouver.' : HINTS[mode]}
      </p>
      {mode === 'radar' && <Radar interests={interests} onChange={onChange} open={open} onOpen={touch} />}
      {mode === 'radar' ? open && branch(open) : FAMILY_KEYS.map(branch)}
    </section>
  );
}

interface BranchProps extends Pick<Props, 'interests' | 'onChange'> {
  family: Family;
  isOpen: boolean;
  onOpen: () => void;
}

/** One family with its five steps, and its details once open. */
function Branch({ family, interests, onChange, isOpen, onOpen }: BranchProps) {
  const box = useRef<HTMLDivElement>(null);
  // Below the radar, the details may open out of sight.
  useEffect(() => {
    if (isOpen) box.current!.scrollIntoView({ block: 'nearest' });
  }, [isOpen]);
  const steps = (key: InterestKey) => <Steps of={key} interests={interests} onChange={onChange} />;
  const hasApart = detailsOf(family).some((detail) => isApart(interests, detail));
  return (
    <div className="branch" ref={box}>
      <div className="steps" role="group" aria-label={LABELS[family]}>
        <button className={`opens ${isOn(interests, family) ? '' : 'off'}`} aria-expanded={isOpen} onClick={onOpen}><span>{LABELS[family]}</span></button>
        {steps(family)}
      </div>
      {isOpen && (
        <>
          {detailsOf(family).map((detail) => (
            <div className="steps detail-steps" role="group" aria-label={LABELS[detail]} key={detail}>
              <span className={isOn(interests, detail) ? '' : 'off'}>{LABELS[detail]}</span>
              {steps(detail)}
            </div>
          ))}
          <p className="hint">
            {hasApart ? 'Plein : réglé à part. ' : 'Tout suit la famille. Touche un cran pour régler à part.'}
            {hasApart && <button className="link" onClick={() => onChange(follow(interests, family))}>Tout remettre avec la famille</button>}
          </p>
        </>
      )}
    </div>
  );
}

/** Off, then levels 2 to 5: the first level is the same as off. */
function Steps({ of: key, interests, onChange }: Pick<Props, 'interests' | 'onChange'> & { of: InterestKey }) {
  const on = isOn(interests, key);
  const level = levelOf(interests, key);
  const follows = familyOf(key) && !isApart(interests, key) ? 'follows' : '';
  return (
    <>
      <button className={`step ${follows}`} aria-label="coupé" aria-pressed={!on} onClick={() => onChange(toggle(interests, key))}>
        <span><Icon name="ban" /></span>
      </button>
      {[2, 3, 4, 5].map((step) => (
        <button
          key={step}
          className={`step ${follows}`}
          aria-label={`niveau ${step}`}
          aria-pressed={on && step === level}
          onClick={() => onChange(setLevel(interests, key, step))}
        >
          <span>{step}</span>
        </button>
      ))}
    </>
  );
}
