<div align="center">
  <img src="src-tauri/icons/icon.png" width="84" alt="云雀记账标志">
  <h1>云雀记账 · YunQue-Richman</h1>
  <p><strong>一个离线运行的个人账本，帮你看清生活成本、现金去向和净资产变化。</strong></p>
  <p><code>v0.5.0</code>　<a href="LICENSE"><code>MIT</code></a>　<code>Windows x64</code>　<code>Tauri 2</code>　<code>React + TypeScript</code>　<code>Rust + SQLite</code></p>
  <p><a href="https://github.com/Cohen0415/YunQue-Richman/releases">下载版本</a> · <a href="#start">快速开始</a> · <a href="#features">重点功能</a> · <a href="#pdf">导出报表</a> · <a href="docs/sample-report.pdf">查看 PDF 样例</a> · <a href="docs/guide.md">使用手册</a></p>
</div>

你在 1 月一次付了 12,000 元全年保险，这个月到底花了多少？看银行卡，1 月确实少了 12,000 元；算每月生活成本，保险只占 1,000 元。

**云雀记账让这两个答案出现在同一本账里。** 录入一次付款，选择分摊 12 个月，就能在「按实际收付」和「按归属月」之间切换。日常只需选择账户和分类，软件会生成借贷分录，并据此计算余额、预算和财务报表。

![日常记账页面：左侧是月度收支与流水，右侧是净资产趋势和分类预算](docs/images/dashboard.png)

> 截图和 PDF 均使用虚构的演示数据。当前版本面向个人、单账本、人民币记账，采用手工录入，无需注册或连接银行。

<a id="start"></a>
## 快速开始

在 [GitHub Releases](https://github.com/Cohen0415/YunQue-Richman/releases) 查看 Windows x64 版本。若还没有发布附件，可直接[从源码启动](#development)。请先确认系统已安装 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。

| 下载文件 | 使用方式 |
| --- | --- |
| `*-setup.exe` | 运行简体中文安装程序，为当前 Windows 用户安装 |
| `*-portable.zip` | 完整解压后打开 `云雀记账.exe`，无需安装 |
| `SHA256SUMS.txt` | 用 PowerShell 执行 `Get-FileHash 文件路径 -Algorithm SHA256`，与对应文件的校验值比对 |

两种版本共用同一台电脑上当前用户的账本。免安装版不会把账本保存在程序旁边，换电脑时请先备份。升级前先退出旧版。

1. **建立账本。** 选择起账日，填写当天开始记账前的余额。存款和欠款都填正数，留空按零计算。例如银行卡有 10,000 元、信用卡欠款 2,000 元，期初净资产就是 8,000 元。
2. **记一笔支出。** 按 <kbd>Ctrl</kbd> + <kbd>N</kbd>，选「支出」，输入 `36.50`，选「餐饮」和付款账户，按 <kbd>Ctrl</kbd> + <kbd>S</kbd> 保存。现在可以在流水里找到它。
3. **设置预算。** 在日常记账页选中月份，点击右侧「月度预算 → 设置」。总预算和分类限额可独立设置，也可以套用上月预算。
4. **核对当月。** 打开「报表与账本」，选择月份，点击报表行查看凭证。确认无误后再结账，锁定该月及以前的记录。

<a id="features"></a>
## 重点功能

| 生活场景 | 怎么记 | 账本如何处理 |
| --- | --- | --- |
| 微信提现到银行卡 | 转账 | 两个账户一减一增，不算收入或支出 |
| 12 月刷卡、次年 1 月还款 | 支出选信用卡，再记信用卡还款 | 按归属月看 12 月消费，按实际收付看 1 月还款，支持部分偿还 |
| 年付保险、会员费 | 预付分摊 | 付款当月全额流出，费用逐月确认，余分归末期 |
| 上月工资本月到账 | 跨期收入 | 分别记录归属日和到账日 |
| 月供 5,000 元，其中利息 1,800 元 | 偿还贷款 | 负债减少 3,200 元，支出增加 1,800 元，现金流出 5,000 元 |
| 更新住房、车辆或基金市值 | 资产估值 | 输入最新总价值，差额调整净资产，不计入日常收支 |
| 一张小票有多个分类 | 高级凭证 | 可在同一笔交易里拆分收支和付款账户，保存前校验借贷平衡 |

### 四张表，回答四个问题

![财务报表页面：按归属月查看收支结余，与上月对比，并导出 PDF、CSV 或 Excel](docs/images/reports.png)

| 报表 | 适合查看 | 计算依据 |
| --- | --- | --- |
| 资产负债表 | 到期末我拥有多少、还欠多少？ | 资产减负债，含预付、应收和估值变动 |
| 收支结余表 | 这段时间赚了多少、花了多少？ | 收入减支出，可切换两种口径 |
| 现金流量表 | 账户里的钱为什么变少了？ | 日常、投资、借贷三类资金流动 |
| 结余调节表 | 为什么账面有结余，手头却没钱？ | 从权责结余逐项调节到实际收付结余，再核对现金净变动 |

<a id="pdf"></a>
## 导出报表

在 **报表与账本** 选择月份或年份。若需切换收支口径，先进入「收支结余表」选择「按归属月」或「按实际收付」，再使用表格下方的按钮：

- **导出 PDF**：只保存当前这张表。
- **整套 PDF**：按上表顺序把四张表合并到同一个文件，适合月末归档。
- **导出 CSV / Excel**：保留本期、上期、差额和变动幅度，方便继续分析。

文件直接保存到系统的**下载目录**，页面显示完整路径。PDF 在本机生成，内嵌中文字体，使用 A4 横向排版，跨页时重复表头。若报表核对有差异，先检查提示和关联凭证，再导出。

**[查看四页样例 PDF](docs/sample-report.pdf)** · 示例中 12 月收入 14,286.00 元，支出 5,002.60 元，结余 9,283.40 元，可以对照截图核算。

## 数据与备份

账本位于 `%APPDATA%\cn.yunque.richman\ledger.db`。在「报表与账本 → 账本备份」点击「立即备份」，可生成独立的 SQLite 副本。恢复前会检查备份，并自动保存一份当前账本。建议定期将副本复制到另一块磁盘。

启动密码用于限制应用访问，**不会加密数据库、备份或导出的文件**。需要迁移、反结账或更正交易时，请参阅[详细使用手册](docs/guide.md)。

<a id="development"></a>
## 从源码启动

Windows 开发环境需要 Node.js 24+、Rust MSVC、Visual Studio C++ 构建工具及 WebView2 Runtime。可参考 [Tauri 环境准备](https://v2.tauri.app/start/prerequisites/)。

```powershell
git clone https://github.com/Cohen0415/YunQue-Richman.git
cd YunQue-Richman
npm ci
npm run desktop
```

首次安装和编译需要联网下载依赖。日常使用可离线运行。请通过桌面窗口访问账本，单独启动 Vite 不能读写 SQLite。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 在测试账本上验证记账、迁移、恢复、跨期报表和 PDF 分页 |
| `npm run build` | 检查 TypeScript 并构建前端 |
| `npm run tauri -- build --no-bundle` | 构建独立程序，输出至 `src-tauri/target/release/` |
| `npm run tauri -- build --bundles nsis` | 构建中文安装包，输出至 `src-tauri/target/release/bundle/nsis/` |

## 参与项目

欢迎通过 [Issues](https://github.com/Cohen0415/YunQue-Richman/issues) 提交建议和可复现的问题。涉及金额计算时，请附虚构的日期、金额、操作步骤、期望结果和实际结果，不要上传真实账本。

- [桌面界面与报表](src/) · [Rust 记账逻辑](src-tauri/src/) · [SQLite 迁移](src-tauri/migrations/) · [联合验收](tests/acceptance.mjs)
- [贡献指南](CONTRIBUTING.md) · [安全与隐私反馈](SECURITY.md) · [更新日志](CHANGELOG.md) · [发布流程](docs/releasing.md)

## 许可证

项目代码按 [MIT 许可证](LICENSE) 分发。使用、修改或分发时请保留版权声明和许可文本。

内置的 [Noto Sans SC](src/fonts/README.md) 字体按 [SIL Open Font License 1.1](src/fonts/OFL.txt) 分发。其他第三方依赖遵循各自的许可证。
