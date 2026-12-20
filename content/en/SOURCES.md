# 英语内容来源

| 文件 | 内容 | 来源 | 许可 |
|---|---|---|---|
| words.json | 8000 个词：学习顺序、音标、中文意思、级别、词频 | 音标、释义、变形、COCA/BNC 词频来自 [ECDICT](https://github.com/skywind3000/ECDICT)；级别按《普通高中英语课程标准（2017年版2025年修订）》附录2 词汇表，文本取自 [YR7429/english-vocab-cn](https://github.com/YR7429/english-vocab-cn) | ECDICT：MIT；词表文本整理：CC BY-SA 4.0，本文件同样按 CC BY-SA 4.0 共享 |
| forms.json | 词形 → 原词（阅读时查词、算“认识的词占比”） | ECDICT exchange 字段 + 本站补充 | MIT |
| real/*.json | 2010–2022 全国卷高考英语：阅读理解、完形填空、七选五、语法填空、单项选择，含答案和解析 | [GAOKAO-Bench](https://github.com/OpenLMLab/GAOKAO-Bench) | Apache-2.0；本站修了 PDF 提取造成的排版错误和 17 处与选项顺序不符的答案，给语法填空每空标了语法点 |

小学一级词表没有找到公开许可的官方版本，是按义务教育课标主题和词频推出来的。
2023–2024 年真题（GAOKAO-Bench-Updates）没有许可文件，暂不放进公开仓库。
生成：`node scripts/build-en.mjs`（构建时自动运行）。数据整理脚本在项目共享文件夹 english/ 下。
