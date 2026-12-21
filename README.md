<div align="center">
  <img src="src-tauri/icons/icon.png" width="68" alt="云雀记账">
  <h1>云雀记账 · YunQue-Richman</h1>
  <p>一款免费开源的个人财务软件。从日常记账到月末盘点，看清钱花在哪、还欠多少、净资产为什么变化。<br>支持 Windows 和 macOS，无需注册，账本保存在本机。</p>
</div>

## 为什么要记账？

> **每个人都应该拥有自己的资产负债表。**

收入减去支出，能看出这个月留下了多少钱。资产减去负债，才能看出今天真正拥有多少。

把两个月的报表放在一起，就能看清：钱花在了哪里，债务有没有减少，攒下的钱有没有变成更多净资产。

## 快速使用

<div align="center">
  <a href="https://github.com/Cohen0415/YunQue-Richman/releases/download/v0.14.4/YunQue-Richman-v0.14.4-windows-x64-setup.exe"><img src="docs/images/download-windows.svg" width="316" alt="下载 Windows 64 位安装包"></a>
  <a href="https://github.com/Cohen0415/YunQue-Richman/releases/download/v0.14.4/YunQue-Richman-v0.14.4-macos-universal.dmg"><img src="docs/images/download-macos.svg" width="316" alt="下载 macOS 通用版"></a>
  <p>Windows 64 位　·　macOS 14+（Apple Silicon 和 Intel）　·　简体中文　·　免费开源</p>
  <p><a href="https://github.com/Cohen0415/YunQue-Richman/releases/download/v0.14.4/YunQue-Richman-v0.14.4-windows-x64-portable.zip">下载免安装版 ZIP</a>　·　<a href="#development">从源码启动</a>　·　<a href="docs/guide.md">使用手册</a>　·　<a href="docs/sample-report.pdf">查看报表样例</a></p>
</div>

1. **安装并打开。** Windows 双击安装包，按提示完成安装。Mac 打开 DMG，把「云雀记账」拖入「应用程序」，再从那里打开。
2. **填入起始余额。** 选择今天，填入银行卡、微信等账户余额。信用卡欠款也填正数，不用的账户留空，点击「确认建账」。
3. **记第一笔。** 点击「记一笔」，输入 `36.50`，选择「餐饮」和付款账户，点击「保存」。首页会立即更新余额和本月支出。

Mac 版尚未经过 Apple 公证。如首次打开被系统拦截，确认文件来自本项目后，在「系统设置 → 隐私与安全性」中点「仍要打开」。

Windows 免安装版解压后直接打开 `云雀记账.exe`。两种版本共用本机账本。系统提示缺少 WebView2 时，安装 [Microsoft WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) 后重新打开。

首次打开可跟随示例建账，也可直接跳过。进入「软件设置 → 关于云雀」可回看引导、查看版本和检查更新。

**常用快捷键**　<kbd>Ctrl</kbd> + <kbd>N</kbd> 新建记账　·　<kbd>Ctrl</kbd> + <kbd>S</kbd> 保存。Mac 将 Ctrl 换成 ⌘。

## 核心功能介绍

### 日常记账：每笔钱都能对上余额

按实际交易时间补记，流水会自动排回当天的位置。点铅笔修改，点「⋯」复制或登记退款。筛选单个账户后，可以对照银行流水逐笔核对金额和余额。

![日常记账：月度收支、转账方向与到账金额、交易后余额、净资产趋势和分类预算](docs/images/dashboard.png)

图中从微信钱包提现 **3,000 元**，手续费 **3 元**，工资卡到账 **2,997 元**。在「记一笔 → 转账」选「从转账金额内扣」，只记一笔，两个账户的余额会一起更新，只有手续费计入支出。手续费另收时选「额外扣除」，免费转账留空即可。

### 管理资产：已有的填期初，之后的变动记流水

建账时，在[账本管理](docs/images/book.png)登记已有资产和未还债务。开始记账后，买入、出售和估值都在「记一笔」里完成，保留每次变化的记录。

| 生活场景 | 怎么记 | 数字如何变化 |
| --- | --- | --- |
| 买入黄金、股票或基金 | 投资买入 | 首次可直接新增投资账户，填写数量和单价，自动计算总成本 |
| 更新持仓或实物资产市值 | 资产估值 | 市值差额改变净资产，不计入日常收支 |
| 卖掉闲置物品 | 资产出售 | 收款进入指定账户，售价与账面价值的差额扣除费用后计入处置损益，全部售出后自动归档 |
| 月供 5,000 元，含利息 1,800 元 | 偿还贷款 | 负债减少 3,200 元，支出增加 1,800 元，现金流出 5,000 元 |
| 12 月刷卡，次年 1 月还款 | 支出选信用卡，再记信用卡还款 | 按归属月看 12 月消费，按实际收付看 1 月还款 |
| 一次缴清全年保险费 12,000 元 | 预付分摊，填 12 个月 | 付款当月流出 12,000 元，按归属月每月计入 1,000 元支出 |

### 财务复盘：从月度预算到年度总结

- **平时看预算**：在首页设置月度总预算和分类限额，按归属月查看剩余额度，可沿用上月设置。
- **月末盘点**：应用会提醒你核对资产与负债，更新投资和实物资产估值。完成盘点不会自动结账。
- **月初看总结**：在「财务复盘 → 周期总结」查看上月结余、最大支出和现金去向。还可以按季度、半年度或年度回顾，跟踪财务目标，导出年度 PDF。

![财务复盘：本月结余、净资产变化、最大支出和三类现金流](docs/images/review.png)

### 本地数据与换机

在[软件设置](docs/images/settings.png)中可以切换六种主题色、设置启动密码、检查更新和管理备份。

**换电脑时**（支持 Windows 与 Mac 互迁），在旧电脑点「软件设置 → 导入与导出 → 换机迁移」，设置迁移密码，导出加密的 `.yunque` 文件。复制到新电脑，在首次引导点「导入已有账本」，输入密码，核对后确认。已有账本可从「换机迁移 → 导入」进入，导入会先备份再替换，不合并。

Windows 账本位于 `%APPDATA%\cn.yunque.richman\ledger.db`，Mac 位于 `~/Library/Application Support/cn.yunque.richman/ledger.db`。在「软件设置 → 账本备份」点击「立即备份」，可生成独立的 SQLite 副本。恢复前会检查备份，并自动保存一份当前账本。建议定期将副本复制到另一块磁盘。

启动密码由每台电脑单独设置，不加密本地数据库、SQLite 备份或报表。换机文件使用独立的迁移密码加密。[详细使用手册](docs/guide.md)

## 财务报表介绍

**这个月结余 10,761 元，为什么净资产只增加了 10,461 元？**

看上面的示例账本：一台账面价值 3,500 元的相机卖了 3,200 元。出售让现金增加了 3,200 元，同时相机从资产里移除，产生 300 元处置损失。这笔损失体现在「净资产变动表」，不重复计入日常支出。

![净资产变动表：期初 94,330 元，加上结余 10,761 元，减去处置损失 300 元，期末为 104,791 元](docs/images/reports.png)

点击报表项目可以查看对应凭证。根据想弄清的问题，选择下面的报表：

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

**[查看整套报表 PDF](docs/sample-report.pdf)** · 五张报表和截图使用同一份模拟账本。12 月收入 15,106 元，支出 4,345 元，结余 10,761 元。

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
