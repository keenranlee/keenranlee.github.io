---
title: 呢個網站點樣呼吸
excerpt: 關於 WebGL 極光、頁面轉場、手砌 blog，同埋一啲令網站「有生命」嘅細節。
---

呢個網站係一個扮成首頁嘅遊樂場。

乾淨嘅字體同斯文嘅留白下面，其實藏住一個全螢幕 fragment shader、一塊可以畫嘢嘅粒子畫布、一個雙語 blog engine，仲有一個直接 commit 去 GitHub 嘅管理工作室。客觀嚟講，太多。但呢個就係 brief。

## 有理由嘅動畫

我鍾意動畫，但唔鍾意為動而動。好嘅動畫做三件事：話畀你知個嘢由邊度嚟、顯示有咩變咗、同埋令個介面有脈搏。

Hero 標題一行一行升起。卡片喺 cursor 下面傾斜幾度，離開就慢慢復原。Blog 封面會用瀏覽器嘅 View Transitions API 變形成文章封面，令頁面好似連續咗，而唔係換咗一頁。轉主題嗰陣，顏色由你撳落去嗰粒掣向外擴散。全部都唔係必需，但加埋一齊，個網站就似一件實物。

條 easing curve 好細，但好重要：

$$
\text{easeOutCubic}(t) = 1 - (1 - t)^3
$$

數字細細，感覺差好遠。一個 650ms 嘅 cubic ease，可以令平價嘅轉場都好似諗過度過。

## 一個好細嘅極光

背景係一個畫喺 WebGL canvas 上面嘅 fragment shader。佢疊咗四層類似 simplex 嘅 noise、將結果扭向 pointer、再用三個 accent 色同主題混合。冇 Three.js——只有一個 fullscreen triangle、一個 vertex shader，同大約 80 行 GLSL。

個 loop 故意好悶：

```ts
let raf = 0;
const start = performance.now();

function frame(now: number) {
  const time = (now - start) * 0.001;
  gl.uniform1f(timeLocation, time);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  raf = requestAnimationFrame(frame);
}
```

Tab 收埋嗰陣佢會停；`prefers-reduced-motion` 開咗，佢會變一張靜態圖；冇 WebGL，就退返去 CSS gradient。花巧嘅背景永遠唔應該係網站壞咗嘅原因。

## 筆記本

Blog 係一條好細嘅靜態出版管道。文章住喺一個 `posts.json`；網站攞佢返嚟，用 `marked` render Markdown、用 DOMPurify 清乾淨、再喺 client 做 syntax highlighting。管理工作室可以匯入 Butterfly 格式嘅 Markdown、預覽，然後經 GitHub API commit 個 JSON 去發佈。

```mermaid
flowchart LR
  A[Markdown] --> B[marked]
  B --> C[DOMPurify]
  C --> D[Article]
  E[Admin studio] --> F[GitHub API]
  F --> G[posts.json]
  G --> D
```

有需要嘅 extension 先加：KaTeX 處理公式、Mermaid 畫圖、highlight.js 上色，同埋每段 code 都有 copy button。

| 層 | 選擇 | 原因 |
| --- | --- | --- |
| Build | Vite + React + TypeScript | 快、悶、可靠 |
| Motion | Framer Motion + CSS | 每個時刻用啱嘅工具 |
| Background | 原生 WebGL | 為一個 shader 唔想加 dependency |
| Content | JSON + Markdown | 喺邊度都容易 commit |

## 悶但重要嘅部分

無障礙唔係最後加上去嘅 feature。每一個互動都用鍵盤去得到。網站有清楚嘅 focus ring、skip link、語意化 landmark，同埋一個真係會停動畫嘅 reduced-motion mode。Custom cursor 喺 touch device 會消失。GitHub API 瞓着咗，頁面都仲行到。

效能都係設計嘅一部分。Shader resolution 有上限；Mermaid 同 admin bundle 只會喺需要時載入；字體係自己 host，用 `font-display: swap`；blog 有 local cache，所以跳轉好快。

## 仲喺度起

個人網站最好嘅地方，就係佢永遠都唔需要「完成」。已經有更多實驗等緊：正式嘅 archive、RSS、filter 嘅 view transitions，或者 playground 入面一個細細嘅合成器。

而家已經夠：一個有生命、載入得快、後面仲有間好隱蔽嘅工作室嘅地方。

> 網站係一場對話：一個係整佢嘅人，一個係啱啱路過嘅人。

多謝你路過。
