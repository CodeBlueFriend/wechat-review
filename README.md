# 微审 · 微信发布合规工作台

依据《微信小程序全类目上架合规检测 Skill 设计说明 V1.3》开发的本地只读审查器。国内监管与微信准入分别求值，程序初审、独立原件核验、总负责人签发及行动方案由一次调用完成。

当前交付为可运行的开发版本。真实官方规则和全类目映射尚不完整，不能作为已完成全类目验收或微信真实过审的证明。详见 [交付说明](docs/交付说明.md)。

## 开始使用

需要 Node.js 24。

```sh
git clone https://github.com/CodeBlueFriend/wechat-review.git
cd wechat-review
npm ci
npm run build
npm run demo
npm start
```

打开终端显示的本机地址（默认 http://127.0.0.1:4317）。macOS 可在完成构建后双击 `打开微审.command`。启动器支持选择本地目录、已有业务画像、脱敏证据、规则锁及旧报告；只读所选项目，不执行脚本或依赖。

`demo-out/report.html` 可直接离线打开；三轮虚构商城依次为 BLOCKED、INCOMPLETE、READY_FOR_SUBMISSION。示例中的官方核验状态、资质、账号和订单都是测试数据。

## CLI

```sh
node bin/wx-review.mjs --help
node bin/wx-review.mjs --version
node bin/wx-review.mjs inspect /path/to/project --artifact /path/to/build
node bin/wx-review.mjs scan /path/to/project --profile templates/profile.json --out review-out
node bin/wx-review.mjs rules refresh-lock --out policy.lock.json
node bin/wx-review.mjs gate /path/to/project --stage submit --artifact /path/to/build --profile /path/to/profile.json --evidence /path/to/evidence.json --lock policy.lock.json --out review-out
node bin/wx-review.mjs handoff --report review-out/report.json --role 开发
node bin/wx-review.mjs recheck /path/to/project --baseline review-out/report.json --artifact /path/to/new-build --evidence /path/to/new-evidence.json --out recheck-out
```

可用 `npm link` 安装 `wx-review` 命令。`scan` 和 `gate` 共用一个引擎；严格结论需要实际产物、有效证据和完整规则范围。`recheck` 默认为局部复查，不能产生正式提审就绪；正式复验用全量 `gate --baseline ...`。

退出码：0 就绪、1 工具错误、2 已确认强制项失败、3 必需项未完成。确认问题优先于未知，二者可以并存。

每次输出 `report.json`、中文 `report.html`、`report.md`、`report.sarif`、`fix-plan.md` 和 `materials.md`。HTML 无外部脚本、字体或图像依赖。筛选角色不改变项目结论；禁用剪贴板时可展开文本手动复制。

## 画像与材料

复制 `templates/profile.json` 和 `templates/evidence.json` 到项目外的材料目录。事实使用 true、false 或 unknown；缺值不能当 false。`inspect --artifact` 返回构建清单摘要，用作证据的 `build`。

证据包含目标 AppID、功能、阶段、采集日期、构建或持久范围、强度、脱敏附件引用和核验人/组件。材料导入表示使用者提交了相应核验记录，程序不会自动验证证照真伪，也不会凭一张图片认定正式审批。账号类目截图必须说明完整范围；不同账号、过期、未来日期、冲突或旧构建材料不会自动复用。

当前规则证据字段以 `policy/baseline.json` 为准。`verified_by` 须填写真实执行的核验者或组件，不能填写未参与的人员。后台通知和驳回原文可通过 `scan --rejection` 保留本地引用及摘要；自动解释个案驳回尚未实现，不据此创建全局规则。

## 规则维护

```sh
node bin/wx-review.mjs rules propose-update --online --scope daily
node bin/wx-review.mjs rules validate --bundle reviewed-candidate/bundle.json
node bin/wx-review.mjs rules activate --candidate reviewed-candidate/bundle.json
node bin/wx-review.mjs rules refresh-lock --out policy.lock.json
node bin/wx-review.mjs coverage
node bin/wx-review.mjs doctor
```

项目扫描不联网；只有显式更新命令获取已登记的官方 HTTPS 来源。超时、登录/验证码、异常空响应或大幅缩短均保留旧快照，不刷新成功时间。变更只生成候选，不能自动启用。候选规则需有条款位置、日期、证据策略、例外、反例及评审记录；激活验证原文摘要，再原子切换到不可变版本。

更新器支持并发互斥、摘要锁、来源待核状态、版本回滚和撤回检查。未复核变更不会因下次正文相同自动消失。停机自动补跑、PDF/OCR、细粒度表格语义 diff、受影响项目全局索引尚未实现。调度配置在 `integrations/`，默认不安装系统任务。目录定时任务当前只采集候选，不能自动完成全量对账。

## Skill 与验证

```sh
npm run install:skill -- /path/to/codex/skills/wechat-review
# 设置 WX_REVIEW_HOME 为本仓库绝对路径；已有目录不会覆盖。
npm run check
npm test
npm run test:ui
npm run test:package
npm run test:workflows
```

`test:ui` 需要本机 Chrome；先运行 `npm run demo`。测试截图在 `test-results/`。Skill 安装说明和约束在 `skills/wechat-review/SKILL.md`；安装不会自动修改 shell 配置。

[能力及盲区](capabilities.json) · [数据契约](schemas/contracts.json) · [验收追踪](evals/acceptance.json) · [旧版设计原件](docs/wechat-compliance/设计说明.md)

## 1.4 工作流工作台

1.4.3 的交接清单包含未完成、已完成、有据排除、复查差异、规则及证据引用、初审与独立复核记录，以及构建和决定编号。浏览器、离线报告、CLI 和报告目录中的 `fix-plan.md` 共用同一导出实现；筛选角色或单项时仍保留全项目结论。在新版工作台重新打开报告并下载即可获得完整清单，原报告与旧导出文件不会自动改写。旧离线 HTML 需用新版 `wx-review show --report report.json --out new-report.html` 重新生成。

1.4.2 修复补证完成的复查差异：待核验事项通过新一轮核验后显示“补证已核验”；代码整改通过仍显示“已验证解决”。历史报告不会自动改写，请重新检查真实项目或重新加载示例生成新版差异。

工作台新增完整流程轨道、行动队列、材料预检查、JSON 文件选择、模板下载、真实历史恢复和只读报告导入。无报告时也能查看本地规则维护状态。立项阶段可以只填写业务想法，命令行为：

```sh
node bin/wx-review.mjs scan --stage idea --description '说明目标用户、服务内容、收费方式和待确认事项' --out review-out
```

行动队列的“处理中、等待材料、待重新核验”单独保存，不改变原正式结论；新一轮审查才会验证整改。真实历史、虚构示例和导入报告分别标识。Radix Colors 色阶已随包附带，所有页面和离线报告无需 CDN。完整流程、设计来源与后续模型辅助层见 [1.4 流程优化](docs/design/流程优化-1.4.md)。

## 1.3.2 维护更新

2026-12-21：拒绝重复 JSON 字段；损坏的规则、来源健康状态或撤回清单不再静默当作缺失；新报告与 doctor 显示实际程序版本。安装包已包含 Skill 安装脚本，并可用 `npm run test:package` 解包验证。已有 1.3 规则锁和历史报告继续保留原版本语义，规则及全类目覆盖仍按实际核验状态展示。完整内容见 [更新记录](CHANGELOG.md)。

## 2026-11-28 界面改版

本机入口现在先进入工作台，可选择项目或体验三轮虚构示例。必要路径与可选材料分开，切页、错误和取消后保留本页输入；本地路径不写入浏览器持久存储或共享报告。

报告新增角色、状态、关键词筛选；Ctrl/⌘K 快捷查找可跳转页面或展开具体事项。重新检查可预填本会话对应真实报告的基线，不把示例与真实输入混用。

设计参考及许可证核对见 [界面改版说明](docs/design/界面改版-2026-11-28.md)。运行 `npm run test:design` 检查首页、表单、报告、输入保留、取消和5种屏幕宽度。
