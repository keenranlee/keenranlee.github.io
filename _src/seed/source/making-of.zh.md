---
title: 这个网站是怎么呼吸的
excerpt: 关于 WebGL 极光、页面转场、手搓 blog，以及一些让网站「有生命」的细节。
---

这个网站是一个伪装成首页的游乐场。

干净的字体和克制的留白下面，藏着一个全屏 fragment shader、一块可以画画的粒子画布、一个三语 blog engine，还有一个直接把文章 commit 到 GitHub 的工作室。客观来说，太多了。但这正是 brief。

## 有理由的动画

我喜欢动画，但不喜欢为了动而动。好的动画做三件事：告诉你某个东西从哪里来、显示发生了什么变化，并让界面有脉搏。

Hero 标题一行一行升起。卡片在光标下倾斜几度，离开后慢慢复原。Blog 封面用浏览器的 View Transitions API 变形为文章封面，让页面像连续的，而不是被替换。切换主题时，颜色从你按下的按钮向外扩散。它们都不是必需的，但加起来，整个网站更像一件实物。

一条很小的 easing curve 很重要：

$$
\text{easeOutCubic}(t) = 1 - (1 - t)^3
$$

数字很小，感觉差别很大。一个 650ms 的 cubic ease，可以让廉价的转场看起来像认真设计过。

## 一小片极光

背景是一个画在 WebGL canvas 上的 fragment shader。它叠加四层类似 simplex 的 noise，把结果朝指针方向弯曲，再用三个 accent 颜色和主题混合。没有 Three.js——只有一个 fullscreen triangle、一个 vertex shader，和大约 80 行 GLSL。

循环故意很无聊：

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

Tab 收起时它会暂停；用户开启 `prefers-reduced-motion` 时，它会变成一张静态图；没有 WebGL，就退回 CSS gradient。花哨的背景永远不该成为网站坏掉的原因。

## 笔记本

Blog 是一条很小的静态出版管线。文章住在一个 `posts.json` 里；网站取回它，用 `marked` render Markdown、用 DOMPurify 清理，再在 client 做 syntax highlighting。工作室可以导入 Butterfly 格式的 Markdown、预览，然后通过 GitHub API commit JSON 来发布。

```mermaid
flowchart LR
  A[Markdown] --> B[marked]
  B --> C[DOMPurify]
  C --> D[Article]
  E[Admin studio] --> F[GitHub API]
  F --> G[posts.json]
  G --> D
```

只有真正有用的 extension 才会加进来：KaTeX 处理公式、Mermaid 画图、highlight.js 给代码上色，以及每个代码块的 copy button。

| 层 | 选择 | 原因 |
| --- | --- | --- |
| Build | Vite + React + TypeScript | 快、无聊、可靠 |
| Motion | Framer Motion + CSS | 每个时刻用合适的工具 |
| Background | 原生 WebGL | 为一个 shader 不想加 dependency |
| Content | JSON + Markdown | 在哪里都容易 commit |

## 无聊但重要的部分

无障碍不是最后才加的功能。每一个互动都能用键盘到达。网站有清楚的 focus ring、skip link、语义化 landmark，以及一个真的会停止动画的 reduced-motion mode。Custom cursor 在触屏设备上会消失。GitHub API 睡着了，页面依然能用。

性能也是设计的一部分。Shader resolution 有上限；Mermaid 和 admin bundle 只在需要时加载；字体自己托管，使用 `font-display: swap`；blog 有 local cache，所以跳转很快。

## 还在搭建

个人网站最好的地方，是它永远不需要「完成」。已经有更多实验在排队：正式的 archive、RSS、filter 的 view transitions，或者 playground 里一个很小的合成器。

现在这样已经够了：一个有生命、加载很快、后面还有一间非常隐蔽的工作室的地方。

> 网站是一场对话：一边是创造它的人，一边是刚好路过的人。

谢谢你路过。
