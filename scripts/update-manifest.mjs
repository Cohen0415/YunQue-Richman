import { readFileSync, writeFileSync } from "node:fs";
import { createHash, createPublicKey, verify } from "node:crypto";
import assert from "node:assert/strict";

const path = (name) => new URL("../" + name, import.meta.url);

const read = (name) => readFileSync(path(name), "utf8");

const { version, plugins } = JSON.parse(read("src-tauri/tauri.conf.json"));
const mac = process.argv[3] === "macos";
const installer = mac ? "YunQue-Richman-macos-universal.app.tar.gz" : "YunQue-Richman-windows-x64-setup.exe";
// 已安装的客户端校验固定 URL；发布时从已验签的版本包复制兼容附件。
const packageFile = mac ? installer : installer.replace("Richman-", `Richman-v${version}-`);
const signature = readFileSync(process.argv[2], "utf8").trim();

// Check the actual release bytes against the public key embedded in the app.
const lines = (value) => Buffer.from(value, "base64").toString().split(/\r?\n/);

const key = Buffer.from(lines(plugins.updater.pubkey)[1], "base64");
const [, encoded, comment, global] = lines(signature);
const packet = Buffer.from(encoded, "base64");
const publicKey = createPublicKey({
    key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), key.subarray(10)]),
    format: "der",
    type: "spki",
});
const data = readFileSync(path("release/" + packageFile));
const hash = createHash("blake2b512").update(data).digest();
const sig = packet.subarray(10);
assert.equal(packet.toString("ascii", 0, 2), "ED");
assert.deepEqual(packet.subarray(2, 10), key.subarray(2, 10), "签名密钥编号不匹配");
assert.ok(verify(null, hash, publicKey, sig), "安装包签名不匹配");
const trusted = comment.replace(/^trusted comment: /, "");
assert.ok(
    verify(null, Buffer.concat([sig, Buffer.from(trusted)]), publicKey, Buffer.from(global, "base64")),
    "签名元数据无效",
);

assert.ok(
    trusted.endsWith(mac ? "file:云雀记账.app.tar.gz" : `file:云雀记账_${version}_x64-setup.exe`),
    "签名版本不匹配",
);
const notes = read("CHANGELOG.md")
    .split(/^## /m)
    .find((section) => section.split(/\r?\n/)[0] === version)
    ?.split(/\r?\n/)
    .slice(1)
    .join("\n")
    .trim();
assert.ok(notes, "没有找到版本说明");
const url = plugins.updater.endpoints[0].replace(
    "latest/download/latest.json",
    `download/v${version}/${installer}`,
);
const manifest = {
    version,
    notes,
    pub_date: new Date().toISOString(),
    platforms: mac
        ? {
              "darwin-aarch64": { signature, url },
              "darwin-x86_64": { signature, url },
          }
        : { "windows-x86_64": { signature, url } },
};
writeFileSync(
    path(mac ? "release/macos.json" : "release/latest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
);
