import { Dices, Pause, Play, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useI18n } from '@/i18n';
import { cx } from '@/lib/utils';
import { loadToyState, saveToyState } from './toys/storage';
import type { ToyProps } from './toys/types';

const STEPS = 8;
const BPM_MIN = 80;
const BPM_MAX = 160;

const ROWS = [
  { key: 'kick', label: 'KICK', color: '#b8c7e6', chance: 0.28 },
  { key: 'snare', label: 'SNARE', color: '#d3b9d9', chance: 0.18 },
  { key: 'hat', label: 'HAT', color: '#b9d8e8', chance: 0.42 },
  { key: 'clap', label: 'CLAP', color: '#e6b8a4', chance: 0.12 },
] as const;

function initialPattern() {
  return ROWS.map((row, rowIndex) =>
    Array.from({ length: STEPS }, (_value, step) => {
      if (rowIndex === 0) return step === 0 || step === 4;
      if (rowIndex === 1) return step === 2 || step === 6;
      if (rowIndex === 2) return step % 2 === 0;
      return step === 7;
    }),
  );
}

export function BeatPad({ active = true }: Partial<ToyProps>) {
  const { t } = useI18n();
  const saved = useRef(
    loadToyState<{ pattern: boolean[][]; bpm: number } | null>('beatpad', null),
  );
  const [pattern, setPattern] = useState<boolean[][]>(
    () => saved.current?.pattern ?? initialPattern(),
  );
  const [playing, setPlaying] = useState(false);
  const [bpm, setBpm] = useState(() => saved.current?.bpm ?? 112);
  const [currentStep, setCurrentStep] = useState(-1);
  const patternRef = useRef(pattern);
  const audioRef = useRef<AudioContext | null>(null);
  const noiseRef = useRef<AudioBuffer | null>(null);

  useEffect(() => {
    patternRef.current = pattern;
  }, [pattern]);

  useEffect(() => {
    saveToyState('beatpad', { pattern, bpm });
  }, [pattern, bpm]);

  useEffect(() => {
    if (!active) setPlaying(false);
  }, [active]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        void audioRef.current.close();
        audioRef.current = null;
      }
    };
  }, []);

  const ensureAudio = () => {
    if (!audioRef.current) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioRef.current = new Ctor();
    }
    if (audioRef.current.state === 'suspended') void audioRef.current.resume();
    return audioRef.current;
  };

  const noise = (ctx: AudioContext) => {
    if (noiseRef.current) return noiseRef.current;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseRef.current = buffer;
    return buffer;
  };

  const trigger = (rowIndex: number) => {
    if (!active) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const time = ctx.currentTime + 0.01;
    const key = ROWS[rowIndex].key;

    if (key === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, time);
      osc.frequency.exponentialRampToValueAtTime(48, time + 0.22);
      gain.gain.setValueAtTime(0.48, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.32);
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = noise(ctx);
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (key === 'snare') {
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.7;
      gain.gain.setValueAtTime(0.22, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(time);
      source.stop(time + 0.2);
    } else if (key === 'hat') {
      filter.type = 'highpass';
      filter.frequency.value = 7200;
      gain.gain.setValueAtTime(0.1, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(time);
      source.stop(time + 0.08);
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = 1500;
      filter.Q.value = 1.2;
      gain.gain.setValueAtTime(0.18, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(time);
      source.stop(time + 0.17);
    }
  };

  useEffect(() => {
    if (!playing || !active) {
      setCurrentStep(-1);
      return;
    }
    ensureAudio();
    let step = 0;
    const tick = () => {
      setCurrentStep(step);
      const grid = patternRef.current;
      ROWS.forEach((_row, rowIndex) => {
        if (grid[rowIndex]?.[step]) trigger(rowIndex);
      });
      step = (step + 1) % STEPS;
    };
    tick();
    const interval = window.setInterval(tick, 60_000 / bpm / 4);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, bpm, active]);

  const toggleStep = (rowIndex: number, step: number) => {
    const next = pattern.map((row, index) =>
      index === rowIndex ? row.map((value, position) => (position === step ? !value : value)) : row,
    );
    setPattern(next);
    if (!pattern[rowIndex][step]) trigger(rowIndex);
  };

  const randomise = () => {
    const next = ROWS.map((row) =>
      Array.from({ length: STEPS }, () => Math.random() < row.chance),
    );
    setPattern(next);
    setPlaying(false);
  };

  const clear = () => {
    setPattern(ROWS.map(() => Array.from({ length: STEPS }, () => false)));
    setPlaying(false);
  };

  return (
    <article className="toy-card beat-widget">
      <div className="toy-card__head mono">
        <span className="toy-card__tag">
          <span className="status-dot" /> {t.toys.beat.eyebrow}
        </span>
        <span>TOY / 07</span>
      </div>

      <div className="beat-widget__head">
        <div>
          <h3>{t.toys.beat.title}</h3>
          <p>{t.toys.beat.intro}</p>
        </div>
        <button
          type="button"
          className={cx('beat-play', playing && 'is-playing')}
          onClick={() => {
            setPlaying((value) => !value);
            ensureAudio();
          }}
          aria-label={playing ? t.toys.beat.stop : t.toys.beat.play}
        >
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          <span>{playing ? t.toys.beat.stop : t.toys.beat.play}</span>
        </button>
      </div>

      <div className="beat-widget__controls">
        <label className="beat-tempo">
          <span className="mono">{t.toys.beat.tempo}</span>
          <input
            type="range"
            min={BPM_MIN}
            max={BPM_MAX}
            value={bpm}
            onChange={(event) => setBpm(Number(event.target.value))}
          />
          <span className="mono beat-tempo__value">{bpm}</span>
        </label>
        <div className="beat-tools">
          <button type="button" onClick={randomise} className="beat-tool" title={t.toys.beat.random}>
            <Dices size={14} /> <span>{t.toys.beat.random}</span>
          </button>
          <button type="button" onClick={clear} className="beat-tool" title={t.toys.beat.clear}>
            <Trash2 size={13} /> <span>{t.toys.beat.clear}</span>
          </button>
        </div>
      </div>

      <div className="beat-grid" role="group" aria-label={t.toys.beat.title}>
        {ROWS.map((row, rowIndex) => (
          <div className="beat-row" key={row.key}>
            <button
              type="button"
              className="beat-row__label"
              onClick={() => trigger(rowIndex)}
              title={`Preview ${row.label}`}
            >
              <span className="beat-row__dot" style={{ background: row.color }} />
              {row.label}
            </button>
            <div className="beat-row__steps">
              {Array.from({ length: STEPS }, (_value, step) => {
                const active = pattern[rowIndex][step];
                return (
                  <button
                    type="button"
                    key={step}
                    className={cx(
                      'beat-step',
                      active && 'is-on',
                      currentStep === step && 'is-current',
                    )}
                    style={{ '--step-color': row.color } as CSSProperties}
                    onClick={() => toggleStep(rowIndex, step)}
                    aria-label={`${row.label} step ${step + 1}`}
                    aria-pressed={active}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="beat-widget__foot mono">
        <span><Volume2 size={11} aria-hidden="true" /> {t.toys.beat.hint}</span>
        <span>{String(bpm).padStart(3, '0')} BPM / {STEPS} STEPS</span>
      </div>
    </article>
  );
}
