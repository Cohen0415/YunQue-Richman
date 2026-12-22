# 参与云雀记账

欢迎修复问题、补充文档和提交新功能。第一次参与，可以先从 [README](README.md#development) 启动桌面应用。

## 反馈问题

请注明 Windows 或 macOS 版本、云雀记账版本、复现步骤、预期与实际结果。遇到账目差异时，附上起账日、交易日期、收支口径和一组能复现问题的**虚构金额**。请勿附上真实账本、备份、账户号码或未经脱敏的报表。

涉及安全或隐私的问题请参阅 [安全报告说明](SECURITY.md)。

## 代码格式

TypeScript、TSX、CSS、JavaScript 和 Rust 使用 4 个空格缩进。独立函数之间空一行，函数的注释紧贴对应声明。JSON、YAML 和 Markdown 使用 2 个空格。

在根目录运行 `npm run format` 自动整理前端、脚本、测试和 Rust 源码。提交前用 `npm run format:check` 只检查、不改写。编辑器可启用 EditorConfig 和项目本地的 Prettier；Rust 使用 rustfmt。

## 提交改动

1. 从最新的 `main` 创建分支，一次处理一个明确的问题。涉及数据迁移时，使用演示账本。开发版和安装版可能共用本地账本，建议使用独立的 系统测试用户。
2. 修改记账逻辑时保持整数分、借贷平衡、锁账和冲销规则。表结构变化请增加编号迁移，并验证已有账本的升级和恢复。
3. 在仓库根目录运行以下命令。需要 Node.js 24+、Rust 和对应平台的构建工具（Windows MSVC 或 Mac Xcode 命令行工具）。

```powershell
npm ci
node scripts/check-version.mjs
npm run format:check
npm test
npm run build
```

4. 提交 PR 时说明用户原先遇到的问题、改动后的行为和验证结果。界面变化可附演示截图；财务计算变化请附示例和回归测试。不要提交安装包、账本或个人配置。

提交的项目代码按本仓库的 [MIT 许可证](LICENSE) 分发。引入第三方资源时，请注明来源、授权方式及需要随包分发的声明。
