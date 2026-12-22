# 代码格式

- 修改源码时使用 4 个空格缩进，不使用制表符。独立函数之间留一个空行，注释和 Rust 属性紧贴对应声明。
- JSON、YAML、Markdown 和 HTML 使用 2 个空格缩进。编辑器配置见 .editorconfig。
- 提交前运行 `npm run format:check`。需要整理格式时运行 `npm run format`，检查差异，避免把无关改动带入提交。
- 其他验证步骤见 CONTRIBUTING.md。
