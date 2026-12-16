import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Piano.css';

interface KeyDef {
  note: string;
  freq: number;
  code: string;
  kbd: string;
  black: boolean;
  boundary?: number;
}

interface Voice {
  oscs: OscillatorNode[];
  gain: GainNode;
}

const SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  D: 2,
  'D#': 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  'G#': 8,
  A: 9,
  'A#': 10,
  B: 11,
};

function noteFrequency(note: string): number {
  const match = /^([A-G]#?)(\d)$/.exec(note);
  if (!match) return 440;
  const semitone = SEMITONES[match[1]] + (Number(match[2]) - 4) * 12;
  return 440 * 2 ** ((semitone - 9) / 12);
}

// Two octaves, C4 – B5.
// Lower octave: Z X C V B N M (white) + S D G H J (black).
// Upper octave: Q W E R T Y U (white) + 2 3 5 6 7 (black).
const WHITE_DEFS: Array<{ note: string; kbd: string; code: string }> = [
  { note: 'C4', kbd: 'Z', code: 'KeyZ' },
  { note: 'D4', kbd: 'X', code: 'KeyX' },
  { note: 'E4', kbd: 'C', code: 'KeyC' },
  { note: 'F4', kbd: 'V', code: 'KeyV' },
  { note: 'G4', kbd: 'B', code: 'KeyB' },
  { note: 'A4', kbd: 'N', code: 'KeyN' },
  { note: 'B4', kbd: 'M', code: 'KeyM' },
  { note: 'C5', kbd: 'Q', code: 'KeyQ' },
  { note: 'D5', kbd: 'W', code: 'KeyW' },
  { note: 'E5', kbd: 'E', code: 'KeyE' },
  { note: 'F5', kbd: 'R', code: 'KeyR' },
  { note: 'G5', kbd: 'T', code: 'KeyT' },
  { note: 'A5', kbd: 'Y', code: 'KeyY' },
  { note: 'B5', kbd: 'U', code: 'KeyU' },
];

const BLACK_DEFS: Array<{ note: string; kbd: string; code: string; boundary: number }> = [
  { note: 'C#4', kbd: 'S', code: 'KeyS', boundary: 1 },
  { note: 'D#4', kbd: 'D', code: 'KeyD', boundary: 2 },
  { note: 'F#4', kbd: 'G', code: 'KeyG', boundary: 4 },
  { note: 'G#4', kbd: 'H', code: 'KeyH', boundary: 5 },
  { note: 'A#4', kbd: 'J', code: 'KeyJ', boundary: 6 },
  { note: 'C#5', kbd: '2', code: 'Digit2', boundary: 8 },
  { note: 'D#5', kbd: '3', code: 'Digit3', boundary: 9 },
  { note: 'F#5', kbd: '5', code: 'Digit5', boundary: 11 },
  { note: 'G#5', kbd: '6', code: 'Digit6', boundary: 12 },
  { note: 'A#5', kbd: '7', code: 'Digit7', boundary: 13 },
];

const WHITE_KEYS: KeyDef[] = WHITE_DEFS.map((def) => ({
  ...def,
  freq: noteFrequency(def.note),
  black: false,
}));

const BLACK_KEYS: KeyDef[] = BLACK_DEFS.map((def) => ({
  ...def,
  freq: noteFrequency(def.note),
  black: true,
}));

const ALL_KEYS: KeyDef[] = [...WHITE_KEYS, ...BLACK_KEYS];
const KEY_BY_NOTE = new Map<string, KeyDef>(
  ALL_KEYS.map((key): [string, KeyDef] => [key.note, key]),
);
const KEY_BY_CODE = new Map<string, KeyDef>(
  ALL_KEYS.map((key): [string, KeyDef] => [key.code, key]),
);

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable === true
  );
}

export function Piano({ active }: ToyProps) {
  const { lang, s } = useToyText();
  const [activeNotes, setActiveNotes] = useState<Set<string>>(() => new Set());

  const activeRef = useRef(active);
  activeRef.current = active;

  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const voicesRef = useRef<Map<string, Voice>>(new Map());
  const pointersRef = useRef<Map<number, string>>(new Map());
  const heldCodesRef = useRef<Set<string>>(new Set());

  /** Create the AudioContext on the first real gesture, and resume it if needed. */
  const ensureContext = useCallback((): AudioContext | null => {
    let ctx = ctxRef.current;
    if (!ctx) {
      const Ctor = getAudioContextCtor();
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
      const master = ctx.createGain();
      master.gain.value = 0.4;

      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 5200;
      tone.Q.value = 0.4;

      master.connect(tone);
      tone.connect(ctx.destination);
      ctxRef.current = ctx;
      masterRef.current = master;
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().catch(() => undefined);
    }
    return ctx;
  }, []);

  const suspendContext = useCallback(() => {
    const ctx = ctxRef.current;
    if (ctx && ctx.state === 'running') {
      void ctx.suspend().catch(() => undefined);
    }
  }, []);

  const startNote = useCallback(
    (note: string) => {
      if (!activeRef.current) return;
      if (voicesRef.current.has(note)) return;
      const def = KEY_BY_NOTE.get(note);
      const ctx = ensureContext();
      const master = masterRef.current;
      if (!def || !ctx || !master) return;

      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.32, now + 0.02);
      gain.gain.setTargetAtTime(0.2, now + 0.02, 0.35);
      gain.connect(master);

      const makeOsc = (type: OscillatorType, frequency: number, level: number): OscillatorNode => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, now);
        const levelGain = ctx.createGain();
        levelGain.gain.value = level;
        osc.connect(levelGain);
        levelGain.connect(gain);
        osc.start(now);
        return osc;
      };

      // Triangle body + sine octave + soft sub give a warm electric-piano tone.
      const osc1 = makeOsc('triangle', def.freq, 0.72);
      const osc2 = makeOsc('sine', def.freq * 2, 0.16);
      const osc3 = makeOsc('sine', def.freq / 2, 0.12);

      voicesRef.current.set(note, { oscs: [osc1, osc2, osc3], gain });
      setActiveNotes((prev) => {
        if (prev.has(note)) return prev;
        const next = new Set(prev);
        next.add(note);
        return next;
      });
    },
    [ensureContext],
  );

  const stopNote = useCallback((note: string) => {
    const voice = voicesRef.current.get(note);
    if (!voice) return;
    voicesRef.current.delete(note);

    const ctx = ctxRef.current;
    const now = ctx ? ctx.currentTime : 0;
    const param = voice.gain.gain;
    try {
      if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
      else param.cancelScheduledValues(now);
      param.setTargetAtTime(0.0001, now, 0.055);
      for (const osc of voice.oscs) osc.stop(now + 0.34);
    } catch {
      // The context may already be closing; the voice is dropped either way.
    }
    window.setTimeout(() => {
      try {
        voice.gain.disconnect();
      } catch {
        // already disconnected
      }
    }, 440);

    setActiveNotes((prev) => {
      if (!prev.has(note)) return prev;
      const next = new Set(prev);
      next.delete(note);
      return next;
    });
  }, []);

  const stopAllNotes = useCallback(() => {
    pointersRef.current.clear();
    heldCodesRef.current.clear();
    for (const note of Array.from(voicesRef.current.keys())) stopNote(note);
  }, [stopNote]);

  /** Stop sounding notes, then suspend the context once release tails have faded. */
  const pauseAudio = useCallback(() => {
    const hadVoices = voicesRef.current.size > 0;
    stopAllNotes();
    if (!hadVoices) {
      suspendContext();
      return;
    }
    window.setTimeout(() => {
      if (voicesRef.current.size > 0) return;
      const ctx = ctxRef.current;
      if (ctx && ctx.state === 'running') {
        void ctx.suspend().catch(() => undefined);
      }
    }, 380);
  }, [stopAllNotes, suspendContext]);

  /** A note stays alive while any pointer or keyboard key still holds it. */
  const noteStillHeld = (note: string): boolean => {
    for (const held of pointersRef.current.values()) {
      if (held === note) return true;
    }
    for (const code of heldCodesRef.current) {
      if (KEY_BY_CODE.get(code)?.note === note) return true;
    }
    return false;
  };

  // Pause everything while the card is out of view.
  useEffect(() => {
    if (active) return;
    pauseAudio();
  }, [active, pauseAudio]);

  // Release notes when the window loses focus or the tab is hidden.
  useEffect(() => {
    const handleBlur = () => pauseAudio();
    const handleVisibility = () => {
      if (document.hidden) pauseAudio();
    };
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [pauseAudio]);

  // Keyboard playing: mapped physical keys (Z-row / Q-row + digits).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeRef.current) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const def = KEY_BY_CODE.get(e.code);
      if (!def) return;
      e.preventDefault();
      heldCodesRef.current.add(e.code);
      startNote(def.note);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const def = KEY_BY_CODE.get(e.code);
      if (!def) return;
      heldCodesRef.current.delete(e.code);
      if (!noteStillHeld(def.note)) stopNote(def.note);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [startNote, stopNote]);

  // Tear down the audio graph on unmount.
  useEffect(
    () => () => {
      pointersRef.current.clear();
      heldCodesRef.current.clear();
      for (const voice of voicesRef.current.values()) {
        try {
          for (const osc of voice.oscs) osc.stop();
        } catch {
          // already stopped
        }
        try {
          voice.gain.disconnect();
        } catch {
          // already disconnected
        }
      }
      voicesRef.current.clear();
      const ctx = ctxRef.current;
      ctxRef.current = null;
      masterRef.current = null;
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => undefined);
      }
    },
    [],
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, note: string) => {
    if (!activeRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    pointersRef.current.set(e.pointerId, note);
    startNote(note);
  };

  const releasePointer = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const note = pointersRef.current.get(e.pointerId);
    if (!note) return;
    pointersRef.current.delete(e.pointerId);
    if (!noteStillHeld(note)) stopNote(note);
  };

  const t = {
    name: lang === 'zh' ? '钢琴' : lang === 'yue' ? '鋼琴' : 'Piano',
    freePlay: lang === 'zh' ? '自由弹奏' : lang === 'yue' ? '自由彈奏' : 'Free play',
    hint:
      lang === 'zh'
        ? '点击琴键，或用键盘弹奏'
        : lang === 'yue'
          ? '撳琴鍵，或者用鍵盤彈奏'
          : 'Tap the keys or use your keyboard',
    range: 'C4 – B5',
  };

  const renderKey = (def: KeyDef) => {
    const isOn = activeNotes.has(def.note);
    const style = def.black ? ({ '--pos': def.boundary ?? 0 } as CSSProperties) : undefined;
    return (
      <button
        key={def.note}
        type="button"
        tabIndex={-1}
        className={`piano-key ${def.black ? 'is-black' : 'is-white'}${isOn ? ' is-active' : ''}`}
        style={style}
        aria-label={`${def.note} (${def.kbd})`}
        aria-pressed={isOn}
        onPointerDown={(e) => handlePointerDown(e, def.note)}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onPointerLeave={releasePointer}
        onLostPointerCapture={releasePointer}
        onContextMenu={(e) => e.preventDefault()}
      >
        {!def.black && <span className="piano-note">{def.note}</span>}
        <span className="piano-kbd">{def.kbd}</span>
      </button>
    );
  };

  return (
    <div className={`toy-game toy-piano${active ? '' : ' is-inactive'}`}>
      <div className="piano-shell">
        <header className="piano-head">
          <div className="piano-title-row">
            <div className="piano-title">{t.name}</div>
            <span className="piano-range">{t.range}</span>
          </div>
          <p className="piano-hint">
            <Sparkles size="1em" aria-hidden="true" />
            <span>
              {t.freePlay} · {t.hint}
            </span>
          </p>
        </header>

        <div
          className="piano-keys"
          role="group"
          aria-label={t.name}
          onContextMenu={(e) => e.preventDefault()}
        >
          {WHITE_KEYS.map(renderKey)}
          {BLACK_KEYS.map(renderKey)}
        </div>
      </div>

      {!active && (
        <div className="piano-inactive" aria-hidden="true">
          <span className="piano-inactive-pill">{s.slide}</span>
        </div>
      )}
    </div>
  );
}
