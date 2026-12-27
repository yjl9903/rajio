# Rajio Skill 按流程渐进披露

已实施。原来的入口和子代理说明合计 1,022 行，阶段操作、通用准则和委派要求交错。
拆分后，从新素材、已有 session 或单个 worker 任务进入时，都能直接找到当前步骤。
保留已审阅的操作要求和质量标准，沿用现有 session 格式与阶段顺序。

## 文档分层

```text
skills/rajio/
├── SKILL.md
├── agents/
│   └── openai.yaml
├── workflow/
│   ├── 00-prepare.md
│   ├── 01-transcribe.md
│   ├── 02-proofread.md
│   ├── 03-translate.md
│   ├── 04-refine.md
│   └── 05-verify.md
└── reference/
    ├── batch-review.md
    ├── cli-operations.md
    ├── principles.md
    ├── subtitle-qa.md
    └── source-review.md
```

[SKILL.md](../../skills/rajio/SKILL.md) 保留适用范围、显式调用条件、最高准则的必读链接和流程索引。
开始或恢复任一步骤前都要阅读 [最高准则](../../skills/rajio/reference/principles.md)。
六份流程文档开头也直接引用准则，并强调本步重点。其余材料按当前任务加载。

### 按步骤读取 workflow

编号表示阅读顺序。CLI 的 stage 与这六步分别管理，精修和验收沿用人工记录。

| 步骤 | 进入时机与完成条件 |
| --- | --- |
| [00 准备](../../skills/rajio/workflow/00-prepare.md) | 确认素材与 session 路径，准备 description、术语和疑点记录。 |
| [01 转录](../../skills/rajio/workflow/01-transcribe.md) | 运行 doctor、核对版本和上传授权，推进到日文校对。主转录失败时报告并暂停，未经用户要求不得重试或重置。 |
| [02 校对](../../skills/rajio/workflow/02-proofread.md) | 先逐一处理建议补丁，再委派校对。主代理合并结果并通读全篇日文，验证后提交。 |
| [03 翻译](../../skills/rajio/workflow/03-translate.md) | 委派中文初稿，主代理检查跨批一致性、缺译和术语，通读全篇后提交并首次导出。 |
| [04 精修](../../skills/rajio/workflow/04-refine.md) | 初稿导出后由主代理至少精修三轮，每轮通读全篇、检查回归并复读修改处。导出前通读单独计数。精修后重新导出，有改动时一并提交。 |
| [05 验收](../../skills/rajio/workflow/05-verify.md) | 核对精修记录、session 和 SRT/ASS 产物，至少抽查两轮，报告剩余警告、疑点和审阅限制。 |

### 按需读取 reference

- [最高准则](../../skills/rajio/reference/principles.md) 集中说明忠实原意、字幕质量、人工审阅、代理职责、隐私授权和数据完整性。原始转录和 checkpoint 只读。翻译与精修中确认的日文错误只在翻译工作文件中成对修正 `ja` 和 `zh`。
- [CLI 操作](../../skills/rajio/reference/cli-operations.md) 在运行命令前读取。按需查当前命令的帮助，按此处理 dirty、reset 和验证失败。
- [批次审阅](../../skills/rajio/reference/batch-review.md) 在委派前读取，明确分批、并发、输入、补丁、复读、验收和命令权限。
- [字幕 QA](../../skills/rajio/reference/subtitle-qa.md) 在校对、翻译、精修和验收时读取，解释阈值、检查范围、警告判断和 `skip_checks`。技术检查不能代替逐段通读。
- [源内容核对](../../skills/rajio/reference/source-review.md) 在遇到听辨或画面疑点时读取。局部重转录受上传授权范围约束，clip 失败可继续当前批次并记录疑点。

## 委派与批次验收

日文校对和中文翻译初稿的每一批都必须委派。缺少子代理能力时停在对应人工阶段。
两个完整的 worker 模板分别放在 02 和 03。翻译 worker 只需掌握初稿要求，无需预读 04。
主代理在发送模板前展开 skill 和 session 的绝对路径，给出随机标签、范围、阶段和上传授权范围。
worker 只在 session 内交付修改建议。主代理负责应用补丁、维护 description、全篇审阅、提交和导出。

### 批次边界

`segments list` 按起点选择字幕，带范围的补丁校验会检查与范围重叠的所有字幕。
主代理根据当前工作文件划分相邻的 `[start, end)` 范围，每条字幕恰好归入一批。
分界放在字幕间隙或共用端点，连续重叠的字幕归入同一批。委派和补丁使用相同的起止时间。
worker 仅读取邻批作为上下文，发现跨界时交回主代理重新分批。调整时间后重新核对边界。

### 批次结果

- 有改动时，worker 对补丁执行 dry-run，复读整批和每处修改后的字幕。继续修改后重新验证。仅在 `fatal` 和 `error` 都为零时提交可用补丁，并解释剩余警告。
- 无需改动时，worker 完整复读后报告 `no-change`、覆盖范围和疑点，跳过空补丁和 dry-run。主代理按原阶段、原范围运行 `rajio check`，核对覆盖、警告、零阻塞和翻译完整性。
- 有阻塞时，列明问题和原因，由主代理处理或重新委派。批次通过后仍需全篇审阅和阶段验证。

## CLI 阶段提示

主流程成功停下时，保留当前阶段、下一步或完成信息，只在最终停点追加包内文档的绝对路径。
失败时不追加引导。单步推进到人工阶段且状态为 `pending` 时，先提示运行 `rajio <target>`
初始化工作文件。进入 `waiting` 后再提示编辑并运行 `--commit`。

| 停点 | 追加的文档 |
| --- | --- |
| `audio`、`transcript_raw` | `01-transcribe.md` |
| `transcript_work` | `02-proofread.md` |
| `translation_work`、`export` | `03-translate.md` |
| 首次完成导出或恢复 `done` | 依次列出 `04-refine.md`、`05-verify.md` |

`done` 仅记录 CLI 已完成导出。恢复任务时仍需核对精修和验收记录。

## 兼容与验证

旧的独立子代理文档已移除，仓库内引用已更新，不保留旧路径。沿用
[Skill 与 CLI 版本同步方案](018-rajio-skill-cli-version-sync.md)，构建时整体复制 skill。
术语继续由 `description.md` 管理，[独立术语表](../todo/02-independent-glossary.md) 单独跟进。

- 工作流回归测试覆盖单步初始化、人工编辑、导出与恢复、失败时的提示。
- 用临时 session 核对跨界与安全分界下的 dry-run 结果，以及无改动批次的范围检查和缺译拦截。
- 校验 skill 结构、相对链接、锚点和 worker 模板路径，比较构建产物与源目录。
