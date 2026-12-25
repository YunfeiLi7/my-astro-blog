<p align="center">
  <b>寒柳别苑</b> · 柳含知的个人博客 · Build in Public, Learn in Public
</p>

<div align="center">

[![Blog](https://badgen.net/badge/🌐/zylatent.com/blue)](https://zylatent.com)
[![Astro](https://badgen.net/badge/Astro/5.x/purple)](https://astro.build)
[![Code License](https://badgen.net/badge/code%20license/MIT/green)](https://github.com/ZhouYinLong-lab/my-astro-blog/blob/main/LICENSE)
[![Content License](https://badgen.net/badge/content%20license/CC%20BY--NC--SA%204.0/blue)](https://github.com/ZhouYinLong-lab/my-astro-blog/blob/main/LICENSE-CONTENT.md)
[![Status](https://badgen.net/badge/status/active/green)](https://github.com/ZhouYinLong-lab/my-astro-blog/actions)
[![GitHub stars](https://badgen.net/github/stars/ZhouYinLong-lab/my-astro-blog)](https://github.com/ZhouYinLong-lab/my-astro-blog/stargazers)
[![Made with Love](https://badgen.net/badge/made%20with/❤️/ff69b4)](https://zylatent.com)

</div>

## 折柳 · 与朋友共写回忆

[操作录屏](docs/preview/willow.webm?raw=true) · [手机画面](docs/preview/willow-mobile.jpg) · [展开旧笺](docs/preview/willow-letter.jpg) · [给园主的开通指南](docs/willow-supabase.md)

![折柳，临水的柳枝上悬着写有旧事的纸笺](docs/preview/willow.jpg)

点庭院柳枝旁的「折柳」朱印进入 `/willow/`。按关系或年份选一枝，点「起风了」随机读一枚旧笺。笺下的小红坠标出同一段故事里有几次落款。右上角的「折柳集」能按年份、署名和正文查找。

首批十枚笺摘自柳含知的[公开旧文](src/data/willow.json)，以发文日为笺上日期。没有数据库也能读笺。开通共写后，园主可在空绳或旧笺上生成一份邀请，朋友无需账号即可投稿。园主通过后才会公开。过客可以写飘笺，园主也可以把一段话封存到未来。

## 寒柳别苑 · 四时庭院

[观看 28 秒交互演示](docs/preview/courtyard.webm?raw=true) · [九幅开场一览](docs/preview/album.jpg) · [手机庭院](docs/preview/courtyard-mobile.jpg) · [四季与操作说明](docs/world-seasons.md)

![寒柳别苑冬景](docs/preview/courtyard.jpg)

首页按徐州时令展开画卷。点「春夏秋冬」可随时赏[春花](docs/preview/spring.jpg)、[夏柳](docs/preview/summer.jpg)、[秋枫](docs/preview/autumn.jpg)和[冬雪](docs/preview/courtyard.jpg)。点朱印或旁边的地标，就能看见它在下一页化为粒子画。滚动鼠标、向上轻扫或按 Page Down 即可进入栏目。按 Esc 可回到画前。

| [月门 · 近况](docs/preview/gate.jpg) | [藏书楼 · 博客](docs/preview/library.jpg) | [垂柳 · 造物录](docs/preview/making.jpg) |
| :---: | :---: | :---: |
| ![月门](docs/preview/gate.jpg) | ![藏书楼](docs/preview/library.jpg) | ![垂柳](docs/preview/making.jpg) |
| [湖石 · 语义花园](docs/preview/rocks.jpg) | [水亭 · 会客间](docs/preview/pavilion.jpg) | [石桥 · 友链](docs/preview/bridge.jpg) |
| ![湖石](docs/preview/rocks.jpg) | ![水亭](docs/preview/pavilion.jpg) | ![石桥](docs/preview/bridge.jpg) |
| [松庐 · 居士自序](docs/preview/hut.jpg) | [乌篷船 · 别苑杂务](docs/preview/boat.jpg) | [荷塘 · 临水选文](docs/preview/lotus.jpg) |
| ![松庐](docs/preview/hut.jpg) | ![乌篷船](docs/preview/boat.jpg) | ![荷塘](docs/preview/lotus.jpg) |

[临水选文](docs/preview/pond.jpg)支持按分类与篇名筛选。点[湖边的造物树](docs/preview/willow-entry.jpg)进入造物录，墨点会聚成真实的项目封面和标题。无法使用 WebGL 时，粒子画由 Canvas 2D 绘制，语义花园提供[可搜索的二维地图](docs/preview/semantic.jpg)。

[苑中近况](docs/preview/light.jpg) · [夜间主题](docs/preview/dark.jpg) · [文章阅读与目录](docs/preview/reading.jpg) · [别苑画廊](docs/preview/gallery.jpg)

<details>
<summary>手机上的居士自序与语义花园</summary>

<p align="center">
  <img src="docs/preview/hut-mobile.jpg" alt="手机端松庐" width="42%">
  <img src="docs/preview/semantic-mobile.jpg" alt="手机端语义花园" width="42%">
</p>

</details>

## 关于

**寒柳别苑** — 柳含知的个人技术博客。南京大学智能科学与技术专业在读，主攻 AI、全栈开发与创意技术。

写代码、翻译兰波、做互动网页、偶尔散文。Build in public, learn in public.

> 盖闻乾元资始，令序惟春；二月建卯，苍龙奋伸。
> 君生吉日，正当雷乃发声之候；气禀清刚，恰是蛰虫始振之辰。

- 🏠 博客：[zylatent.com](https://zylatent.com)
- 🔧 GitHub：[ZhouYinLong-lab](https://github.com/ZhouYinLong-lab)
- 📺 B站：[柳含知](https://space.bilibili.com/511060666)
- ✉️ Email：Liuhanzhi23@outlook.com / Liuhanzhi514@gmail.com

## 特性

- 米纸与青墨两套主题，保留原有主题标识和访客偏好。配色见 [Tailwind 配置](tailwind.config.mjs)。
- 页脚画廊与全屏背景共用[画作清单](src/components/paintings.ts)，日间 39 条、夜间 42 条，支持暂停、前后切换和全画欣赏。图源见[馆藏记录](public/background/gallery/README.md)。
- 站名采用 [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) 的[题字子集](src/styles/hanliu-title.woff2)，附 [OFL 1.1 许可](public/fonts/OFL-MaShanZheng.txt)。正文采用霞鹜文楷，代码采用 JetBrains Mono。
- 10 种语言界面 (zh / en / fr / ja / ko / es / de / ru / pt / it)
- Pagefind 全文搜索
- TailwindCSS + daisyUI 响应式设计
- RSS 订阅
- 动态 OG 图片生成 (satori + sharp)
- KaTeX 数学公式渲染
- Twikoo 评论系统
- MDX 自定义组件（时间线、折叠块、GitHub 卡片、音乐播放器……）
- 站点地图 & SEO
- Swup / View Transitions 页面过渡动画

## 项目结构

```
my-astro-blog/
├── src/
│   ├── content/blog/        # 文章 (MDX + MD)
│   ├── pages/               # 路由
│   │   ├── blog/            # 列表 / 文章 / 归档 / 标签 / 分类 / 搜索
│   │   ├── chores/          # 更新日志 / 热力图
│   │   └── ...              # 关于 / 造物录 / 友链 / 后院 / 人文十问
│   ├── components/          # Astro 组件
│   │   ├── mdx/             # MDX 自定义组件
│   │   ├── widgets/         # 通用组件
│   │   └── comments/        # Twikoo 评论
│   ├── layouts/             # 布局
│   ├── i18n/                # 多语言翻译
│   ├── styles/              # SCSS 样式
│   └── utils/               # 工具函数
├── public/                  # 静态资源
├── frosti.config.yaml       # 站点配置
├── astro.config.mjs         # Astro 配置
└── tailwind.config.mjs      # TailwindCSS + daisyUI 配置
```

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Astro 5 |
| UI | TailwindCSS 3 + daisyUI 4 |
| 内容 | MDX / Markdown |
| 评论 | Twikoo |
| 搜索 | Pagefind |
| 数据库 | Supabase |
| 图标 | astro-icon |
| 代码高亮 | Expressive Code |
| 数学 | KaTeX |
| 格式化 | Biome |

## 文章 Frontmatter

```yaml
---
title: 文章标题        # 必填
description: 文章描述   # 必填
pubDate: 2025-01-01    # 必填
image: /img/cover.webp # 可选
categories: [做东西]   # 可选
tags: [Astro, 博客]    # 可选
badge: Pin             # 设为 Pin 可置顶
draft: true            # 草稿不会出现在列表中
featured: true         # 精选文章
---
```

## 链接

- 博客：[zylatent.com](https://zylatent.com)
- B站：[柳含知](https://space.bilibili.com/511060666)
- Twitter：[@Liuhanzhi23](https://x.com/Liuhanzhi23)
- 邮箱：Liuhanzhi23@outlook.com/Liuhanzhi514@gmail.com

## 许可

- **代码**：本项目的原创代码与修改部分采用 MIT License。根目录 `LICENSE` 同时保留了模板代码所需的上游版权声明。
- **文章与原创图表**：除另有说明外，采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，详情见 [`LICENSE-CONTENT.md`](LICENSE-CONTENT.md)。
- **第三方素材**：遵循各自的原始许可；文章或资源中的具体说明优先于仓库默认许可。
- 本站基于 [Frosti](https://github.com/EveSunMaple/Frosti) 主题构建。

---

<p align="center">柳含知 · 寒柳别苑</p>
