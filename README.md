# 坡研 SlopeLab

面向土岩二元结构边坡研究的工作台。可以从现场照片或研究问题出发，查阅文献、对照案例，逐步核实变形迹象及其可能成因。

**[打开坡研网站](https://cadxld.github.io/-SlopeLab/)** · [图片解读](https://cadxld.github.io/-SlopeLab/#assistant?mode=image) · **[阅读《功能规划与提示词手册》](docs/roadmap-prompts.md)**

## 研究工具

| 工具与入口 | 可先尝试的操作 | 使用说明 |
| --- | --- | --- |
| [F01 图片标注](https://cadxld.github.io/-SlopeLab/#assistant?mode=image) | 选择[公开样图](assets/slope-field.jpg)，打开「标注」，手绘、修订并导出标注图层 | [标注与恢复](docs/photo-annotations.md) |
| [F02 破坏模式判识](https://cadxld.github.io/-SlopeLab/#assistant?mode=image) | 输入「局部近照可见单条裂缝」，点「仅本地判识」，再补充剖面或反证，对照十种候选解释 | [判识与反证](docs/failure-modes.md) |
| [F03 机理推演示例](https://cadxld.github.io/-SlopeLab/#assistant?mode=mechanism&source=sample) | 调整开挖日期，对照关系变化，切换图表并导出 SVG | [时序与因果](docs/mechanism.md) |
| [F04 多期对比样片](https://cadxld.github.io/-SlopeLab/#assistant?mode=compare&sample=1) | 挑选两期，检查对齐范围与误差，用滑块查看变化 | [对齐与误差](docs/epoch-comparison.md) |

上述试用步骤均可在浏览器内完成，无需调用模型。主动提交在线解读时，压缩照片及相应资料会发送到配置的模型服务。请使用有权处理的资料，刷新前保存需要的记录。

下载仓库后，可在根目录用 Node.js 24 运行 `node --test tests/*.test.mjs`，复核四项工具的前端逻辑。测试使用合成记录和公开目录，无需密钥。

## 手册速查

手册收录 15 项功能、18 个研究专题和 75 段可复制的提示词。每个功能和专题都提供开发与科研两种用法。选择一段，替换 `【】` 内的内容，再附上可用资料。

| 想做的事 | 从这里开始 |
| --- | --- |
| 分析边坡照片 | [原图标注](docs/roadmap-prompts.md#f01) · [破坏模式](docs/roadmap-prompts.md#f02) · [多期对比](docs/roadmap-prompts.md#f04) · [分析报告](docs/roadmap-prompts.md#f15) |
| 找课题、查论文 | [文献综述](docs/roadmap-prompts.md#f10) · [选题与创新点](docs/roadmap-prompts.md#f11) · [试验设计](docs/roadmap-prompts.md#f12) |
| 研究土岩二元结构 | [界面特性](docs/roadmap-prompts.md#t01) · [降雨](docs/roadmap-prompts.md#t02) · [开挖](docs/roadmap-prompts.md#t03) · [多因素耦合](docs/roadmap-prompts.md#t05) |
| 处理监测或三维资料 | [监测表](docs/roadmap-prompts.md#f06) · [结构面与点云](docs/roadmap-prompts.md#f13) · [高陡边坡](docs/roadmap-prompts.md#t09) · [无人机](docs/roadmap-prompts.md#t10) |
| 规划后续开发 | [功能目录](docs/roadmap-prompts.md#features) · [专题目录](docs/roadmap-prompts.md#topics) · [分阶段路线](docs/roadmap-prompts.md#roadmap) · [验收示例](docs/roadmap-prompts.md#example) |

本仓库包含公开站点文件与规划文档。手册中的版本为候选路线，实际可用功能以网站为准。分析结果用于科研讨论，工程与现场安全判断需由专业人员复核。
