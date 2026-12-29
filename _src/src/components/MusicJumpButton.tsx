import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDownLeft, Disc3 } from 'lucide-react';
import { useI18n } from '@/i18n';
import {
  captureDrawerScrollLeft,
  clearSavedJump,
  enterMusicView,
  getMusicPlaybackSnapshot,
  hasMusicCard,
  readSavedJump,
  requestJumpHintIfFirst,
  restoreOriginInPlace,
  restoreOriginWithRetry,
  samePageUrl,
  subscribeMusicPlayback,
  takeJumpHintPending,
  takeRestoreOrigin,
  waitForMusicCardAndEnter,
  writeRestoreOrigin,
  writeSavedJump,
  type MusicJumpOrigin,
} from '@/lib/music-jump';
import { cx } from '@/lib/utils';
import './MusicJumpButton.css';

const COPY = {
  en: {
    go: 'Jump to the NetEase music player',
    back: 'Return to where I was',
    hint: 'Tap me to go right back to where you were ~',
  },
  yue: {
    go: '跳去網易雲音樂播放器',
    back: '返去我原本嘅位置',
    hint: '再撳我就會返到原本嘅位置㗎～',
  },
  zh: {
    go: '前往网易云音乐播放器',
    back: '回到原来的位置',
    hint: '点我可以回到原来的位置哦～',
  },
} as const;

export function MusicJumpButton() {
  const { lang, href } = useI18n();
  const L = COPY[lang] || COPY.en;
  const playing = useSyncExternalStore(subscribeMusicPlayback, getMusicPlaybackSnapshot, () => false);
  const [away, setAway] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [entering, setEntering] = useState(false);
  const awayRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const hideHint = useCallback(() => {
    if (hintTimerRef.current) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setHintVisible(false);
  }, []);

  const showHintOnce = useCallback(() => {
    if (!takeJumpHintPending()) return;
    if (!mountedRef.current) return;
    hideHint();
    setHintVisible(true);
    hintTimerRef.current = window.setTimeout(() => {
      hintTimerRef.current = null;
      if (mountedRef.current) setHintVisible(false);
    }, 6400);
  }, [hideHint]);

  const markAway = useCallback((value: boolean) => {
    awayRef.current = value;
    setAway(value);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const saved = readSavedJump();
    if (saved) {
      markAway(true);
      if (samePageUrl(window.location.href, saved.target)) {
        if (!saved.entered) {
          writeSavedJump({ ...saved, entered: true });
          setEntering(true);
          waitForMusicCardAndEnter({
            smooth: true,
            maxTries: 90,
            onDone: (entered) => {
              if (!mountedRef.current) return;
              setEntering(false);
              if (awayRef.current) showHintOnce();
              if (!entered) setHintVisible(false);
            },
          });
        } else {
          showHintOnce();
        }
      }
    } else {
      const restore = takeRestoreOrigin();
      if (restore) restoreOriginWithRetry(restore);
    }
    return () => {
      mountedRef.current = false;
      if (hintTimerRef.current) {
        window.clearTimeout(hintTimerRef.current);
        hintTimerRef.current = null;
      }
    };
  }, [markAway, showHintOnce]);

  const handleClick = () => {
    hideHint();
    if (!awayRef.current) {
      const origin: MusicJumpOrigin = {
        url: window.location.href,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        drawerLeft: captureDrawerScrollLeft(),
      };
      const target = new URL(href('/'), window.location.href);
      target.hash = '';
      target.searchParams.delete('music');
      const targetUrl = target.toString();
      const sameTarget = samePageUrl(window.location.href, targetUrl);
      requestJumpHintIfFirst();
      writeSavedJump({ origin, target: targetUrl, entered: sameTarget && hasMusicCard() });
      markAway(true);
      if (sameTarget && hasMusicCard() && enterMusicView({ smooth: true })) {
        showHintOnce();
        return;
      }
      if (sameTarget) {
        setEntering(true);
        waitForMusicCardAndEnter({
          smooth: true,
          maxTries: 90,
          onDone: (entered) => {
            if (!mountedRef.current) return;
            setEntering(false);
            if (awayRef.current) showHintOnce();
            if (!entered) {
              const saved = readSavedJump();
              if (saved) writeSavedJump({ ...saved, entered: true });
            }
          },
        });
        return;
      }
      // The music card lives on the home page; remember the exact origin and navigate there.
      window.location.assign(targetUrl);
      return;
    }

    const saved = readSavedJump();
    const origin = saved?.origin;
    clearSavedJump();
    markAway(false);
    setEntering(false);
    if (!origin) return;
    if (samePageUrl(window.location.href, origin.url)) {
      restoreOriginInPlace(origin);
      return;
    }
    writeRestoreOrigin(origin);
    window.location.assign(origin.url);
  };

  const label = away ? L.back : L.go;
  return (
    <div className="music-jump-wrap">
      <button
        type="button"
        className={cx('music-jump', playing && 'is-playing', away && 'is-away', entering && 'is-entering')}
        onClick={handleClick}
        aria-label={label}
        aria-pressed={away}
        title={label}
        data-music-jump
      >
        <span className="music-jump__disc" aria-hidden="true">
          <Disc3 size={19} strokeWidth={1.7} />
        </span>
        {away && (
          <span className="music-jump__badge" aria-hidden="true">
            <ArrowDownLeft size={10} strokeWidth={2.2} />
          </span>
        )}
      </button>
      {hintVisible && (
        <div className="music-jump__bubble" role="status">
          {L.hint}
        </div>
      )}
    </div>
  );
}
