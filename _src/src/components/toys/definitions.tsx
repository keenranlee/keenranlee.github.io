import { lazy, useMemo } from 'react';
import {
  ArrowUpFromLine,
  Bird,
  Bomb,
  Cherry,
  Drum,
  LayoutGrid,
  Blocks,
  Crosshair,
  MessageCircle,
  Music2,
  Piano as PianoIcon,
  Plane,
  Sparkles,
} from 'lucide-react';
import type { Lang } from '@/types';
import type { ToyDefinition } from './types';
import { TOY_SPANS } from './spans';

// Every toy is its own chunk; the card only triggers the import once it is
// fully settled in the drawer viewport.
const Minesweeper = lazy(() => import('./Minesweeper').then((m) => ({ default: m.Minesweeper })));
const ToyMusic = lazy(() => import('./ToyMusic').then((m) => ({ default: m.ToyMusic })));
const FlappyBird = lazy(() => import('./FlappyBird').then((m) => ({ default: m.FlappyBird })));
const Game2048 = lazy(() => import('./Game2048').then((m) => ({ default: m.Game2048 })));
const Piano = lazy(() => import('./Piano').then((m) => ({ default: m.Piano })));
const Fireworks = lazy(() => import('./Fireworks').then((m) => ({ default: m.Fireworks })));
const BeatPad = lazy(() => import('@/components/BeatPad').then((m) => ({ default: m.BeatPad })));
const Guestbook = lazy(() => import('./Guestbook').then((m) => ({ default: m.Guestbook })));
const Watermelon = lazy(() => import('./Watermelon').then((m) => ({ default: m.Watermelon })));
const PlaneWar = lazy(() => import('./PlaneWar').then((m) => ({ default: m.PlaneWar })));
const JumpGame = lazy(() => import('./JumpGame').then((m) => ({ default: m.JumpGame })));
const AimTrainer = lazy(() => import('./AimTrainer').then((m) => ({ default: m.AimTrainer })));
const Tetris = lazy(() => import('./Tetris').then((m) => ({ default: m.Tetris })));

type Copy = { title: string; subtitle: string };

const COPY: Record<Lang, Record<string, Copy>> = {
  en: {
    minesweeper: { title: 'Minesweeper', subtitle: 'CLASSIC · FLAGS · 10 MINES' },
    music: { title: 'Sonic Room', subtitle: 'NETEASE · QUIET RADIO' },
    flappy: { title: 'Flying Bird', subtitle: 'TAP · DODGE · REPEAT' },
    game2048: { title: '2048', subtitle: 'SLIDE · MERGE · 2048' },
    piano: { title: 'Pocket Piano', subtitle: 'FREE PLAY · WEB AUDIO' },
    fireworks: { title: 'Fireworks', subtitle: 'TAP THE DARK · MAKE SPARKS' },
    beatpad: { title: 'Beat Pad', subtitle: 'STEP · TEMPO · LOOP' },
    guestbook: { title: 'Guestbook', subtitle: 'QQ · LEAVE A NOTE' },
    watermelon: { title: 'Watermelon', subtitle: 'DROP · MERGE · BIG FRUIT' },
    planewar: { title: 'Plane War', subtitle: 'DODGE · SHOOT · SURVIVE' },
    jump: { title: 'Jump Jump', subtitle: 'HOLD · CHARGE · HOP' },
    aim: { title: 'Aim Trainer', subtitle: '20S · HIT · ACCURACY' },
    tetris: { title: 'Tetris', subtitle: 'STACK · CLEAR · LEVEL UP' },
  },
  yue: {
    minesweeper: { title: '掃雷', subtitle: '經典 · 插旗 · 10 粒雷' },
    music: { title: '音樂房', subtitle: '網易雲 · 靜靜聽歌' },
    flappy: { title: '飛鳥', subtitle: '點擊 · 閃避 · 再嚟' },
    game2048: { title: '2048', subtitle: '滑動 · 合併 · 2048' },
    piano: { title: '口袋鋼琴', subtitle: '自由彈奏 · WEB AUDIO' },
    fireworks: { title: '煙花', subtitle: '點亮黑夜 · 放煙花' },
    beatpad: { title: '譜曲墊', subtitle: '步進 · 速度 · 循環' },
    guestbook: { title: '留言簿', subtitle: 'QQ · 留句話' },
    watermelon: { title: '合成大西瓜', subtitle: '掉落 · 合成 · 大西瓜' },
    planewar: { title: '飛機大戰', subtitle: '閃避 · 射擊 · 生存' },
    jump: { title: '跳一跳', subtitle: '按住 · 蓄力 · 跳' },
    aim: { title: '瞄準練習', subtitle: '20 秒 · 命中 · 準確度' },
    tetris: { title: '俄羅斯方塊', subtitle: '堆疊 · 消行 · 升級' },
  },
  zh: {
    minesweeper: { title: '扫雷', subtitle: '经典 · 插旗 · 10 颗雷' },
    music: { title: '音乐房', subtitle: '网易云 · 安静听歌' },
    flappy: { title: '飞鸟', subtitle: '点击 · 闪避 · 再来' },
    game2048: { title: '2048', subtitle: '滑动 · 合并 · 2048' },
    piano: { title: '口袋钢琴', subtitle: '自由弹奏 · WEB AUDIO' },
    fireworks: { title: '烟花', subtitle: '点亮黑夜 · 放烟花' },
    beatpad: { title: '谱曲垫', subtitle: '步进 · 速度 · 循环' },
    guestbook: { title: '留言簿', subtitle: 'QQ · 留句话' },
    watermelon: { title: '合成大西瓜', subtitle: '掉落 · 合成 · 大西瓜' },
    planewar: { title: '飞机大战', subtitle: '闪避 · 射击 · 生存' },
    jump: { title: '跳一跳', subtitle: '按住 · 蓄力 · 跳' },
    aim: { title: '瞄准练习', subtitle: '20 秒 · 命中 · 准确度' },
    tetris: { title: '俄罗斯方块', subtitle: '堆叠 · 消行 · 升级' },
  },
};

export function useToyDefinitions(lang: Lang) {
  return useMemo(() => {
    const copy = (id: string) => COPY[lang][id] ?? COPY.en[id] ?? { title: id, subtitle: '' };
    const defs: Record<string, ToyDefinition> = {
      minesweeper: {
        id: 'minesweeper',
        ...copy('minesweeper'),
        kind: 'game',
        span: TOY_SPANS.minesweeper,
        icon: <Bomb size={16} />,
        render: (props) => <Minesweeper {...props} />,
      },
      music: {
        id: 'music',
        ...copy('music'),
        kind: 'widget',
        span: TOY_SPANS.music,
        icon: <Music2 size={16} />,
        render: (props) => <ToyMusic {...props} />,
      },
      flappy: {
        id: 'flappy',
        ...copy('flappy'),
        kind: 'game',
        span: TOY_SPANS.flappy,
        icon: <Bird size={16} />,
        render: (props) => <FlappyBird {...props} />,
      },
      game2048: {
        id: 'game2048',
        ...copy('game2048'),
        kind: 'game',
        span: TOY_SPANS.game2048,
        icon: <LayoutGrid size={16} />,
        render: (props) => <Game2048 {...props} />,
      },
      piano: {
        id: 'piano',
        ...copy('piano'),
        kind: 'widget',
        span: TOY_SPANS.piano,
        icon: <PianoIcon size={16} />,
        render: (props) => <Piano {...props} />,
      },
      fireworks: {
        id: 'fireworks',
        ...copy('fireworks'),
        kind: 'widget',
        span: TOY_SPANS.fireworks,
        icon: <Sparkles size={16} />,
        render: (props) => <Fireworks {...props} />,
      },
      beatpad: {
        id: 'beatpad',
        ...copy('beatpad'),
        kind: 'widget',
        span: TOY_SPANS.beatpad,
        icon: <Drum size={16} />,
        render: (props) => <BeatPad active={props.active} />,
      },
      guestbook: {
        id: 'guestbook',
        ...copy('guestbook'),
        kind: 'widget',
        span: TOY_SPANS.guestbook,
        icon: <MessageCircle size={16} />,
        render: (props) => <Guestbook {...props} />,
      },
      watermelon: {
        id: 'watermelon',
        ...copy('watermelon'),
        kind: 'game',
        span: TOY_SPANS.watermelon,
        icon: <Cherry size={16} />,
        render: (props) => <Watermelon {...props} />,
      },
      planewar: {
        id: 'planewar',
        ...copy('planewar'),
        kind: 'game',
        span: TOY_SPANS.planewar,
        icon: <Plane size={16} />,
        render: (props) => <PlaneWar {...props} />,
      },
      jump: {
        id: 'jump',
        ...copy('jump'),
        kind: 'game',
        span: TOY_SPANS.jump,
        icon: <ArrowUpFromLine size={16} />,
        render: (props) => <JumpGame {...props} />,
      },
      aim: {
        id: 'aim',
        ...copy('aim'),
        kind: 'game',
        span: TOY_SPANS.aim,
        icon: <Crosshair size={16} />,
        render: (props) => <AimTrainer {...props} />,
      },
      tetris: {
        id: 'tetris',
        ...copy('tetris'),
        kind: 'game',
        span: TOY_SPANS.tetris,
        icon: <Blocks size={16} />,
        render: (props) => <Tetris {...props} />,
      },
    };
    return defs;
  }, [lang]);
}
