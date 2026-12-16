import { useEffect, useMemo, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import {
  BackendOfflineError,
  getLeaderboards,
  qqAvatar,
  submitScore,
  type LeaderboardEntry,
} from '@/lib/backend';
import { useToyText } from './text';
import { loadToyState, saveToyState } from './storage';

interface LeaderboardModalProps {
  game: string;
  gameTitle: string;
  pendingScore?: { value: number; extra?: Record<string, unknown> } | null;
  onClose: () => void;
}

export function LeaderboardModal({ game, gameTitle, pendingScore, onClose }: LeaderboardModalProps) {
  const { s } = useToyText();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [qq, setQq] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [joining, setJoining] = useState(false);

  const localKey = `leaderboard:${game}`;

  const loadLocal = () => {
    const local = loadToyState<LeaderboardEntry[]>(localKey, []);
    setEntries([...local].sort((a, b) => b.score - a.score));
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void getLeaderboards()
      .then((data) => {
        if (cancelled) return;
        setEntries([...(data.games[game] ?? [])].sort((a, b) => b.score - a.score));
        setOffline(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof BackendOfflineError) {
          setOffline(true);
          loadLocal();
        } else {
          setError(err instanceof Error ? err.message : 'Could not load leaderboard.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const validQQ = /^\d{5,12}$/.test(qq.trim());
  const avatar = validQQ ? qqAvatar(qq.trim(), 160) : '';

  const submit = async () => {
    if (!pendingScore) return;
    if (!validQQ) {
      setError(s.yourQQ);
      return;
    }
    setBusy(true);
    setError('');
    const payload = {
      game,
      qq: qq.trim(),
      nickname: nickname.trim() || undefined,
      score: Math.round(pendingScore.value),
      extra: pendingScore.extra,
    };
    try {
      await submitScore(payload);
      const data = await getLeaderboards();
      setEntries([...(data.games[game] ?? [])].sort((a, b) => b.score - a.score));
      setSubmitted(true);
      setOffline(false);
    } catch (err) {
      if (err instanceof BackendOfflineError) {
        const entry: LeaderboardEntry = {
          id: `local-${Date.now()}`,
          game,
          qq: payload.qq,
          nickname: payload.nickname,
          avatar: qqAvatar(payload.qq, 160),
          score: payload.score,
          extra: payload.extra,
          createdAt: new Date().toISOString(),
        };
        const next = [...loadToyState<LeaderboardEntry[]>(localKey, []), entry]
          .sort((a, b) => b.score - a.score)
          .slice(0, 50);
        saveToyState(localKey, next);
        setEntries(next);
        setOffline(true);
        setSubmitted(true);
      } else {
        setError(err instanceof Error ? err.message : 'Could not submit score.');
      }
    } finally {
      setBusy(false);
    }
  };

  const best = useMemo(() => entries[0]?.score ?? 0, [entries]);

  return (
    <div className="toy-modal" role="dialog" aria-modal="true" aria-label={`${gameTitle} ${s.leaderboard}`}>
      <button type="button" className="toy-modal__scrim" aria-label={s.close} onClick={onClose} />
      <div className="toy-modal__panel">
        <div className="toy-modal__head">
          <div>
            <span className="eyebrow eyebrow--small">{gameTitle}</span>
            <h3>{s.leaderboard}</h3>
          </div>
          <button type="button" className="toy-modal__close" onClick={onClose} aria-label={s.close}>
            <X size={17} />
          </button>
        </div>

        {pendingScore && !submitted && (
          <div className="toy-modal__join">
            <div className="toy-modal__join-copy">
              <Trophy size={16} />
              <div>
                <strong>{s.joinLeaderboard}</strong>
                <p>
                  {s.score}: <b>{Math.round(pendingScore.value)}</b>
                  {!joining && <> · {s.joinBody}</>}
                </p>
              </div>
            </div>
            {!joining ? (
              <div className="toy-modal__choice">
                <button type="button" className="toy-modal__submit" onClick={() => setJoining(true)}>
                  {s.joinYes}
                </button>
                <button type="button" className="toy-modal__ghost" onClick={onClose}>
                  {s.joinNo}
                </button>
              </div>
            ) : (
              <>
                <div className="toy-modal__form">
                  <span className="toy-modal__avatar" aria-hidden="true">
                    {avatar ? <img src={avatar} alt="" /> : <Trophy size={18} />}
                  </span>
                  <input
                    className="toy-modal__input"
                    value={qq}
                    onChange={(event) => setQq(event.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder={s.yourQQ}
                    inputMode="numeric"
                    aria-label={s.yourQQ}
                    autoFocus
                  />
                  <input
                    className="toy-modal__input"
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value.slice(0, 24))}
                    placeholder={s.nickname}
                    aria-label={s.nickname}
                  />
                  <button type="button" className="toy-modal__submit" onClick={submit} disabled={busy}>
                    {busy ? '…' : s.submit}
                  </button>
                </div>
                {error && <p className="toy-modal__error">{error}</p>}
              </>
            )}
          </div>
        )}

        {submitted && (
          <p className="toy-modal__done">✓ {s.submitted}{offline ? ` · ${s.offline}` : ''}</p>
        )}
        {offline && !submitted && <p className="toy-modal__offline">{s.offline}</p>}
        {error && !pendingScore && <p className="toy-modal__error">{error}</p>}

        <div className="toy-modal__list">
          {loading && <p className="toy-modal__empty">{s.loading}</p>}
          {!loading && entries.length === 0 && <p className="toy-modal__empty">{s.noScore}</p>}
          {!loading && entries.slice(0, 12).map((entry, index) => (
            <div className="toy-modal__row" key={entry.id}>
              <span className="toy-modal__rank mono">{String(index + 1).padStart(2, '0')}</span>
              <img src={entry.avatar || qqAvatar(entry.qq, 80)} alt="" loading="lazy" />
              <div className="toy-modal__who">
                <strong>{entry.nickname || entry.qq}</strong>
                <span className="mono">QQ {entry.qq}</span>
              </div>
              <span className="toy-modal__score mono">{entry.score}</span>
            </div>
          ))}
        </div>
        {best > 0 && <p className="toy-modal__best mono">{s.best} / {best}</p>}
      </div>
    </div>
  );
}
