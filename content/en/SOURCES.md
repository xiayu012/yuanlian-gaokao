# 英语内容来源

| 文件 | 内容 | 来源 | 许可 |
|---|---|---|---|
| words.json | 8000 个词：学习顺序、音标、中文意思、级别、词频 | 音标、释义、变形、COCA/BNC 词频来自 [ECDICT](https://github.com/skywind3000/ECDICT)；级别按《普通高中英语课程标准（2017年版2025年修订）》附录2 词汇表，文本取自 [YR7429/english-vocab-cn](https://github.com/YR7429/english-vocab-cn) | ECDICT：MIT；词表文本整理：CC BY-SA 4.0，本文件同样按 CC BY-SA 4.0 共享 |
| forms.json | 词形 → 原词（阅读时查词、算“认识的词占比”） | ECDICT exchange 字段 + 本站补充 | MIT |
| real/*.json | 2010–2022 全国卷高考英语：阅读理解、完形填空、七选五、语法填空、单项选择，含答案和解析 | [GAOKAO-Bench](https://github.com/OpenLMLab/GAOKAO-Bench) | Apache-2.0；本站修了 PDF 提取造成的排版错误和 17 处与选项顺序不符的答案，给语法填空每空标了语法点 |
| ext.json, listen.json（VOA 部分）, public/en-audio/voa/ | VOA Learning English 44 篇文章和原声（教育、日常语法、词汇故事、问问老师、美国故事、国家公园等），切成 1~2 分钟一段 | VOA 原文 learningenglish.voanews.com；文本、句子时间轴和 48k 重编码音频取自 [Andrew-liu/ListeningHub](https://github.com/Andrew-liu/ListeningHub) | VOA 自己制作的文字、音频属于公有领域（VOA 版权声明）。凡署名有美联社、路透社、法新社等通讯社参与的文章都没收；政治、总统类文章没收 |
| ext.json, listen.json（Let's Learn English 部分）, public/en-audio/lle/ | VOA 入门课 Let's Learn English 第一级 52 课、第二级 30 课的对话英文原文 | 英文对话取自 [1019666077-bit/wx-extract-mvp](https://github.com/1019666077-bit/wx-extract-mvp)（只用英文原文，没用它的中文翻译和测验） | VOA 公有领域。录音是本站用 [Kokoro](https://github.com/hexgrad/kokoro)（Apache-2.0）合成的，每个角色一个声音 |
| listen.json（仿高考部分）, public/en-audio/gk/ | 12 套仿高考格式听力（每套第一节 5 段短对话、第二节 5 段，共 20 题） | 本站编写：格式、长度、语速、题型按 2021–2024 全国卷真题统计；不是真题 | 本站；录音用 Kokoro 合成，英音美音都有 |
| ext.json, listen.json（分级短文）, public/en-audio/easy/ | 90 篇入门短文，分别只用前 300、450、600 个词 | 本站编写（入门课对词汇量 600 以下的学生太难，没找到可公开使用的同级材料） | 本站；录音用 Kokoro 合成 |
| 所有听力、简单文章的题目 | 每段 2~3 道三选一，带中文解析 | 本站编写，答案经另一遍独立作答核对 | 本站 |

真高考听力的录音和原文没有公开许可，所以没放；仿高考听力只学它的格式。

小学一级词表没有找到公开许可的官方版本，是按义务教育课标主题和词频推出来的。
2023–2024 年真题（GAOKAO-Bench-Updates）没有许可文件，暂不放进公开仓库。
生成：`node scripts/build-en.mjs`（构建时自动运行）。数据整理脚本在项目共享文件夹 english/ 下。
