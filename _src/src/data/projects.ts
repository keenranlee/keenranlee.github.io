import type { Project } from '@/types';

export const projects: Project[] = [
  {
    name: 'PMSS-Pro',
    year: '2025',
    kind: 'Physics simulation',
    href: 'https://github.com/STAR-0501/pmss-pro',
    art: 'pmss',
    tags: ['Python', 'Pygame', 'Physics engine', 'AI'],
    featured: true,
    summary: {
      en: 'A physics simulation platform for the classroom, built around a hand-made engine, real-time data and an AI co-pilot that turns natural language into experiments.',
      yue: '為物理課堂而砌嘅模擬平台：自研物理引擎、即時數據，加埋一個識聽人話嘅 AI 助手，將一句說話變成實驗。',
      zh: '为物理课堂打造的模拟平台：自研物理引擎、实时数据，再加一个能听懂自然语言的 AI 助手，把一句话变成实验。',
    },
  },
  {
    name: 'Turing Complete',
    year: '2026',
    kind: 'Logic circuit lab',
    href: 'https://github.com/STAR-0501/turing-complete',
    art: 'turing',
    tags: ['Python', 'Flask', 'LLM', 'Simulation'],
    summary: {
      en: 'A visual logic-circuit laboratory with manual wiring and AI auto-build. Start with a single gate; end up with something that almost thinks.',
      yue: '一個視覺化邏輯電路實驗室：可以自己駁線，又可以叫 AI 自動砌。由一粒 logic gate 開始，最後砌到一個幾乎識諗嘢嘅系統。',
      zh: '一个可视化逻辑电路实验室：可以自己接线，也可以让 AI 自动搭建。从一个 logic gate 开始，最后做出一个几乎会思考的系统。',
    },
  },
  {
    name: 'StarXSS',
    year: '2025',
    kind: 'Security playground',
    href: 'https://github.com/STAR-0501/StarXSS',
    art: 'starxss',
    tags: ['Web security', 'XSS', 'JavaScript'],
    summary: {
      en: 'A security playground for understanding XSS from the inside. Break it, understand why it broke, then patch it and try again.',
      yue: '一個由內到外理解 XSS 嘅安全實驗場。拆爛佢、搞清楚點解會爛，再修返好，然後再試。',
      zh: '一个从内部理解 XSS 的安全实验场。拆开它、搞懂为什么会坏，再修好，然后继续尝试。',
    },
  },
  {
    name: 'OI Archive',
    year: '2025',
    kind: 'Algorithm archive',
    href: 'https://github.com/keenranlee/OI',
    art: 'oi',
    tags: ['C++', 'Algorithms', 'Data structures', 'OI'],
    summary: {
      en: 'A growing archive of competitive-programming solutions and algorithm notes. C++ all the way down, with the occasional 2am breakthrough.',
      yue: '一個不斷長大嘅競賽程式設計檔案庫：C++ 解題、演算法筆記，同埋偶爾喺凌晨兩點出現嘅靈光一閃。',
      zh: '一个不断长大的竞赛编程档案库：C++ 题解、算法笔记，以及偶尔在凌晨两点出现的灵光一闪。',
    },
  },
  {
    name: 'Keenran Space',
    year: '2026',
    kind: 'Personal website',
    href: 'https://github.com/keenranlee/keenranlee.github.io',
    art: 'space',
    tags: ['React', 'TypeScript', 'WebGL', 'Design'],
    summary: {
      en: 'This site: a bilingual playground with a WebGL aurora, cross-page view transitions, a hand-rolled notebook and a very hidden studio.',
      yue: '就係你而家睇緊呢個：雙語遊樂場、WebGL 極光、跨頁面轉場、手砌筆記本，仲有一間好隱蔽嘅工作室。',
      zh: '就是你现在看到的这个：三语游乐场、WebGL 极光、跨页面转场、手搓笔记本，还有一间很隐蔽的工作室。',
    },
  },
];
