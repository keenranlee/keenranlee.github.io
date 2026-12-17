import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Lang } from '@/types';
import { withParams } from '@/lib/utils';
import { zh } from '@/i18n.zh';

const en = {
  meta: {
    homeTitle: 'Keenran Lee — 李鍵宏 / 李键宏 · Creative Developer',
    homeDescription:
      'Keenran Lee（李鍵宏 / 李键宏）— a personal corner for Minecraft, web security, badminton, creative development and quantitative finance.',
    blogTitle: 'Notes — Keenran Lee',
    blogDescription:
      'Longer thoughts on code, security, curiosity and the occasional beautiful mistake.',
  },
  nav: {
    home: 'Home',
    about: 'About',
    journey: 'Journey',
    work: 'Work',
    playground: 'Play',
    toys: 'Toys',
    notes: 'Notes',
    contact: 'Contact',
    menu: 'Menu',
    close: 'Close',
    skip: 'Skip to content',
    command: 'Open command palette',
  },
  common: {
    available: 'OPEN TO WEIRD IDEAS',
    scroll: 'Scroll down',
    loading: 'Loading',
    error: 'Something went wrong',
    retry: 'Try again',
    copy: 'Copy',
    copied: 'Copied',
    close: 'Close',
    viewAll: 'View all',
    language: 'Language',
    theme: 'Theme',
    readMore: 'Read more',
    backHome: 'Back home',
    externalLink: 'Opens in a new tab',
    english: 'English',
    cantonese: '粵語',
    switchTo: 'Switch to',
    minRead: 'min read',
    tags: 'Tags',
    all: 'All',
    search: 'Search',
    commandHint: 'to navigate',
    madeWith: 'Hand-built with React, TypeScript & WebGL',
  },
  hero: {
    kicker: 'MINECRAFT · WEB SECURITY · BADMINTON · CREATIVE DEVELOPMENT · QUANT FINANCE',
    title: ['I build digital', 'things that', 'feel alive.'],
    accent: 'feel alive.',
    intro:
      'Keenran, from Guangdong. Usually somewhere between Minecraft, web security, badminton, creative development and quantitative finance.',
    primaryCta: 'See my work',
    secondaryCta: 'Read the notes',
    scroll: 'Scroll down',
    status: 'Currently building this site',
    name: '李鍵宏',
    role: 'Creative developer',
    orbit: 'CREATIVE DEVELOPER · KEENRAN LEE · 李鍵宏 · ',
    chips: ['Minecraft', 'Web security', 'Badminton', 'Creative dev', 'Quant finance'],
    note: 'Cantonese / English',
    avatarAlt: "Keenran Lee's GitHub avatar",
  },
  marquee: {
    words: [
      'MINECRAFT',
      'WEB SECURITY',
      'BADMINTON',
      'CREATIVE DEVELOPMENT',
      'QUANT FINANCE',
    ],
  },
  about: {
    eyebrow: '01 — ABOUT',
    title: 'A corner for a few things.',
    intro:
      'Minecraft, web security, badminton, creative development and quantitative finance — these are the things my days tend to orbit. This site keeps the projects and notes that come out of them.',
    p2:
      'This is a public notebook: projects, notes, small experiments, and whatever else stays here.',
    signature: '— Keenran',
    nowTitle: 'THREADS',
    now: [
      'Minecraft',
      'Web security',
      'Badminton',
      'Creative development',
      'Quantitative finance',
    ],
    localTime: 'MY LOCAL TIME',
    statusTitle: 'STATUS',
    statusValue: 'A few threads, kept close.',
    liveFrom: 'live-ish from GitHub',
    stats: {
      repos: 'PUBLIC REPOS',
      days: 'DAYS ON GITHUB',
      stack: 'CORE LANGUAGES',
      stackValue: 'C++ · Python · TS',
      curiosity: 'CURIOSITY',
      infinity: '∞',
    },
  },
  journey: {
    eyebrow: '02 — EDUCATION',
    title: 'The road here.',
    intro:
      'A few classrooms, one very long curiosity, and a blank space still waiting for a name.',
    yearLabel: 'YEAR / —',
    footnote: 'Dates are intentionally left blank. The story is still being dated.',
    stages: [
      {
        stage: 'Junior high',
        name: 'Heshan Kunlun School',
        nameAlt: '鶴山市昆侖學校',
        note: 'The first chapter I am keeping here: more subjects, more rabbit holes, and the first real suspicion that I liked making things.',
        status: '',
      },
      {
        stage: 'Senior high',
        name: 'Heshan No.1 High School',
        nameAlt: '鶴山市第一中學',
        note: 'Where code, exams and curiosity learned to share a desk — usually with a deadline attached.',
        status: '',
      },
      {
        stage: 'University',
        name: 'University',
        nameAlt: 'Still choosing',
        note: 'Still blank. The next chapter is out there somewhere, waiting for a name.',
        status: 'NEXT / STILL WRITING',
      },
    ],
  },
  terminal: {
    title: 'keenran@studio:~',
    subtitle: 'interactive shell',
    welcome: 'KeenranOS 2.0 — type `help` to see what this thing can do.',
    hint: 'Type `help` — or just poke around.',
    help: [
      'help        this list',
      'whoami      a short introduction',
      'skills      what I work with',
      'notes       latest notes',
      'lang en|yue|zh switch language',
      'theme       flip the lights',
      'sudo ...    you wish',
      'clear       wipe the screen',
    ],
    whoami: [
      'Keenran Lee — student, developer, professional rabbit-hole diver.',
      'Currently making the web feel a little more alive.',
    ],
    skills: [
      'front-end : React, TypeScript, CSS, WebGL',
      'logic     : C++, Python',
      'systems   : Node, PHP, Flask, Linux',
      'play      : Pygame, Minecraft, security toys',
    ],
    sudo: [
      "Nice try. You're not in the sudoers file.",
      'This incident has been logged with the cat.',
    ],
    unknownPrefix: 'command not found:',
    unknownSuffix: 'Type `help` if you are lost.',
    notes: 'Latest notes:',
    notesEmpty: 'No notes yet. Soon.',
    notesError: "Couldn't reach the notebook.",
    footer: 'type `help` and press enter',
  },
  skills: {
    eyebrow: '03 — TOOLBOX',
    title: 'A small toolbox.',
    intro: 'Some tools and materials.',
    categories: [
      {
        name: 'Front-end',
        blurb: 'Interfaces that move and respond.',
        tools: ['React', 'TypeScript', 'Vite', 'HTML', 'CSS', 'Motion'],
      },
      {
        name: 'Back-end & security',
        blurb: 'PHP, Flask, Linux, and taking things apart.',
        tools: ['Node.js', 'PHP', 'Flask', 'Linux', 'Git', 'Web security'],
      },
      {
        name: 'Creative & play',
        blurb: 'WebGL, Canvas, Pygame, Minecraft.',
        tools: ['WebGL', 'Canvas', 'Pygame', 'Minecraft', 'Java', 'Motion design'],
      },
    ],
    footnote: 'A few things on the desk.',
  },
  projects: {
    eyebrow: '04 — SELECTED WORK',
    title: 'Things I made on purpose.',
    intro:
      'A few projects that ate my weekends. Some are useful. Some exist purely because they were fun.',
    view: 'View project',
    more: 'More on GitHub',
    featured: 'FEATURED',
    year: 'YEAR',
    status: 'STATUS',
    live: 'LIVE',
    wip: 'IN PROGRESS',
  },
  playground: {
    eyebrow: '05 — PLAYGROUND',
    title: 'Move. It moves back.',
    intro:
      'This canvas has no purpose other than being fun. Drag your cursor — or your finger — and leave a trail of light.',
    interactionHint: 'Drag anywhere in the dark',
    reset: 'Reset canvas',
    paletteLabel: 'Mood',
    palettes: ['Sky', 'Dusk', 'Iris'],
    liveLabel: 'PARTICLES',
    note: 'A tiny canvas experiment. No libraries — just maths and pointer events.',
  },
  toys: {
    eyebrow: '05 — TOY BOX',
    title: 'Small widgets. Serious play.',
    intro:
      'A sliding shelf of thirteen little machines — eight big square games plus music, fireworks, a piano, a beat pad and a QQ guestbook — each sized for what it does. Drag sideways, let a card settle fully into view, and it wakes up; today’s small signal waits just below.',
    live: 'LIVE WIDGET',
    music: {
      eyebrow: 'WIDGET / NETEASE CLOUD MUSIC',
      title: 'Sonic room',
      intro: 'A small radio for whatever I am looping lately. Put on headphones and stay a while.',
      choose: 'Choose a channel',
      play: 'Load NetEase player',
      ready: 'PLAYER READY',
      open: 'Open playlist',
      note: 'Player by NetEase Cloud Music. Playback and availability depend on the service.',
      account: 'NetEase account',
      configuredIn: 'Playlists and account can be configured in the studio.',
      empty: 'No playlists configured yet. Add one in the studio.',
    },
    beat: {
      eyebrow: 'WIDGET / POCKET BEAT',
      title: 'Pocket rhythm.',
      intro: 'A tiny drum machine. Tap the grid, hit play, make something slightly too repetitive.',
      play: 'Play loop',
      stop: 'Stop loop',
      tempo: 'TEMPO',
      random: 'Randomise',
      clear: 'Clear',
      hint: 'Sound starts after your first click. No samples — every hit is synthesised live in the browser.',
    },
    signal: {
      eyebrow: 'WIDGET / DAILY SIGNAL',
      title: 'A line for today.',
      shuffle: 'Another signal',
      note: 'Pulled from the personal archive at random.',
      signals: [
        'Make the small thing feel enormous.',
        'Curiosity is a feature, not a bug.',
        'If it feels too simple, add one interesting constraint.',
        'The best interfaces leave a little room for wonder.',
        'Sleep is also a performance optimisation.',
        'Taste is just attention, repeated.',
      ],
    },
  },
  notes: {
    eyebrow: '06 — NOTES',
    title: 'A public notebook.',
    intro:
      'Longer thoughts on code, security and curiosity. Written down when something is worth remembering.',
    cta: 'Read all notes',
    latest: 'LATEST',
    pinned: 'PINNED',
    empty: 'The notebook is empty for now. Something is coming.',
    readTime: 'min read',
    view: 'Read this note',
  },
  contact: {
    eyebrow: '07 — CONTACT',
    title: 'Got a strange idea?',
    accent: 'strange idea?',
    intro:
      "I'm always up for playful websites, Minecraft worlds, or a good problem. The fastest way to reach me is email.",
    cta: 'Email me',
    handle: 'Copy my handle',
    copied: 'Handle copied',
    emailCopied: 'Email copied',
    socialsTitle: 'Find me elsewhere',
    stamp: 'SAY HI · 打個招呼 · MAKE SOMETHING WEIRD · ',
    response: 'Usually replies faster than my side projects compile.',
    availability: 'Available for good trouble',
  },
  blog: {
    eyebrow: 'THE NOTEBOOK / 筆記',
    title: 'Notes from the making.',
    intro:
      'Longer thoughts on code, security and the strange joy of making things. Written when something is worth remembering.',
    search: 'Search the notes…',
    allTags: 'All',
    noResultsTitle: 'Nothing here yet.',
    noResultsBody: 'Try a different word, or clear the filters.',
    clearFilters: 'Clear filters',
    back: 'All notes',
    toc: 'On this page',
    published: 'Published',
    updated: 'Updated',
    share: 'Share',
    copyLink: 'Copy link',
    copied: 'Link copied',
    languageOnly: 'This note is only available in {lang}.',
    readIn: 'Read in {lang}',
    prev: 'Previous',
    next: 'Next',
    notFoundTitle: 'This note vanished.',
    notFoundBody: 'The link might be older than the thought. Head back and find another.',
    loading: 'Opening the notebook…',
    errorTitle: "Couldn't load the notes.",
    errorBody: 'GitHub might be having a moment. Try refreshing.',
    retry: 'Try again',
    minRead: 'min read',
    notes: 'notes',
    original: 'Original',
    translation: 'Translation',
    showAll: 'Show all',
    tags: 'Tags',
    searchSummary: '{n} results',
    allNotes: 'All notes',
    fallback: 'Showing the {lang} version — no translation yet.',
    ago: 'ago',
    featuredLabel: 'FEATURED',
    notesCount: 'NOTES',
    languagesCount: 'LANGUAGES',
    lastUpdated: 'LAST UPDATED',
    authorRole: 'Creative developer / student',
    keepReading: 'Keep reading',
    articleLanguage: 'This note',
  },
  command: {
    open: 'Command palette',
    placeholder: 'Where do we go?',
    navigation: 'Navigate',
    actions: 'Actions',
    theme: 'Toggle theme',
    language: 'Switch language',
    copyLink: 'Copy this page link',
    github: 'Open GitHub',
    notes: 'Open notes',
    home: 'Go home',
    noResults: 'No commands match that.',
    hint: '↑↓ move · ↵ run · esc close',
    close: 'Close palette',
  },
  footer: {
    tagline: 'Made with curiosity, coffee and an unreasonable number of console.logs.',
    sitemap: 'Sitemap',
    elsewhere: 'Elsewhere',
    rights: 'All rights reserved.',
    backToTop: 'Back to top',
    secret: 'Archive',
  },
};

export type Dictionary = typeof en;

const yue: Dictionary = {
  meta: {
    homeTitle: 'Keenran Lee — 李鍵宏 / 李键宏 · 創意開發者',
    homeDescription:
      'Keenran Lee（李鍵宏 / 李键宏）——一個關於 Minecraft、網絡安全、羽毛球、創意開發同量化金融嘅個人角落。',
    blogTitle: '筆記 — Keenran Lee',
    blogDescription: '關於程式、安全同好奇心嘅長短句。',
  },
  nav: {
    home: '首頁',
    about: '關於',
    journey: '足跡',
    work: '作品',
    playground: '實驗場',
    toys: '玩物',
    notes: '筆記',
    contact: '聯絡',
    menu: '選單',
    close: '閂',
    skip: '跳去內容',
    command: '打開指令面板',
  },
  common: {
    available: '歡迎古怪念頭',
    scroll: '向下滑',
    loading: '載入緊',
    error: '有啲嘢出錯',
    retry: '再試一次',
    copy: '複製',
    copied: '已複製',
    close: '閂',
    viewAll: '睇全部',
    language: '語言',
    theme: '主題',
    readMore: '繼續睇',
    backHome: '返首頁',
    externalLink: '會開新分頁',
    english: 'English',
    cantonese: '粵語',
    switchTo: '切換去',
    minRead: '分鐘',
    tags: '標籤',
    all: '全部',
    search: '搜尋',
    commandHint: '快速跳轉',
    madeWith: '以 React、TypeScript 同 WebGL 手砌',
  },
  hero: {
    kicker: 'MINECRAFT · 網絡安全 · 羽毛球 · 創意開發 · 量化金融',
    title: ['我將好奇心', '砌成會呼吸嘅', '數碼世界'],
    accent: '會呼吸',
    intro: 'Keenran，來自廣東。成日喺 Minecraft、網絡安全、羽毛球、創意開發同量化金融之間穿梭。',
    primaryCta: '睇我嘅作品',
    secondaryCta: '讀我嘅筆記',
    scroll: '向下滑',
    status: '而家砌緊呢個網站',
    name: '李鍵宏',
    role: '創意開發者',
    orbit: '創意開發者 · KEENRAN LEE · 李鍵宏 · ',
    chips: ['Minecraft', '網絡安全', '羽毛球', '創意開發', '量化金融'],
    note: '粵語 / English',
    avatarAlt: 'Keenran Lee 嘅 GitHub 頭像',
  },
  marquee: {
    words: [
      'MINECRAFT',
      '網絡安全',
      '羽毛球',
      '創意開發',
      '量化金融',
    ],
  },
  about: {
    eyebrow: '01 — 關於',
    title: '留畀幾件鍾意嘅事。',
    intro:
      'Minecraft、網絡安全、羽毛球、創意開發、量化金融——日常基本上圍住呢幾樣嘢轉。呢個網站放相關嘅專案同筆記。',
    p2: '呢度係一本公開筆記本：專案、文章、小實驗，同埋其他最後留低嘅嘢。',
    signature: '— 鍵宏',
    nowTitle: '日常',
    now: [
      'Minecraft',
      '網絡安全',
      '羽毛球',
      '創意開發',
      '量化金融',
    ],
    localTime: '我嘅本地時間',
    statusTitle: '狀態',
    statusValue: '幾件一直擺喺身邊嘅事。',
    liveFrom: 'GitHub 實時數據',
    stats: {
      repos: '公開專案',
      days: 'GITHUB 日數',
      stack: '主要技術',
      stackValue: 'C++ · Python · TS',
      curiosity: '好奇心',
      infinity: '∞',
    },
  },
  journey: {
    eyebrow: '02 — 校園',
    title: '行到嚟呢度嘅路。',
    intro: '幾個課室、一份好長嘅好奇心，仲有一格留白等緊個名。',
    yearLabel: '年份 / —',
    footnote: '年份特登留空。個故事仲未寫完。',
    stages: [
      {
        stage: '初中',
        name: '鶴山市昆侖學校',
        nameAlt: 'Heshan Kunlun School',
        note: '第一個想留喺度嘅章節：多咗科目、多咗無底洞，亦都開始發現自己真係鍾意整嘢。',
        status: '',
      },
      {
        stage: '高中',
        name: '鶴山市第一中學',
        nameAlt: 'Heshan No.1 High School',
        note: '程式、考試同好奇心逼住共用一張枱——通常仲要趕 deadline。',
        status: '',
      },
      {
        stage: '大學',
        name: '大學',
        nameAlt: '未定 / Still choosing',
        note: '仲係空白。下一章喺前面某處，等緊一個名。',
        status: '下一章 / 仲未寫',
      },
    ],
  },
  terminal: {
    title: 'keenran@studio:~',
    subtitle: '互動終端',
    welcome: 'KeenranOS 2.0——打 `help` 睇下有咩玩。',
    hint: '打 `help`，或者隨便㩒下。',
    help: [
      'help        顯示呢個列表',
      'whoami      簡短介紹自己',
      'skills      我用開嘅工具',
      'notes       最新筆記',
      'lang en|yue|zh 切換語言',
      'theme       開燈／熄燈',
      'sudo ...    你諗多咗',
      'clear       清空畫面',
    ],
    whoami: [
      'Keenran Lee——學生、開發者，一個成日跌入好奇心窿嘅人。',
      '而家努力令個網頁多返啲生命力。',
    ],
    skills: [
      '前端：React、TypeScript、CSS、WebGL',
      '邏輯：C++、Python',
      '系統：Node、PHP、Flask、Linux',
      '玩樂：Pygame、Minecraft、安全玩具',
    ],
    sudo: [
      '諗多咗。你唔喺 sudoers 名單入面。',
      '呢單嘢已經記錄低，貓貓表示關注。',
    ],
    unknownPrefix: '搵唔到指令：',
    unknownSuffix: '打 `help` 睇下有咩可以用。',
    notes: '最新筆記：',
    notesEmpty: '仲未有筆記。',
    notesError: '連唔到筆記本。',
    footer: '打 `help` 再㩒 enter',
  },
  skills: {
    eyebrow: '03 — 工具箱',
    title: '一個細細嘅工具箱。',
    intro: '一啲工具同材料。',
    categories: [
      {
        name: '前端',
        blurb: '會動、會回應嘅介面。',
        tools: ['React', 'TypeScript', 'Vite', 'HTML', 'CSS', 'Motion'],
      },
      {
        name: '後端與安全',
        blurb: 'PHP、Flask、Linux，同埋拆完再修好。',
        tools: ['Node.js', 'PHP', 'Flask', 'Linux', 'Git', 'Web security'],
      },
      {
        name: '創意與遊戲',
        blurb: 'WebGL、Canvas、Pygame、Minecraft。',
        tools: ['WebGL', 'Canvas', 'Pygame', 'Minecraft', 'Java', 'Motion design'],
      },
    ],
    footnote: '枱邊嘅一啲工具。',
  },
  projects: {
    eyebrow: '04 — 精選作品',
    title: '我特登砌出嚟嘅嘢。',
    intro:
      '幾個食咗我週末嘅專案。有啲好實用，有啲純粹因為好玩。',
    view: '睇專案',
    more: '喺 GitHub 睇更多',
    featured: '精選',
    year: '年份',
    status: '狀態',
    live: '上線',
    wip: '進行中',
  },
  playground: {
    eyebrow: '05 — 實驗場',
    title: '動一動，佢會有反應。',
    intro:
      '呢個畫布冇目的，純粹好過癮。拖住滑鼠或者手指，留低一串光。',
    interactionHint: '喺黑暗入面隨意拖',
    reset: '重設畫布',
    paletteLabel: '心情',
    palettes: ['天空', '黃昏', '鳶尾'],
    liveLabel: '粒子',
    note: '一個細細嘅 Canvas 實驗。冇現成 library，只有數學同 pointer events。',
  },
  toys: {
    eyebrow: '05 — 玩物',
    title: '細細粒嘅玩具，大大嘅樂趣。',
    intro:
      '一個橫向滑動嘅層架，裝住十三件小玩意——八個大四方遊戲，加埋音樂、煙花、鋼琴、譜曲墊同 QQ 留言簿，每張卡都按自己嘅內容大細排好。左右拖動，將卡片完整滑入畫面佢就會醒；今日嘅小訊號就喺下面。',
    live: '即時小工具',
    music: {
      eyebrow: '小工具 / 網易雲音樂',
      title: '聲音房間',
      intro: '一個細細嘅電台，播住我最近 loop 緊嘅嘢。戴住耳機，坐多陣。',
      choose: '揀個頻道',
      play: '載入網易雲播放器',
      ready: '播放器已準備',
      open: '開歌單',
      note: '播放器由網易雲音樂提供。播唔播到，要睇服務本身。',
      account: '網易雲帳號',
      configuredIn: '歌單同帳號可以喺工作室設定。',
      empty: '仲未有歌單。去工作室加一個。',
    },
    beat: {
      eyebrow: '小工具 / 口袋鼓機',
      title: '口袋節奏。',
      intro: '一部細細嘅鼓機。㩒下格仔、撳 play，整啲重複到有啲上癮嘅嘢。',
      play: '播 loop',
      stop: '停',
      tempo: '速度',
      random: '隨機',
      clear: '清空',
      hint: '第一次㩒之後先會出聲。冇預先錄音——每一下都係瀏覽器即時合成。',
    },
    signal: {
      eyebrow: '小工具 / 每日訊號',
      title: '今日嘅一句。',
      shuffle: '再抽一個訊號',
      note: '由私人檔案入面隨機抽出。',
      signals: [
        '將小事做到好似好大件事。',
        '好奇係 feature，唔係 bug。',
        '如果覺得太簡單，加一個有趣嘅限制。',
        '最好嘅介面，會留返少少驚喜空間。',
        '睡眠都係一種效能優化。',
        '所謂品味，其實係重複磨練出嚟嘅注意力。',
      ],
    },
  },
  notes: {
    eyebrow: '06 — 筆記',
    title: '一本公開嘅筆記本。',
    intro:
      '關於程式、安全同好奇心嘅長短句。寫低啲值得記住嘅嘢。',
    cta: '睇晒所有筆記',
    latest: '最新',
    pinned: '置頂',
    empty: '筆記本仲係空白，好快就會有新嘢。',
    readTime: '分鐘閱讀',
    view: '讀呢篇',
  },
  contact: {
    eyebrow: '07 — 聯絡',
    title: '有咩奇思妙想？',
    accent: '奇思妙想？',
    intro:
      '好玩嘅網站、Minecraft 世界，或者一個值得諗嘅問題——都歡迎搵我傾。最快嘅方法係 email。',
    cta: '寄個 email 畀我',
    handle: '複製我嘅用戶名',
    copied: '用戶名已複製',
    emailCopied: 'Email 已複製',
    socialsTitle: '喺其他地方搵我',
    stamp: 'SAY HI · 打個招呼 · MAKE SOMETHING WEIRD · ',
    response: '覆信通常快過我啲 side project compile。',
    availability: '歡迎搵我搞啲好玩嘅麻煩',
  },
  blog: {
    eyebrow: '筆記本 / THE NOTEBOOK',
    title: '寫低啲諗法。',
    intro: '用程式、安全同好奇心寫成嘅長短句。',
    search: '搵下筆記…',
    allTags: '全部',
    noResultsTitle: '呢度暫時乜都冇。',
    noResultsBody: '試下第二個關鍵字，或者清除篩選。',
    clearFilters: '清除篩選',
    back: '所有筆記',
    toc: '目錄',
    published: '發佈於',
    updated: '更新於',
    share: '分享',
    copyLink: '複製連結',
    copied: '連結已複製',
    languageOnly: '呢篇筆記暫時只有{lang}版本。',
    readIn: '用{lang}讀',
    prev: '上一篇',
    next: '下一篇',
    notFoundTitle: '呢篇筆記唔見咗。',
    notFoundBody: '可能條連結比個念頭更舊。返去再搵過啦。',
    loading: '打開筆記本中…',
    errorTitle: '載入唔到筆記。',
    errorBody: '可能 GitHub 打字打到攰。試下重新載入。',
    retry: '再試一次',
    minRead: '分鐘閱讀',
    notes: '筆記',
    original: '原文',
    translation: '翻譯',
    showAll: '顯示全部',
    tags: '標籤',
    searchSummary: '搵到 {n} 篇',
    allNotes: '所有筆記',
    fallback: '而家顯示{lang}版本——暫時未有翻譯。',
    ago: '前',
    featuredLabel: '精選',
    notesCount: '篇筆記',
    languagesCount: '語言',
    lastUpdated: '最後更新',
    authorRole: '創意開發者 / 學生',
    keepReading: '繼續讀',
    articleLanguage: '呢篇筆記',
  },
  command: {
    open: '指令面板',
    placeholder: '去邊度？打指令…',
    navigation: '跳去',
    actions: '動作',
    theme: '切換主題',
    language: '切換語言',
    copyLink: '複製此頁連結',
    github: '打開 GitHub',
    notes: '打開筆記',
    home: '返首頁',
    noResults: '搵唔到相關指令。',
    hint: '↑↓ 移動 · ↵ 執行 · esc 閂',
    close: '閂指令面板',
  },
  footer: {
    tagline: '用好奇心、咖啡同無數個 console.log 砌成。',
    sitemap: '網站地圖',
    elsewhere: '其他出口',
    rights: '版權所有。',
    backToTop: '返去頂部',
    secret: 'Archive',
  },
};

const dictionaries: Record<Lang, Dictionary> = { en, yue, zh };

const languageNames: Record<Lang, Record<Lang, string>> = {
  en: { en: 'English', yue: '粵語', zh: '简体中文' },
  yue: { en: 'English', yue: '粵語', zh: '簡體中文' },
  zh: { en: 'English', yue: '粤语', zh: '简体中文' },
};

const nextLang: Record<Lang, Lang> = { en: 'yue', yue: 'zh', zh: 'en' };

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Dictionary;
  href: (path: string) => string;
  switchLang: () => void;
  langName: (lang: Lang) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function initialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  const query = new URLSearchParams(window.location.search).get('lang');
  if (query === 'en' || query === 'yue' || query === 'zh') return query;
  try {
    const stored = localStorage.getItem('keenran-lang');
    if (stored === 'en' || stored === 'yue' || stored === 'zh') return stored;
  } catch {
    // localStorage can be unavailable in private modes
  }
  const browser = navigator.language.toLowerCase();
  if (browser.startsWith('zh-hk') || browser.startsWith('zh-mo') || browser.includes('yue')) return 'yue';
  if (browser.startsWith('zh')) return 'zh';
  return 'en';
}

function replaceLangParam(lang: Lang) {
  const url = new URL(window.location.href);
  url.searchParams.set('lang', lang);
  window.history.replaceState({}, '', url);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang === 'yue' ? 'zh-HK' : lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem('keenran-lang', next);
    } catch {
      // ignore
    }
    replaceLangParam(next);
  }, []);

  const href = useCallback(
    (path: string) => {
      if (/^(https?:|mailto:|tel:)/.test(path) || path.startsWith('#')) return path;
      return withParams(path, { lang });
    },
    [lang],
  );

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      t: dictionaries[lang],
      href,
      switchLang: () => setLang(nextLang[lang]),
      langName: (code) => languageNames[lang][code],
    }),
    [lang, setLang, href],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}

export function usePageMeta(
  title: string,
  description: string,
  type: 'website' | 'article' = 'website',
) {
  useEffect(() => {
    document.title = title;
    const url = window.location.href;
    const set = (selector: string, attr: string, value: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute(attr, value);
    };
    set('meta[name="description"]', 'content', description);
    set('meta[property="og:title"]', 'content', title);
    set('meta[property="og:description"]', 'content', description);
    set('meta[property="og:type"]', 'content', type);
    set('meta[property="og:url"]', 'content', url);
    set('meta[name="twitter:title"]', 'content', title);
    set('meta[name="twitter:description"]', 'content', description);
    set('link[rel="canonical"]', 'href', url);
  }, [title, description, type]);
}
