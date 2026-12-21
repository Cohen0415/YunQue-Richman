<div align="center">
  <img src="src-tauri/icons/icon.png" width="68" alt="云雀记账">
  <h1>云雀记账 · YunQue-Richman</h1>
  <p>记收支、管预算、看净资产，一键导出财务报表。无需注册，数据只存在本机。</p>
</div>

## 为什么要记账？

> **每个人都应该拥有自己的资产负债表。**

一个人的财务状况，不在于他赚了多少钱，而在于他留下了多少钱，以及这些钱为他创造了多少财富。

财务报表就像一份个人财务体检报告。透过报表上的数字，我们可以发现自己的财务问题，了解资产与负债的关系，看清现金流的方向。

**记账的目的，是通过数字发现问题，通过管理改善财务状况，逐步实现财务自由。**

## 快速使用

<div align="center">
  <a href="https://github.com/Cohen0415/YunQue-Richman/releases/latest/download/YunQue-Richman-windows-x64-setup.exe"><img src="docs/images/download-windows.svg" width="316" alt="下载 Windows 64 位安装包"></a>
  <a href="https://github.com/Cohen0415/YunQue-Richman/releases/latest/download/YunQue-Richman-macos-universal.dmg"><img src="docs/images/download-macos.svg" width="316" alt="下载 macOS 通用版"></a>
  <p>Windows 64 位　·　macOS 14+（Apple Silicon 和 Intel）　·　简体中文　·　免费开源</p>
  <p><a href="https://github.com/Cohen0415/YunQue-Richman/releases/latest/download/YunQue-Richman-windows-x64-portable.zip">下载免安装版 ZIP</a>　·　<a href="#development">从源码启动</a>　·　<a href="docs/guide.md">使用手册</a>　·　<a href="docs/sample-report.pdf">查看报表样例</a></p>
</div>

1. **安装并打开。** Windows 双击安装包，按提示完成安装。Mac 打开 DMG，把「云雀记账」拖入「应用程序」，再从那里打开。
2. **填入起始余额。** 选择今天，填入银行卡、微信等账户余额。信用卡欠款也填正数，不用的账户留空，点击「确认建账」。
3. **记第一笔。** 点击「记一笔」，输入 `36.50`，选择「餐饮」和付款账户，点击「保存」。首页会立即更新余额和本月支出。

Mac 版尚未经过 Apple 公证。如首次打开被系统拦截，确认文件来自本项目后，在「系统设置 → 隐私与安全性」中点「仍要打开」。

Windows 免安装版解压后直接打开 `云雀记账.exe`。两种版本共用本机账本。系统提示缺少 WebView2 时，安装 [Microsoft WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) 后重新打开。

首次打开可跟随示例建账，也可直接跳过。进入「软件设置 → 关于云雀」可回看引导、查看版本和检查更新。

**常用快捷键**　<kbd>Ctrl</kbd> + <kbd>N</kbd> 新建记账　·　<kbd>Ctrl</kbd> + <kbd>S</kbd> 保存。Mac 将 Ctrl 换成 ⌘。

## 核心功能介绍

**按期复盘。** 月末核对资产与负债，月初回顾结余和现金流。进入「财务复盘」查看月度、季度、半年度和年度总结，设置财务目标并导出年度 PDF。[查看操作方法](docs/guide.md#财务复盘)

**盘点个人资产。** 在「账本管理 → 账户清单」按资产和负债查看余额。点击「管理账户与期初余额」，可为每个账户设置分类和属性。打开「资产结构」，既能看到各类资产占比，也能看当月被动收入覆盖了多少实际支出。

![日常记账页面：左侧是月度收支与流水，右侧是净资产趋势和分类预算](docs/images/dashboard.png)

**补记和对账。** 选实际交易时间，补记的流水会排回当天对应位置。点铅笔直接改错，点「⋯」复制记账或登记退款。流水中直接显示每笔交易后的账户余额，也可以打开「账户对账」逐笔核对。

年付保险 12,000 元，1 月付清。选「预付分摊」记一次，按实际收付看，1 月支出 12,000 元；按归属月看，每月生活成本增加 1,000 元。两种口径共用一本账。

在首页右侧「月度预算」设置总额和分类限额，就能看到每项还剩多少。预算按归属月计算，也可以直接套用上月设置。

| 生活场景 | 怎么记 | 账本如何处理 |
| --- | --- | --- |
| 微信提现到银行卡 | 转账 | 两个账户一减一增，不算收入或支出 |
| 12 月刷卡、次年 1 月还款 | 支出选信用卡，再记信用卡还款 | 按归属月看 12 月消费，按实际收付看 1 月还款，支持部分偿还 |
| 年付保险、会员费 | 预付分摊 | 付款当月全额流出，费用逐月确认，余分归末期 |
| 上月工资本月到账 | 跨期收入 | 分别记录归属日和到账日 |
| 月供 5,000 元，其中利息 1,800 元 | 偿还贷款 | 负债减少 3,200 元，支出增加 1,800 元，现金流出 5,000 元 |
| 购入或出售车辆、设备等 | 资产购置 / 资产出售 | 自动结转账面价值，处置损益与日常收支分开，全部处置后归档 |
| 首次购买黄金、股票或基金 | 投资买入 | 选择「新增投资账户」，填写名称、分类、数量和单价，保存时自动建户并从付款账户扣款 |
| 更新住房、车辆或基金市值 | 资产估值 | 输入最新总价值，差额调整净资产，不计入日常收支 |
| 一张小票有多个分类 | 高级凭证 | 可在同一笔交易里拆分收支和付款账户，保存前校验借贷平衡 |

### 数据与备份

**换电脑时**（支持 Windows 与 Mac 互迁），在旧电脑点「软件设置 → 导入与导出 → 换机迁移」，设置迁移密码，导出加密的 `.yunque` 文件。复制到新电脑，在首次引导点「导入已有账本」，输入密码，核对后确认。已有账本可从「换机迁移 → 导入」进入，导入会先备份再替换，不合并。

Windows 账本位于 `%APPDATA%\cn.yunque.richman\ledger.db`，Mac 位于 `~/Library/Application Support/cn.yunque.richman/ledger.db`。在「软件设置 → 账本备份」点击「立即备份」，可生成独立的 SQLite 副本。恢复前会检查备份，并自动保存一份当前账本。建议定期将副本复制到另一块磁盘。

启动密码由每台电脑单独设置，不加密本地数据库、SQLite 备份或报表。换机文件使用独立的迁移密码加密。[详细使用手册](docs/guide.md)

## 财务报表介绍

![财务报表页面：按归属月查看收支结余，与上月对比，并导出 PDF、CSV 或 Excel](docs/images/reports.png)

| 报表 | 适合查看 | 计算依据 |
| --- | --- | --- |
| 资产负债表 | 到期末我拥有多少、还欠多少？ | 资产减负债，含预付、应收和估值变动 |
| 收支结余表 | 这段时间赚了多少、花了多少？ | 收入减支出，可切换两种口径 |
| 现金流量表 | 账户里的钱为什么变少了？ | 日常、投资、借贷三类资金流动 |
| 结余调节表 | 为什么账面有结余，手头却没钱？ | 从权责结余逐项调节到实际收付结余，再核对现金净变动 |
| 净资产变动表 | 财富为何变化？ | 结余、受赠、估值和卖出差额逐项核对，不重复计算收益 |

<a id="pdf"></a>
### 导出报表

在 **财务报表** 选择月份或年份。若需切换收支口径，先进入「收支结余表」选择「按归属月」或「按实际收付」，再点击右上方的「导出报表」：

- **当前报表 PDF**：只保存当前这张表。
- **整套报表 PDF**：按上表顺序把五张表合并到同一个文件，适合月末归档。
- **导出 CSV / Excel**：保留本期、上期、差额和变动幅度，方便继续分析。

在系统「另存为」窗口选择保存位置和文件名。PDF 在本机生成，内嵌中文字体，使用 A4 横向排版，跨页时重复表头。若报表核对有差异，先检查提示和关联凭证，再导出。

**[查看四页样例 PDF](docs/sample-report.pdf)** · 示例中 12 月收入 14,286.00 元，支出 5,002.60 元，结余 9,283.40 元，可以对照截图核算。

## 开源及开发文档

<a id="development"></a>
### 从源码启动

只想记账？[下载对应系统的安装包](#快速使用)。

项目使用 Tauri 2、React、TypeScript、Rust 和 SQLite。Windows 开发环境需要 Node.js 24+、Rust MSVC、Visual Studio C++ 构建工具及 WebView2 Runtime。Mac 需要 Node.js 24+、Rust 和 Xcode 命令行工具（`xcode-select --install`）。可参考 [Tauri 环境准备](https://v2.tauri.app/start/prerequisites/)。

[下载源码 ZIP](https://github.com/Cohen0415/YunQue-Richman/archive/refs/heads/main.zip)，解压后在包含 `package.json` 的目录打开终端，执行：

```powershell
npm ci
npm run desktop
```

首次安装和编译需要联网下载依赖。日常使用可离线运行。请通过桌面窗口访问账本，单独启动 Vite 不能读写 SQLite。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 在测试账本上验证记账、迁移、恢复、跨期报表和 PDF 分页 |
| `npm run build` | 检查 TypeScript 并构建前端 |
| `npm run tauri -- build --no-bundle` | 构建独立程序，输出至 `src-tauri/target/release/` |
| `npm run tauri -- build --bundles nsis` | 在 Windows 构建中文安装包，输出至 `src-tauri/target/release/bundle/nsis/` |
| `npm run tauri -- build --bundles app,dmg` | 在 Mac 构建当前架构的应用程序和 DMG |

[历史版本与校验文件](https://github.com/Cohen0415/YunQue-Richman/releases) · [更新日志](CHANGELOG.md)

### 参与项目

欢迎通过 [Issues](https://github.com/Cohen0415/YunQue-Richman/issues) 提交建议和可复现的问题。涉及金额计算时，请附虚构的日期、金额、操作步骤、期望结果和实际结果，不要上传真实账本。

- [桌面界面与报表](src/) · [Rust 记账逻辑](src-tauri/src/) · [SQLite 迁移](src-tauri/migrations/) · [联合验收](tests/acceptance.mjs)
- [贡献指南](CONTRIBUTING.md) · [安全与隐私反馈](SECURITY.md) · [发布流程](docs/releasing.md)

### 许可证

项目代码按 [MIT 许可证](LICENSE) 分发。使用、修改或分发时请保留版权声明和许可文本。

内置的 [Noto Sans SC](src/fonts/README.md) 字体按 [SIL Open Font License 1.1](src/fonts/OFL.txt) 分发。其他第三方依赖遵循各自的许可证。
