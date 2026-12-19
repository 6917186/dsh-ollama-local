# 架构与接口说明

Ollama Local 是一个纯 ESM 的 DSH bundle，无第三方运行时依赖。宿主侧（Node.js）负责本地进程、Ollama 协议与 DSH LLM 适配；浏览器侧是打包为单文件的 React 应用，由 DSH 客户端插件加载器挂载。

## 模块

| 模块 | 职责 |
| --- | --- |
| `src/index.js` | 宿主入口：加载配置、创建服务、注册 `ollama-local` 适配器、挂载 `/api/ollama-local`、按需自动启动引擎；插件卸载时清理定时器、下载任务、子进程 |
| `src/config.js` | 默认值、校验、配置存储（`~/.dsh/dsh-ollama-local/config.json`）、公开视图脱敏、仓库地址解析、语义版本比较 |
| `src/adapter.js` | `LlmAdapter` 实现：模型目录、意图能力推断、消息规范化、NDJSON 流式解析、工具调用聚合、错误归一化 |
| `src/chat.js` | 独立对话页使用的无状态多轮工具循环；只执行 `get_current_time`，限制轮数与输出大小 |
| `src/runtime.js` | 本地 Ollama 的发现、健康探测、子进程生命周期、模型拉取/卸载/删除、HTTP 客户端 |
| `src/engine-installer.js` | 官方引擎发布资产选择、下载、SHA-256 校验、安全解压与取消 |
| `src/self-update.js` | GitHub 提交差异比较、仅变更文件下载、快照、原子替换、回滚与状态保存 |
| `src/http-api.js` | 同源管理 API、JSON 限制、错误映射、请求取消 |
| `lib/client.js` | DSH Web 单文件客户端；管理台与对话 UI |
| `test/backend.test.mjs` | 14 项不依赖网络/真实 Ollama 的 Node 内置测试 |

## 请求路径

### DSH 原生调用

```text
DSH llm.stream({ provider: 'ollama-local', model, messages, tools, ... })
  → OllamaAdapter.stream()
  → 规范化 GenerateOptions → POST /api/chat { stream: true }
  → Ollama NDJSON（thinking / content / tool_calls / done / usage）
  → StreamChunk：block-start / reasoning-delta / text-delta / tool-call-delta / block-end / usage / finish
  → DSH 对话 UI 与工具执行器
```

消息映射保留顺序：system/developer 提示合并进系统消息；用户文本、助手文本与思考、工具调用、工具结果依次转换。工具结果转成 `role: tool` 并带 `tool_name`；工具 schema 保留名称、描述和 JSON Schema 参数。模型返回不完整的工具参数或非法 JSON 时给出明确失败而不是静默截断。

失败会映射到 DSH `LlmFailure.code`：本地模型不存在为 `MODEL_NOT_FOUND`，服务异常为 `SERVER`，超时/中止为 `ABORTED`/`STREAM_INTERRUPTED`，空响应为 `EMPTY_RESPONSE`，协议错误为 `INVALID_REQUEST`/`BAD_RESPONSE`。适配器不自动重试，遵循 DSH 的重试策略。

### 管理 API

前缀 `/api/ollama-local`，与 DSH Web 同源。写操作在请求带 `Origin` 时必须与 Host 同源（否则 403），请求体受大小限制。

| 方法与路径 | 作用 |
| --- | --- |
| `GET /status` | 引擎状态、端点数、版本、模型数、更新/安装状态摘要 |
| `GET /models` | 已安装模型与解析后的元数据 |
| `GET /models/show?name=…` | 单个模型的详细信息 |
| `GET /engine/install/status` | 当前/上次安装的阶段、进度与错误 |
| `GET /update/check` | 检查 GitHub 最新提交，不写磁盘 |
| `POST /config` | 校验并保存设置；端口/模型目录等改变时按需重启自有进程 |
| `POST /engine/start` `stop` `restart` | 控制服务；只允许停止本插件启动的进程 |
| `POST /engine/install` `engine/install/cancel` | 下载安装 Ollama（Windows x64）；取消正在进行的任务 |
| `POST /pull` | 拉取模型，返回进度流 |
| `POST /delete` | 删除本地模型（Ollama 对应接口） |
| `POST /unload` | 卸载已加载到显存的模型 |
| `POST /chat` | 演示对话（NDJSON 流式返回）；支持时间工具闭环 |
| `POST /update/apply` | 下载变更并更新插件自身；失败回滚，返回备份位置 |

### 引擎进程边界

探测顺序：显式 `enginePath`、`PATH` 中的 `ollama`、Windows 常见安装目录。启动时使用 `ollama serve`，通过环境变量 `OLLAMA_HOST` 与可选 `OLLAMA_MODELS` 设置监听地址/模型路径。只有子进程句柄属于当前插件实例时才允许 `stop`，外部已运行的 Ollama 只被复用和探测。插件卸载时只终止自有子进程。

### 更新安全模型

1. 对比本地记录的安装提交与远程最新提交、包版本。
2. 获取远程文件树，按 blob SHA 与本地文件比较；仅下载发生变化的文件并在暂存区验证哈希。
3. 备份当前插件受影响的目录到 `~/.dsh/dsh-ollama-local/updates/backups/`。
4. 逐个原子替换。任何一步失败：删除临时文件、删除本次新增的文件、从快照恢复、返回错误。
5. 成功后写入安装提交、更新时间与变更列表。零差异只记录远程提交，不写业务文件、不建备份。

## 数据位置

| 路径 | 内容 |
| --- | --- |
| `%USERPROFILE%\.dsh\dsh-ollama-local\config.json` | 非敏感设置 |
| `…\updates\` | 更新状态、暂存目录与备份 |
| `…\downloads\` | 引擎安装下载的临时归档（解压完成后删除） |
| `…\runtimes\` | 一键安装的 Ollama 引擎文件 |
| 模型目录 | 默认由 Ollama 自身管理；可用 `modelsDir` 重定向 |

设置 `DSH_OLLAMA_HOME` 可整体重定向以上数据目录（模型存储目录仍由 `modelsDir` 或 Ollama 默认值决定）。

## 测试与扩展

`npm test` 使用 Node 内置 `node:test`，在沙箱环境以 `--test-isolation=none` 执行，不访问网络也不要求 Ollama 已安装。测试用注入的 `fetchImpl`、临时目录和真实本地 HTTP 服务器验证协议与安全边界。新增功能时优先给核心纯函数和可注入依赖的模块补测试，避免在测试中启动真实模型生成。
