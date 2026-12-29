import { useEffect, useMemo, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import {
  BackendApiError,
  BackendOfflineError,
  getLeaderboards,
  qqAvatar,
  submitScore,
  type LeaderboardEntry,
} from '@/lib/backend';
import {
  clearStoredEmailTrust,
  emailAuthFieldsFromTrust,
  extendStoredEmailTrust,
  isEmailTrustValidFor,
  loadStoredEmailTrust,
  type StoredEmailTrust,
} from '@/lib/email-verify';
import { EmailVerifyBox } from '@/components/EmailVerifyBox';
import { useToyText } from './text';
import { loadToyState, saveToyState } from './storage';
import { loadProfile, saveProfile } from './profile';

interface LeaderboardPanelProps {
  game: string;
  gameTitle: string;
  pendingScore?: { value: number; extra?: Record<string, unknown> } | null;
  onClose: () => void;
}

function sortEntries(list: LeaderboardEntry[]) {
  return [...list].sort((a, b) => b.score - a.score).slice(0, 30);
}

function mergeEntry(list: LeaderboardEntry[], entry: LeaderboardEntry) {
  const map = new Map<string, LeaderboardEntry>();
  for (const item of list) map.set(item.id, item);
  map.set(entry.id, entry);
  return sortEntries([...map.values()]);
}

export function LeaderboardModal({ game, gameTitle, pendingScore, onClose }: LeaderboardPanelProps) {
  const { lang, s } = useToyText();
  const profile = useMemo(loadProfile, []);
  const initialEmailTrust = useMemo(loadStoredEmailTrust, []);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [qq, setQq] = useState(profile.qq);
  const [nickname, setNickname] = useState(profile.nickname);
  const [email, setEmail] = useState(initialEmailTrust?.email || '');
  const [emailTrust, setEmailTrust] = useState<StoredEmailTrust | null>(initialEmailTrust);
  const [busy, setBusy] = useState(false);
  const emailCopy = lang === 'zh'
    ? { required: '请先验证安全邮箱，再保存游戏成绩。', expired: '邮箱验证已过期，或设备/IP 已变化，请重新验证邮箱。' }
    : lang === 'yue'
      ? { required: '請先驗證安全郵箱，再保存遊戲成績。', expired: '郵箱驗證已過期，或者呢部機/IP 有變，請重新驗證郵箱。' }
      : { required: 'Verify your security email above before saving your score.', expired: 'Your email verification expired or this device/IP changed. Please verify your email again.' };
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

  const validQQ = /^\d{5,12}$/.test(qq.trim());
  const avatar = validQQ ? qqAvatar(qq.trim(), 160) : '';

  const submit = async () => {
    if (!pendingScore) return;
    if (!validQQ) {
      setError(s.yourQQ);
      return;
    }
    if (!offline && !isEmailTrustValidFor(emailTrust, email)) {
      setError(emailCopy.required);
      return;
    }
    const trust = emailTrust;
    setBusy(true);
    setError('');
    const savedProfile = { qq: qq.trim(), nickname: nickname.trim() };
    saveProfile(savedProfile);
    const payload = {
      game,
      qq: savedProfile.qq,
      nickname: savedProfile.nickname || undefined,
      score: Math.round(pendingScore.value),
      extra: pendingScore.extra,
    };
    try {
      const res = await submitScore({
        ...payload,
        ...emailAuthFieldsFromTrust(trust!),
      });
      const nextTrust = extendStoredEmailTrust(trust!.email, res.emailExpiresAt);
      if (nextTrust) setEmailTrust(nextTrust);
      const entry = res.entry;
      // The POST response already carries the updated board; also merge the
      // new entry optimistically so it shows up even if the response is stale.
      if (Array.isArray(res.entries) && res.entries.length) {
        setEntries(entry && !res.entries.some((item) => item.id === entry.id) ? mergeEntry(res.entries, entry) : sortEntries(res.entries));
      } else if (entry) {
        setEntries((prev) => mergeEntry(prev, entry));
      }
      setSubmitted(true);
      setOffline(false);
    } catch (err) {
      if (err instanceof BackendApiError && err.code === 'EMAIL_VERIFICATION_REQUIRED') {
        clearStoredEmailTrust();
        setEmailTrust(null);
        setError(emailCopy.expired);
      } else if (err instanceof BackendOfflineError) {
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
    <div className="toy-board" role="dialog" aria-label={`${gameTitle} ${s.leaderboard}`}>
      <div className="toy-board__head">
        <div>
          <span className="eyebrow eyebrow--small">{gameTitle}</span>
          <h3>{s.leaderboard}</h3>
        </div>
        <button type="button" className="toy-board__close" onClick={onClose} aria-label={s.close}>
          <X size={15} />
        </button>
      </div>

      <div className="toy-board__scroll">
        {pendingScore && !submitted && (
          <div className="toy-board__join">
            <div className="toy-board__join-copy">
              <Trophy size={14} />
              <div>
                <strong>{s.joinLeaderboard}</strong>
                <p>
                  {s.score}: <b>{Math.round(pendingScore.value)}</b>
                </p>
              </div>
            </div>
            {!joining ? (
              <div className="toy-board__choice">
                <button type="button" className="toy-board__submit" onClick={() => setJoining(true)}>
                  {s.joinYes}
                </button>
                <button type="button" className="toy-board__ghost" onClick={onClose}>
                  {s.joinNo}
                </button>
              </div>
            ) : (
              <>
                <div className="toy-board__form">
                  <span className="toy-board__avatar" aria-hidden="true">
                    {avatar ? <img src={avatar} alt="" /> : <Trophy size={15} />}
                  </span>
                  <input
                    className="toy-board__input"
                    value={qq}
                    onChange={(event) => setQq(event.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder={s.yourQQ}
                    inputMode="numeric"
                    aria-label={s.yourQQ}
                    autoFocus
                  />
                  <input
                    className="toy-board__input"
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value.slice(0, 24))}
                    placeholder={s.nickname}
                    aria-label={s.nickname}
                  />
                  <button type="button" className="toy-board__submit" onClick={submit} disabled={busy}>
                    {busy ? '…' : s.submit}
                  </button>
                </div>
                <EmailVerifyBox
                  lang={lang}
                  email={email}
                  onEmailChange={(value) => {
                    setEmail(value);
                    if (error) setError('');
                  }}
                  trust={emailTrust}
                  onTrustChange={(next) => {
                    setEmailTrust(next);
                    if (next) {
                      setEmail(next.email);
                      setError('');
                    }
                  }}
                  disabled={busy}
                  compact
                />
                {error && <p className="toy-board__error">{error}</p>}
              </>
            )}
          </div>
        )}

        {submitted && (
          <p className="toy-board__done">✓ {s.submitted}{offline ? ` · ${s.offline}` : ''}</p>
        )}
        {offline && !submitted && <p className="toy-board__offline">{s.offline}</p>}
        {error && !pendingScore && <p className="toy-board__error">{error}</p>}

        <div className="toy-board__list">
          {loading && <p className="toy-board__empty">{s.loading}</p>}
          {!loading && entries.length === 0 && <p className="toy-board__empty">{s.noScore}</p>}
          {!loading && entries.slice(0, 30).map((entry, index) => (
            <div className="toy-board__row" key={entry.id}>
              <span className="toy-board__rank mono">{String(index + 1).padStart(2, '0')}</span>
              <img src={entry.avatar || qqAvatar(entry.qq, 80)} alt="" loading="lazy" />
              <div className="toy-board__who">
                <strong>{entry.nickname || entry.qq}</strong>
                <span className="mono">QQ {entry.qq}</span>
              </div>
              <span className="toy-board__score mono">{entry.score}</span>
            </div>
          ))}
        </div>
        {best > 0 && <p className="toy-board__best mono">{s.best} / {best}</p>}
      </div>
    </div>
  );
}
