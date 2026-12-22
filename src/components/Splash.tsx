import { useEffect, useState } from 'react';
import logoIcon from '../assets/logo-ikon.svg';

const SPLASH_HOLD_MS = 1000;
const SPLASH_FADE_MS = 200;
const SPLASH_REDUCED_MS = 150;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const reduced = prefersReducedMotion();
    const hold = reduced ? 0 : SPLASH_HOLD_MS;
    const fade = reduced ? SPLASH_REDUCED_MS : SPLASH_FADE_MS;
    const leaveTimer = window.setTimeout(() => setLeaving(true), hold);
    const doneTimer = window.setTimeout(onDone, hold + fade);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div className={`splash${leaving ? ' leaving' : ''}`} role="status" aria-live="polite" aria-label="Şarj Takip">
      <div className="splash-logo">
        <img className="splash-icon" src={logoIcon} alt="" width={112} height={112} />
        <div className="splash-name">Şarj Takip</div>
      </div>
      <div className="splash-bar" aria-hidden="true">
        <i />
      </div>
    </div>
  );
}
