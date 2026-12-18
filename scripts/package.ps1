#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath "$root/package.json" -Raw | ConvertFrom-Json).version
$build = "$root/src-tauri/target/release"
$dest = "$root/release"
$base = "YunQue-Richman-windows-x64"
$installer = "$dest/$base-setup.exe"
$portable = "$dest/$base-portable.zip"
$readme = Get-Content -LiteralPath "$root/README.md" -Raw
foreach ($asset in @($installer, $portable)) {
  $name = Split-Path -Leaf $asset
  if (!$readme.Contains("/releases/latest/download/$name")) {
    throw "README 中缺少对应的下载链接：$name"
  }
}
New-Item -ItemType Directory -Path $dest -Force | Out-Null
$source = "$build/bundle/nsis/云雀记账_${version}_x64-setup.exe"
Copy-Item -LiteralPath $source -Destination $installer
node "$root/scripts/update-manifest.mjs" "$source.sig"
if ($LASTEXITCODE -ne 0) { throw "生成更新清单失败" }
$stream = [IO.File]::Create($portable)
try {
  $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
  try {
    $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$build/yunque.exe", "云雀记账.exe")
    $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$root/LICENSE", "LICENSE.txt")
    $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$root/src/fonts/OFL.txt", "OFL.txt")
  } finally {
    $zip.Dispose()
  }
} finally {
  $stream.Dispose()
}
Get-FileHash -Algorithm SHA256 -LiteralPath $installer,$portable |
  ForEach-Object { "$($_.Hash.ToLowerInvariant())  $(Split-Path -Leaf $_.Path)" } |
  Set-Content -Encoding ascii -LiteralPath "$dest/SHA256SUMS.txt"
Get-Content -LiteralPath "$dest/SHA256SUMS.txt"
