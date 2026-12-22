import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (path) => readFileSync(path, "utf8");

const json = (path) => JSON.parse(read(path));

const { version } = json("package.json");
assert.match(version, /^\d+\.\d+\.\d+$/);
for (const file of ["package-lock.json", "src-tauri/tauri.conf.json"]) {
    assert.equal(json(file).version, version, file);
}
assert.equal(json("package-lock.json").packages[""].version, version);
assert.equal(read("src-tauri/Cargo.toml").match(/^version = "([^"]+)"/m)?.[1], version);
assert.equal(read("src-tauri/Cargo.lock").match(/^name = "yunque"\r?\nversion = "([^"]+)"/m)?.[1], version);
assert.ok(read("CHANGELOG.md").includes("## " + version), "请补充本次更新日志");
if (process.env.GITHUB_REF_TYPE === "tag") {
    assert.equal(process.env.GITHUB_REF_NAME, "v" + version, "标签与应用版本不一致");
}
console.log("版本一致：v" + version);
