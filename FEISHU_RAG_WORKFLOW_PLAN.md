# Feishu RAG 工作流 TODO & 实施方案

> 目标：基于当前 `feishu-mcp-server`，搭建一条「只查多维表 → 读飞书文档 → 多文档综合 → 模板化输出」的高精度 RAG 工作流。

---

## 一、总体目标

- 从「多维表格 + 若干文档」升级为：
  - 支持多种飞书文档链接格式（`docx` / `wiki` / `doc` / 未来的 `file`/`pdf`）的一致读取能力；
  - 支持按「规格书 / 分析报告 / 总结 / 复盘」等不同模板自动选择输出形态；
  - 搜索只在指定 Bitable 内进行，提升相关性与可控性。

---

## 二、TODO 列表总览

> 为了先把 Demo 跑通，整体迭代分为三个阶段：
> - Phase 0：Demo 范围（当前要做的）—— 只支持少量手工录入的 docx/wiki/pdf 文档，走统一 RAG + 模板切换；
> - Phase 1：正式接入更多 Feishu 文档类型与 Drive 文件，扩展读取能力；
> - Phase 2：自动化归档与索引表同步（从已有系统和空间中自动抓文档）。

### 1. 文档读取能力扩展

- [ ] 梳理当前已支持的文档类型与接口（`docx` / `wiki` / `doc`）。
- [ ] 为 `file`/`pdf` 设计读取策略（Feishu Drive API 或导出后再解析）。
- [ ] 在服务层抽象统一的「文档读取服务」，对外提供统一结构：
  - `id` / `type` / `title` / `content` / `meta`。
- [ ] Code 节点统一解析链接（URL → `{ type, token, url }`），根据类型选择 MCP 工具。
- [ ] 对多篇文档内容做统一合并（用于下游 LLM 消费）。

### 2. 智能模板切换（规格书 / 报告 / 总结 / 复盘）

- [ ] 在现有 LLM1（理解用户意图）之后新增一个「输出类型分类器」`type_classifier`。
- [ ] 定义标准输出类型标签：
  - `"spec"`：需求规格书 / PRD；
  - `"report"`：分析报告 / 调研报告；
  - `"summary"`：简单总结 / 概览；
  - `"postmortem"`：Bug / 事故复盘。
- [ ] 使用条件路由（If / Switch）将不同类型流向不同的 LLM 模板节点。
- [ ] 为每种类型配置独立的提示词模板（结构化输出）。
- [ ] 在终点使用统一的「直接回复」节点收口。

### 3. 检索相关性与体验优化

- [x] 将搜索改为大小写不敏感，支持在「文档标题 / 智能摘要 / 项目名称」三列中模糊匹配。
- [ ] 在 Bitable 中增加可选字段：
  - 文档类型（规格书 / 复盘 / 报告等标签）；
  - 优先级、版本号等，用于过滤和排序。
- [ ] 搜索结果为空时，在 LLM 中提供更友好的解释和「建议关键词」。

### 4. 监控与调试

- [ ] MCP Server 日志中记录：
  - 每次 FQL `filter` 的具体表达式；
  - 命中记录数量和耗时。
- [ ] 在 Dify Flow 中为关键节点（搜索 / 迭代 / LLM2）保留调试快照。
- [ ] 预留一条「自检 Flow」，用固定 query + 固定文档集做回归测试。

### 5. 索引表（Bitable）建设与自动归档

- [ ] Demo 阶段：约定一张「知识索引表」，手工录入测试用文档（docx/wiki/pdf）及元数据：
  - 文档标题 / 项目名称 / 文档链接 / 文档类型 / 智能摘要等。
- [ ] 明确后续正式环境的「目标空间」：例如某个知识库空间、项目空间、Drive 文件夹等。
- [ ] 设计自动归档流程：
  - 定期扫描目标空间内新增 / 更新的文档和文件；
  - 自动提取基本元数据（标题、创建人、时间、路径）；
  - 调用统一文档读取服务抽取简要摘要；
  - Upsert 到 Bitable 索引表（新增或更新对应记录）。
- [ ] 为自动归档流程增加「人工校对入口」：方便运营 / 项目标负责人修正摘要与标签。

---

## 三、文档读取能力扩展：实施细节

### 1. 当前状态（基于本仓库）

- 文档链接来源：
  - 来自 Bitable 的「文档链接」列（例如 `文档链接`，类型为 URL），Bitable 作为统一的「知识索引表」；
  - Demo 阶段可以由人工往索引表里录入少量测试文档（包括 docx/wiki/pdf 等），便于快速验证链路。
- MCP 层：
  - `search_bitable_records` 工具返回：
    - `query` / `matchedCount` / `documentLinks` 数组。
  - Code 节点：
    - 使用正则从 URL 中解析 `/docx/` / `/wiki/` / `/doc/` 后的 token；
  - `GET_FEISHU_DOCUMENT_RAW`：
    - 使用 `src/client/documents/document-client.ts` 调用 Feishu docx API；
    - 目前主要支持 docx 文档及部分 wiki 对应的 docx。
- 尚未统一：
  - File / PDF 类型的读取；
  - 不同类型文档的返回结构。

### 2. 链接解析与类型识别

在 Dify 的 Code 节点中，将「文档链接」解析为统一结构：

```jsonc
[
  {
\t"type": "docx" | "wiki" | "doc" | "pdf" | "file" | "other",
\t"token": "ZjWYwwdaXiqhaHkXYFGcrSG8nXg",
\t"url": "https://ai.feishu.cn/wiki/ZjWYwwdaXiqhaHkXYFGcrSG8nXg?from=from_copylink"
  }
]
```

识别规则示意：

- `feishu.cn/docx/` → `type = "docx"`；
- `feishu.cn/wiki/` → `type = "wiki"`；
- `feishu.cn/doc/` → `type = "doc"`；
- `feishu.cn/file/` 或带 Drive 标记 → `type = "file"` / `pdf`；
- 其他 → `type = "other"`（暂不处理）。

### 3. 统一文档读取服务（服务层设计建议）

在 `src/services/documents` 目录中新增一个统一的服务类，例如：

- `UnifiedDocumentService`（命名可根据具体风格调整），职责：
  - 接收 `{ type, token, url }`；
  - 根据 `type` 调用不同底层 Client：
    - `docx/wiki/doc` → 复用现有 `DocumentService` 和 `DocumentClient`；
    - `file/pdf` → 新增 `DriveService`（需要 Feishu Drive API 支持）。
  - 统一返回：

```ts
interface UnifiedDocumentContent {
  id: string;
  type: string;
  title?: string;
  content: string;
  meta?: Record<string, unknown>;
}
```

### 4. MCP 工具层的统一入口（可选）

- 在 `src/server/tools/document-tools.ts` 中新增一个工具，例如：
  - `get_feishu_document_unified`；
- 用途：
  - 外部只需要传 `{ type, token, url }`；
  - 工具内部调用 `UnifiedDocumentService`，返回统一结构；
  - 便于 Dify 迭代节点统一配置。

### 5. Dify Flow 侧调整建议

1. Code 节点：  
   - 从 `search_bitable_records` 输出中解析出 `[{ type, token, url }]`。
2. 迭代节点：  
   - 迭代上述数组，调用统一文档读取工具，得到一组 `UnifiedDocumentContent`。
3. 合并节点（Code）：  
   - 将多篇文档合并为一个大 `context` 字符串（可加标题、分隔符）。

---

## 四、智能模板切换：实施细节

### 1. 现有结构回顾

当前典型链路：

1. 用户输入（自然语言问题）；  
2. LLM1：抽取 `focus_point` / `search_query`；  
3. `search_bitable_records`：在 Bitable 内按 FQL 搜索；  
4. Code：解析文档链接 → 文档 token；  
5. 迭代 + 文档读取工具：获取多篇文档内容；  
6. LLM2：使用单一模板生成回答。

### 2. 新增输出类型分类器：`type_classifier`

在 LLM1 后新增一个 LLM 节点，专门判断输出类型。

- 输入：
  - 用户原始问题；
  - LLM1 的 `focus_point`。

- 需要识别的类型：
  - `"spec"`：需求规格书 / 详细需求说明；
  - `"report"`：分析报告 / 调研报告；
  - `"summary"`：简单总结；
  - `"postmortem"`：Bug / 事故复盘。

- 输出（约定统一格式）：

```json
{"type": "spec" | "report" | "summary" | "postmortem"}
```

### 3. 条件路由（If / Switch 节点）

根据 `type_classifier.type` 进行路由：

- `type == "spec"` → 走到 `LLM_SPEC` 节点；
- `type == "report"` → 走到 `LLM_REPORT` 节点；
- `type == "postmortem"` → 走到 `LLM_POSTMORTEM` 节点；
- 其他或空 → 走到 `LLM_SUMMARY` 节点。

所有这些 LLM 节点共用相同的输入变量：

- `focus_point`：用户最关心的问题（来自 LLM1）；
- `context`：多文档汇总内容（来自文档读取与合并节点）。

### 4. 各类型 LLM 模板建议（示意）

#### LLM_SPEC（规格书）

- 角色：高级产品经理；
- 结构建议：
  - 一、需求背景；
  - 二、目标与范围；
  - 三、业务流程 / 使用场景；
  - 四、功能需求（按模块分条）；
  - 五、非功能需求（性能 / 安全 / 合规等）；
  - 六、验收标准；
- 要求：
  - 严格基于文档事实；
  - 未覆盖部分要显式说明。

#### LLM_REPORT（分析报告）

- 角色：业务分析师 / 研究员；
- 结构建议：
  - 一、问题背景；
  - 二、现状与关键数据；
  - 三、风险与问题；
  - 四、解决方案与行动建议；
  - 五、后续跟进项。

#### LLM_POSTMORTEM（复盘）

- 角色：技术负责人 / SRE；
- 结构建议：
  - 一、事件概述；
  - 二、影响范围与严重度；
  - 三、根因分析；
  - 四、临时止血措施；
  - 五、长期改进计划；
  - 六、Owner 与 DDL。

#### LLM_SUMMARY（总结）

- 角色：总结助手；
- 结构建议：
  - bullet point 列出核心要点；
  - 最后给一段简短整体结论。

在实际实现时，可以为每个 LLM 节点写一套完整的提示词，并在 Dify 中复制使用。

---

## 五、检索相关性：已实施改动说明

在当前仓库中，`src/services/sheets/sheet-service.ts` 的 `searchRecords` 已经做了如下改动：

- 使用 `LOWER()` 实现大小写不敏感；
- 支持在「智能摘要 / 文档标题 / 项目名称」三列中模糊匹配：

```ts
const filter = `OR(
  FIND(LOWER("${sanitizedQuery}"), LOWER(CurrentValue.[智能摘要]))>0,
  FIND(LOWER("${sanitizedQuery}"), LOWER(CurrentValue.[文档标题]))>0,
  FIND(LOWER("${sanitizedQuery}"), LOWER(CurrentValue.[项目名称]))>0
)`;
```

这使得诸如 `Alpha` / `alpha` / `ALPHA` 等不同大小写形式都能命中同一批记录。

---

## 六、后续建议

1. **优先级排序（按阶段）**
   - Phase 0（Demo 阶段）：
     - 固定一张「知识索引表」（Bitable），手工录入少量测试文档；
     - 仅支持 `docx` / `wiki` / `pdf`（其中 pdf 通过 Drive 文本导出参与 RAG）；
     - 打通：多维表检索 → 多文档读取 → 模板化输出（至少支持「总结」和「分析报告」两种模板）；
     - 不处理自动归档，只验证链路和体验。
   - Phase 1（扩展文档类型）：
     - 接入更多 Feishu 文档应用与 Drive 文件类型（例如更多 pdf / office 文件）；
     - 完成统一文档读取服务与 MCP 工具的实现，稳定支持多种 type；
     - 在索引表中增加文档类型 / 标签等字段，并在搜索中利用这些信息。
   - Phase 2（自动归档与运营化）：
     - 从已有系统和空间中自动抓取文档（知识库、项目空间、Drive 目录等）；
     - 自动抽取摘要与标签，Upsert 到 Bitable 索引表；
     - 为运营 / PM 提供「校对视图」，并持续优化检索权重与结果解释。

2. **测试与回归**
   - 为每种输出类型准备 2–3 个「标准问题 + 标准文档」用例；
   - 每次改动后在 Dify 中跑一遍，确认：
     - 检索结果条数符合预期；
     - 文档读取成功；
     - 模板切换正确；
     - 输出结构符合业务要求。

本文件旨在作为后续迭代的蓝图与共识文档，后续可以在此基础上继续补充具体接口、字段定义与示例。 
