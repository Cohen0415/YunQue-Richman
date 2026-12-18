import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { report } from "../src/reports.ts";
import { workbook } from "../src/export.ts";
import { unzipSync, strFromU8 } from "fflate";

const file = resolve("src-tauri/target", "scenario-" + process.pid + ".json");
const tests = spawnSync(
  "cargo",
  ["test", "--manifest-path", "src-tauri/Cargo.toml"],
  { stdio: "inherit", env: { ...process.env, YUNQUE_TEST_FIXTURE: file } },
);
if (tests.status !== 0) process.exit(1);
const data = JSON.parse(readFileSync(file, "utf8"));
rmSync(file);
const jan = report(data, "2025-01", false, "2025-01-31");
assert.deepEqual(jan.issues, []);
assert.deepEqual(
  [jan.net, jan.settled.net, jan.delta, jan.endCash],
  [-280000n, -880000n, -1200000n, 800000n],
);
assert.equal(report(data, "2024-12", false, "2025-01-31").net, 500000n);
assert.equal(report(data, "2024-12", true, "2025-01-31").net, 0n);
assert.equal(report(data, "2025-02", false, "2025-02-28").net, -100000n);
assert.equal(report(data, "2025", false, "2025-12-31").net, -1380000n);
assert.equal(report(data, "2025", false, "2025-01-31").net, jan.net);
assert.equal(report(data, "2024-08", false, "2025-01-31").delta, 0n);
const broken = structuredClone(data);
broken.entries.find((e) => e.mode === "偿还贷款").lines[0][2] = "1";
assert.ok(report(broken, "2025-01", false, "2025-01-31").issues.length > 0);
const sheet = strFromU8(
  unzipSync(workbook(jan.lines.map((r) => [r.name, r.value])))[
    "xl/worksheets/sheet1.xml"
  ],
);
assert.ok(sheet.includes("贷款利息") && sheet.includes("<v>-2800.00</v>"));
console.log(
  "通过：跨年双口径、三表联查、未来分摊、空期间、不平衡预警及 Excel 金额",
);
