import { useState, type ReactNode } from 'react';

const COPY = [
  {
    title: 'İstasyonları haritada gör',
    body: 'Yakınındaki şarj noktalarını tek haritada bul. AC ya da DC seçerek listeyi sadeleştir.',
  },
  {
    title: 'Bir kez kaydet, saniyede ekle',
    body: 'Aracını bir kez kaydet. Şarjdan sonra "Şarj Ettim"e dokun, kaydın saniyeler içinde hazır.',
  },
  {
    title: 'Diğer sürücülerin deneyimi',
    body: 'Hangi araç, hangi soketle sorunsuz şarj etti ya da sorun yaşadı; tek bakışta gör.',
  },
  {
    title: 'Harcamanı araç bazında izle',
    body: 'Her aracın için toplam kWh ve TL harcamanı sade bir özette takip et.',
  },
  {
    title: 'Şarjların takvimde',
    body: 'Kaydettiğin şarjlar takvimde günlere işlenir. Geçmişine gün gün bakabilirsin.',
  },
] as const;

function MapBg() {
  return (
    <>
      <div className="ob-map" />
      <div className="ob-road" style={{ left: -20, top: 150, width: 360, height: 14, transform: 'rotate(-14deg)' }} />
      <div className="ob-road" style={{ left: 120, top: -20, width: 12, height: 360, transform: 'rotate(8deg)' }} />
      <div className="ob-road" style={{ left: -10, top: 240, width: 360, height: 10, transform: 'rotate(6deg)' }} />
      <div className="ob-road" style={{ left: 230, top: -10, width: 10, height: 360, transform: 'rotate(-4deg)' }} />
      <div className="ob-park" style={{ left: 20, top: 190, width: 80, height: 60 }} />
      <div className="ob-water" style={{ right: -30, bottom: -30, width: 120, height: 100 }} />
    </>
  );
}

function Art({ step }: { step: number }) {
  if (step === 1) {
    return (
      <div className="ob-art">
        <div className="ob-art-in">
          <MapBg />
          <div className="ob-fchips">
            <span className="ob-fchip">Tümü</span>
            <span className="ob-fchip ac">
              <span className="dt" />
              AC
            </span>
            <span className="ob-fchip dc on">
              <span className="dt" />
              DC
            </span>
          </div>
          <span className="ob-pin dc" style={{ left: 70, top: 110 }} />
          <span className="ob-pin dc sel" style={{ left: 180, top: 170 }} />
          <span className="ob-pin dc" style={{ left: 262, top: 96 }} />
          <span className="ob-pin dc" style={{ left: 84, top: 262 }} />
          <span className="ob-pin dc" style={{ left: 236, top: 250 }} />
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="ob-art">
        <div className="ob-art-in">
          <MapBg />
          <span className="ob-pin dc" style={{ left: 64, top: 80 }} />
          <span className="ob-pin ac" style={{ left: 250, top: 70 }} />
          <span className="ob-pin dc" style={{ left: 270, top: 150 }} />
          <div className="ob-preview" style={{ left: 24, right: 24, top: 96, padding: '18px 18px 16px' }}>
            <div className="ob-lbl">Aracın</div>
            <div className="ob-fld">
              <span>Togg T10X</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 14 }}>
              <div className="ob-fld" style={{ justifyContent: 'center', gap: 6 }}>
                <b className="num">112</b>
                <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>kW</span>
              </div>
              <div className="ob-fld" style={{ justifyContent: 'center', gap: 6 }}>
                <b className="num">320</b>
                <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>TL</span>
              </div>
            </div>
          </div>
          <div className="ob-pill-cta">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M13 2 4 13.5h6.5L9.5 22 19 10h-6.5L13 2z" />
            </svg>
            Şarj Ettim
          </div>
        </div>
      </div>
    );
  }

  if (step === 3) {
    const row = (car: string, time: string, ok: boolean, open = false, mine = false) => (
      <div
        key={`${car}-${time}`}
        style={{
          padding: '10px 12px',
          borderRadius: 14,
          marginTop: 8,
          ...(mine
            ? { background: 'var(--primary-soft)', boxShadow: 'inset 3px 0 0 var(--primary)' }
            : { borderBottom: '1px solid var(--border)' }),
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ flex: 1, fontSize: 14, whiteSpace: 'nowrap' }}>{car}</b>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{time}</span>
          <span className={`ob-st ${ok ? 'ok' : 'bad'}`}>{ok ? 'Sorunsuz' : 'Sorun yaşadı'}</span>
        </div>
        {open ? (
          <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: 14 }}>
            <span className="ob-sock dc">DC CCS</span>
            <b className="num">95 kW</b>
            <b className="num">290 TL</b>
          </div>
        ) : null}
      </div>
    );
    return (
      <div className="ob-art">
        <div className="ob-art-in">
          <div style={{ position: 'absolute', inset: 0, zIndex: -1, background: 'var(--surface)' }} />
          <div style={{ padding: '20px 16px' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 19 }}>Park Türk Kadıköy</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>ZES · Kadıköy</div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 18 }}>Bu istasyondaki şarjlar</div>
            {row('Togg T10X', 'Bugün 14:32', true, false, true)}
            {row('Tesla Model Y', 'Dün 19:05', true)}
            {row('Togg T10X', '17 Ara', false, true, true)}
          </div>
        </div>
      </div>
    );
  }

  if (step === 4) {
    const spend = [
      ['Park Türk Kadıköy', '112 kW', '320 TL'],
      ['Göztepe Şehir Hastanesi', '120 kW', '322 TL'],
      ['Optimist Residence Fikirtepe', '22 kW', '138 TL'],
    ];
    return (
      <div className="ob-art">
        <div className="ob-art-in">
          <div style={{ position: 'absolute', inset: 0, zIndex: -1, background: 'var(--bg)' }} />
          <div style={{ padding: '22px 18px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 16,
                background: 'var(--surface)',
              }}
            >
              <span
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: 'var(--surface-2)',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M5 16v-3l2-5h10l2 5v3" />
                  <path d="M3 16h18v3H3z" />
                  <circle cx="7" cy="16" r="1" />
                  <circle cx="17" cy="16" r="1" />
                </svg>
              </span>
              <span>
                <b style={{ display: 'block', fontSize: 15 }}>Togg T10X</b>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>DC CCS · AC Type 2</span>
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
              <div style={{ padding: '16px 12px', borderRadius: 18, background: 'var(--surface)' }}>
                <div className="num" style={{ fontFamily: 'var(--font-display)', fontSize: 25, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  1.840 <small style={{ fontSize: 13, color: 'var(--text-secondary)' }}>kWh</small>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>Toplam şarj</div>
              </div>
              <div style={{ padding: '16px 12px', borderRadius: 18, background: 'var(--surface)' }}>
                <div className="num" style={{ fontFamily: 'var(--font-display)', fontSize: 25, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  4.120 <small style={{ fontSize: 13, color: 'var(--text-secondary)' }}>TL</small>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>Toplam TL</div>
              </div>
            </div>
            <div style={{ marginTop: 14, padding: '4px 12px', borderRadius: 18, background: 'var(--surface)' }}>
              {spend.map((item) => (
                <div
                  key={item[0]}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: 13,
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap' }}>{item[0]}</span>
                  <span className="num" style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap', fontSize: 12 }}>
                    {item[1]} · {item[2]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const marks: Record<number, string> = { 3: 'ok', 6: 'ok', 9: 'bad', 12: 'ok', 15: 'ok', 17: 'ok', 20: 'ok', 21: 'today' };
  const days: ReactNode[] = [<span key="e1" />, <span key="e2" />];
  for (let day = 1; day <= 31; day += 1) {
    const mark = marks[day];
    days.push(
      <span
        key={day}
        style={{
          position: 'relative',
          display: 'grid',
          placeItems: 'center',
          height: 30,
          borderRadius: 10,
          fontSize: 13,
          ...(day === 17 ? { background: 'var(--primary-soft)', fontWeight: 700 } : {}),
        }}
      >
        {day}
        {mark && mark !== 'today' ? (
          <i
            style={{
              position: 'absolute',
              bottom: 3,
              width: 5,
              height: 5,
              borderRadius: '50%',
              background: mark === 'bad' ? 'var(--bad)' : 'var(--primary)',
            }}
          />
        ) : null}
      </span>,
    );
  }

  return (
    <div className="ob-art">
      <div className="ob-art-in">
        <div style={{ position: 'absolute', inset: 0, zIndex: -1, background: 'var(--bg)' }} />
        <div style={{ padding: '18px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <b style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>Aralık 2026</b>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>7 şarj</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 0, marginTop: 10, textAlign: 'center' }}>
            {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((label) => (
              <span key={label} style={{ fontSize: 11, color: 'var(--text-muted)', paddingBottom: 4 }}>
                {label}
              </span>
            ))}
            {days}
          </div>
          <div
            style={{
              marginTop: 10,
              padding: '10px 14px',
              borderRadius: 16,
              background: 'var(--surface)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 12, whiteSpace: 'nowrap' }}>17 Aralık · Park Türk Kadıköy</b>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Togg T10X · 95 kW · 290 TL</span>
            </span>
            <span className="ob-st ok" style={{ flex: 'none' }}>Sorunsuz</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Onboarding({
  onSkip,
  onRegister,
}: {
  onSkip: () => void;
  onRegister: () => void;
}) {
  const [step, setStep] = useState(1);
  function next() {
    if (step === 5) onRegister();
    else setStep((current) => current + 1);
  }

  return (
    <div className="app">
      <div className="screen ob">
        <button className="ob-skip" type="button" onClick={onSkip}>
          Atla
        </button>
        <div className="ob-stage">
          <div className="ob-card">
            <div className="ob-viewport">
              <div className="ob-track" style={{ transform: `translateX(-${(step - 1) * 20}%)` }}>
                {COPY.map((item, index) => {
                  const n = index + 1;
                  const active = step === n;
                  return (
                    <div className="ob-slide" key={item.title} aria-hidden={!active}>
                      <div className="ob-artwrap">
                        <Art step={n} />
                      </div>
                      <div className="ob-copy">
                        <div className="ob-step">{n} / 5</div>
                        <h1 className="ob-h">{item.title}</h1>
                        <p className="ob-p">{item.body}</p>
                      </div>
                      <div className="ob-foot">
                        <div className="ob-dots" aria-label={`Adım ${n} / 5`}>
                          {[1, 2, 3, 4, 5].map((dot) => (
                            <i key={dot} className={dot === n ? 'on' : undefined} />
                          ))}
                        </div>
                        <button className="btn primary" type="button" onClick={next} tabIndex={active ? 0 : -1}>
                          {n === 5 ? 'Aracımı kaydet' : 'Devam'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
