---
name: wechat-review
description: 检查微信小程序或小游戏的国内监管与微信平台准入，运行本地只读审查、导入脱敏材料、生成离线报告并对比整改复查；用于立项、代码提审、上线及运营变更，不执行上传或发布。
---

使用本 Skill 所在仓库的 `bin/wx-review.mjs`。首次使用先在仓库执行 `npm ci && npm run build`；目标项目不安装依赖、不执行脚本。Skill 路径可通过安装脚本配置的 `WX_REVIEW_HOME` 取得；未配置时定位包含 `package.json` 且 name 为 wechat-review 的仓库。

用户要求检查当前项目时：

1. 运行 `wx-review inspect <project>`，读取已提供画像和材料，确认实际产物。仅多个 AppID/产物无法消歧时请用户选择。无产物可继续源码初检。
2. 用 `templates/profile.json` 与 `templates/evidence.json` 收集业务及脱敏资料。未知保持 unknown；每轮集中追问最多三个改变准入分支的事实。先交付可确定部分。证照图片或开发者声明不能升级为官方审批。
3. 运行 `wx-review scan <project> --profile <profile.json> --out <独立输出目录>`，有材料时加 `--artifact`、`--evidence`、`--lock`。首次真实基线不完整时正常得到 INCOMPLETE；不得用 evals 内模拟包放行真实项目。
4. 读取 report.json 的已签发决定，先说明两域结果、阻断项和一个首要动作，再交付 report.html 与 fix-plan.md。初审退回稿不是正式违规。无模型、无网络时仍使用确定性引擎，不在聊天里补写不存在的独立复核或人工签名。
5. 修后 `wx-review recheck <project> --baseline <旧 report.json> ...` 产生局部差异；正式提审重新运行完整 `gate --stage submit`。旧报告不改写，新构建材料须重新绑定。复制任务或标已处理不关闭问题。

`demo --out <dir>` 生成三轮虚构商城；始终说明模拟范围。`handoff --report <json> --role 开发|测试|运营|产品` 导出交接。普通工程缺陷不进入合规发现。

规则维护与项目审查分开：`rules propose-update --online` 只生成候选；官方正文、适用条件、反例与评审记录齐全后才可 activate。来源失鲜、规则缺口、未知类目或账号材料不足阻止相关就绪。规则更新不执行提审、支付、发货或发布。

安装和开发状态见仓库 README.md 与 docs/交付说明.md；数据契约见 schemas/contracts.json。当前能力和未实现范围见 capabilities.json。不得宣称真实过审、全类目已覆盖或 T01–T55 已全部通过。
