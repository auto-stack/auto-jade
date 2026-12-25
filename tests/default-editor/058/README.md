# tests/default-editor/058

PLAN-058 的定向用例：AutoLookup 的版本化知识库来源提供方。**当前交付是提供方查询/授权/
失效分类半边**；真实窗口显示、双轨定位与可见回执尚未交付（见
[接口与缺口](../../../docs/plans/attachments/058-provider-contract.md)）。本目录不调用全量 gate、
不联网，也不把替身结果写成真实窗口回执。

## 实际消费路径

| 层 | 实际路径 | 准备（案内不构建） |
|---|---|---|
| HTTP 后端 | `src/back/api.at` 的 `Kp*` 类型与 `/api/knowledge-provider/1/{health,capabilities,lookup,reveal}` → `src/back/knowledge.at`，由 `auto-ui-tool gen-vue` 生成并编译 `auto-jade-a1a50636-back` | 先 `AUTO_UI_ACE_VUE=1 auto-ui-tool gen-vue .`，再运行 `node tests/default-editor/058/tools/prepare-backend.mjs`（最多等 240 s 的构建/连接；日志在 `.runtime/prepare-backend.log`） |
| 测试驱动 | 直接 spawn 生成的 Rust 二进制；`lib/service.mjs` 为每案复制 A/B 样本、写独立策略、分配随机端口并起服务 | 案例只启动已准备的二进制；二进制缺失/早于 `src/back/*.at` 以退出码 3 具名失败 |
| 输入/授权 | 策略 JSON（`AUTO_JADE_KNOWLEDGE_POLICY`）；每案凭据只以随机测试串存在 | `.runtime/<case>/policy.json` 可撤回；不是生产凭据 |
| 无真实网络 | loopback `127.0.0.1:<随机端口>` | 不访问外部地址 |

## 用例

| 用例 | 验证 | 本轮实际耗时 |
|---|---|---:|
| `058-v01-auth` | 凭据决定的 principal/app/library/doc 范围；未授权页与不存在词同形；自报字段不扩权；未授权前缀不占名额；逐操作撤权、重授、空授权、换库替换引用 | 885 ms，66/66 |
| `058-v02-content` | 三个固定样本（独立原字节 `[77,89)`、`[155,179)`、`[363,369)`）；首命中「保存」；BOM/CRLF/YAML/非 BMP；标题/别名/路径/YAML 不命中；空/坏页；同标题异壳；UTF-8 字节序；11 命中截 10 | 1081 ms，61/61 |
| `058-v03-limits-compat` | 512/513 字节（ASCII 与非 BMP 均按 UTF-8 计）；trim/空/NUL/错版本/错来源；旧 `search_wiki`/`read_source`/`source_state` 形状；工作区零写入；日志无凭据/查询/定位/根路径 | 895 ms，33/33 |
| `058-v04-invalidation` | 篡改范围/条目/版本/实例、改稿、删除、mtime 改变的同内容重建、缩授权、原策略重授均使旧引用 `stale_reference`；错主体/未知凭据/错版本；无窗口时不伪报成功 | 894 ms，51/51 |

上表是本轮实际墙钟时间（包含每案启动服务、夹具、断言和清理，不含准备期生成/编译）。每案均 ≤10 s。
入口：

```sh
node scripts/editor-check.mjs --plan 058 --list
node scripts/editor-check.mjs --plan 058
```

当前清单仅含无头后端项；`--desktop-only` 在真实可见定位交付前没有可签收项。

`probe-identity-gap.mjs` 不是可签收测试，是已复现缺口的诊断：同路径、同字节、保留原 mtime 的删除重建
仍复用相同 `resource_id` 和 `locator`。运行它应打印 `same? true same locator? true`。这证明严格
文件实例身份（G2）尚缺；不能把 `v04` 的 mtime 改变重建用例扩写成“同内容同元数据也能识别”。

## 证据口径与未验项

- 每个用例的结果 JSON 在 `.results/<case>.json`（忽略入库），包含 assertions、passed、wallMs 与空 failures。
  零断言/少断言由 `editor-check.mjs` 判失败。
- 授权拒绝的“无正文读取”由代码路径核对（先策略凭据再文档交集循环，无 `search_json`/全库路径）与响应同形
  性验证；本目录没有 OS 级文件读取审计仪器，不冒充已做内核监视。
- `reveal` 目前只交付“验证后不伪报成功”：对结构合法、范围/版本/代次/主体都匹配的引用返回
  `source_unavailable`，不会返回 `ok` 或 `visible:true`；真实控件定位、可见区域、撤权静置时限、
  无副作用 UI、Vue/AV 双轨与 AutoLookup live 联验都未执行。
- 直接向提供方端点发送缺失 JSON 字段会由生成路由的 `Json` 提取器返回 HTTP 400；AutoLookup 适配层发出
  的字段完整，其公开入口先行返回 `invalid_input`。该生成器层限制与三项上游缺口详见
  [058-provider-contract.md](../../../docs/plans/attachments/058-provider-contract.md) §7。
