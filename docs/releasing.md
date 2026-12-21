# 发布 Windows 和 macOS 版本

普通分支推送不创建发布。推送到 `main`、向 `main` 提交 PR，或在 Actions 中手动运行 Desktop 工作流，都会执行验证。只有推送匹配版本号的 `v*` 标签才会生成签名更新包并自动发布正式 Release。

## 首页下载按钮

Windows 和 Mac 的手动下载文件名包含发布标签。例如：

- `YunQue-Richman-v0.14.4-windows-x64-setup.exe`
- `YunQue-Richman-v0.14.4-windows-x64-portable.zip`
- `YunQue-Richman-v0.14.4-macos-universal.dmg`

发布成功后，Actions 检查 Latest 的三个附件，再向 main 提交 README 下载链接更新。发布前首页仍指向上次成功的版本。发布后执行 `git pull --ff-only origin main` 同步链接。若分支保护禁止直接提交，请将三个按钮改为该 Release 中带版本号的附件直链，无需重新发布。

保留无版本号的兼容附件，供旧版 README 和 Windows 自动更新使用。Mac 自动更新仍使用 `YunQue-Richman-macos-universal.app.tar.gz`。不要移除这些固定地址：旧客户端会校验更新包 URL。校验文件 `SHA256SUMS.txt` 覆盖版本包和兼容附件，更新清单仍为 `latest.json`。

## 首次配置更新签名

在 [Actions secrets](https://github.com/Cohen0415/YunQue-Richman/settings/secrets/actions) 新建仓库密钥 `TAURI_SIGNING_PRIVATE_KEY`，值为与 `src-tauri/tauri.conf.json` 公钥配对的私钥文件全文。当前发布密钥无口令。请离线备份私钥，不要提交到 Git，也不要在日志里输出。仅发布标签构建需要此密钥，日常开发和测试无需配置。

Fork 独立发布时，先用 `npm run tauri -- signer generate --help` 查看生成方式，使用自己的密钥、公钥、仓库地址和更新端点。更换公钥后，仍内置旧公钥的客户端需要手动安装新版。

## 发布前

- 确认 [更新日志](../CHANGELOG.md)、README、package.json、package-lock.json、Cargo.toml、Cargo.lock 和 tauri.conf.json 版本一致。执行 `node scripts/check-version.mjs`。
- 运行 [贡献指南](../CONTRIBUTING.md) 中的检查，并用虚构账本验证建账、记账、导出和恢复。升级时确认旧数据可以打开。
- 推送 `main`，在 [GitHub Actions](https://github.com/Cohen0415/YunQue-Richman/actions) 确认 Windows 和 macOS 两项检查都通过。在 macos-universal 构建附件中下载 DMG，安装到「应用程序」，试用快捷键、报表另存为和跨系统迁移。

## 推送标签自动发布

在已通过检查的提交上执行，版本号取自 package.json：

```powershell
$tag = "v" + (Get-Content package.json -Raw | ConvertFrom-Json).version
git tag -a $tag -m "云雀记账 $tag"
git push origin $tag
```

标签必须是新版本且与应用版本一致。请勿移动已发布的标签。构建任务只有读取权限；发布任务使用 GitHub 提供的令牌，需要 Actions 有 Contents 写入权限。

两个系统分别完成测试、打包和签名验证后，发布任务校验 SHA-256，从 latest.json 提取本次更新说明，合并 Windows x64 和 Mac 双架构更新清单，上传版本包、兼容附件和清单并公开发布。无需手动点击 Publish release。若标签指向旧版工作流，已生成的草稿仍需手动发布。

## 本地构建 Mac 通用版

在安装了 Xcode 命令行工具、Rust 和 Node.js 24+ 的 Mac 上执行：

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm ci
npm run tauri -- build --target universal-apple-darwin --bundles app,dmg --ci
```

DMG 位于 `src-tauri/target/universal-apple-darwin/release/bundle/dmg/`。Mac 使用 ad hoc 代码签名，未做 Apple Developer ID 签名或公证。标签构建另用 Tauri 密钥签署 OTA 包。Windows 本地打包生成的 latest.json 仅供单平台验证，不要覆盖 Release 中的合并清单。

## 本地制作 Windows 附件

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
