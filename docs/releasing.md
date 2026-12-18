# 发布 Windows 版本

普通分支推送不创建发布。推送到 `main`、向 `main` 提交 PR，或在 Actions 中手动运行 Windows 工作流，都会执行验证。只有推送匹配版本号的 `v*` 标签才会构建发布附件并创建草稿。

## 首页下载按钮

首页使用 GitHub 的 `releases/latest/download/` 直链。版本号由 Release 标签区分，附件名保持固定，升级时无需修改 README：

- `YunQue-Richman-windows-x64-setup.exe`
- `YunQue-Richman-windows-x64-portable.zip`
- `SHA256SUMS.txt`
- `latest.json`（包含安装包签名和指向本次标签的下载地址）

发布时使用正式 Release，勾选 **Set as the latest release**，不要勾选预发布。首次发布后在未登录浏览器里点击首页下载按钮，检查文件名与 SHA-256。草稿仅维护者可见。

## 首次配置更新签名

在 [Actions secrets](https://github.com/Cohen0415/YunQue-Richman/settings/secrets/actions) 新建仓库密钥 `TAURI_SIGNING_PRIVATE_KEY`，值为与 `src-tauri/tauri.conf.json` 公钥配对的私钥文件全文。当前发布密钥无口令。请离线备份私钥，不要提交到 Git，也不要在日志里输出。仅发布标签构建需要此密钥，日常开发和测试无需配置。

Fork 独立发布时，先用 `npm run tauri -- signer generate --help` 查看生成方式，使用自己的密钥、公钥、仓库地址和更新端点。更换公钥后，仍内置旧公钥的客户端需要手动安装新版。

## 发布前

- 确认 [更新日志](../CHANGELOG.md)、README、package.json、package-lock.json、Cargo.toml、Cargo.lock 和 tauri.conf.json 版本一致。执行 `node scripts/check-version.mjs`。
- 运行 [贡献指南](../CONTRIBUTING.md) 中的检查，并用虚构账本验证建账、记账、导出和恢复。升级时确认旧数据可以打开。
- 推送 `main`，在 [GitHub Actions](https://github.com/Cohen0415/YunQue-Richman/actions) 确认 Windows 检查通过。

## 生成草稿

在已通过检查的提交上执行（以下以 0.6.0 为例）：

```powershell
git tag -a v0.6.0 -m "云雀记账 v0.6.0"
git push origin v0.6.0
```

工作流使用 GitHub 提供的令牌。构建任务只有读取权限；单独的草稿任务需要仓库允许 Actions 写入 Contents。标签版本不匹配时构建会停止。不要移动已经发布的标签。

在 [Releases](https://github.com/Cohen0415/YunQue-Richman/releases) 打开草稿，补充本次版本说明，下载附件核对 SHA-256，用测试环境试装。确认后手动点击 **Publish release**。代码仓库里不提交二进制安装包。

## 手动上传（替代自动打包）

在 [新建 Release](https://github.com/Cohen0415/YunQue-Richman/releases/new) 选择 **Choose a tag**，输入 `v0.6.0`，选择从 `main` 创建标签，标题填「云雀记账 v0.6.0」。把本地 `release/` 中上面列出的四个文件拖到附件区。上传完成后点击 **Publish release**。已有自动生成的草稿时，直接编辑该草稿，不要重复创建同名版本。

## 本地制作附件

使用 Windows x64 和 PowerShell 7，在仓库根目录执行：

```powershell
npm ci
$env:TAURI_SIGNING_PRIVATE_KEY = "$env:USERPROFILE\.tauri\yunque-updater.key"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ''
npm run tauri -- build --bundles nsis --config src-tauri/release.conf.json --ci
pwsh -File scripts/package.ps1
Get-FileHash -Algorithm SHA256 .\release\*.exe, .\release\*.zip
```

`release/` 中包含当前用户安装程序、含许可文件的免安装 ZIP 和 `SHA256SUMS.txt`。如果目录中留有旧版本附件，请仅上传本次生成的两个文件、校验清单和 latest.json。校验值应以实际发布的构建为准。

使用者需自行安装 WebView2 Runtime。更新签名用于云雀客户端验签，与 Windows 代码签名无关。
