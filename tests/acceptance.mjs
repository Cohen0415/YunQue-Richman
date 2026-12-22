import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { report } from "../src/reports.ts";
import { workbook } from "../src/export.ts";
import { unzipSync, strFromU8 } from "fflate";

const file = resolve("src-tauri/target", "scenario-" + process.pid + ".json");
const tests = spawnSync("cargo", ["test", "--manifest-path", "src-tauri/Cargo.toml"], {
    stdio: "inherit",
    env: { ...process.env, YUNQUE_TEST_FIXTURE: file },
});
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
    unzipSync(workbook(jan.lines.map((r) => [r.name, r.value])))["xl/worksheets/sheet1.xml"],
);
assert.ok(sheet.includes("贷款利息") && sheet.includes("<v>-2800.00</v>"));
console.log("通过：跨年双口径、三表联查、未来分摊、空期间、不平衡预警及 Excel 金额");

const revalued = structuredClone(data);
revalued.opening.rows.push({ name: "基金", kind: "投资", cents: "10000" });
revalued.entries.push({
    mode: "资产估值",
    date: "2025-01-03",
    lines: [
        ["基金", "投资", "3000"],
        ["估值变动", "净资产", "-3000"],
    ],
});
const valuation = report(revalued, "2025-01", false, "2025-01-31");
assert.deepEqual(valuation.issues, []);
assert.equal(valuation.net, jan.net);
assert.equal(valuation.delta, jan.delta);
assert.equal(valuation.passive, 0n);
const rental = structuredClone(revalued);
rental.entries.push({
    mode: "收入",
    category: "租金",
    date: "2025-01-08",
    lines: [
        ["银行", "银行", "200000"],
        ["租金", "收入", "-200000"],
    ],
});
assert.equal(report(rental, "2025-01", false, "2025-01-31").passive, 200000n);
assert.equal(report(rental, "2025-02", true, "2025-02-28").passive, 0n);
assert.equal(valuation.tables[0].at(-1).value, jan.tables[0].at(-1).value + 13000n);

const mixed = structuredClone(data);
mixed.opening.rows.push({ name: "车", kind: "实物资产", cents: "100000" });
mixed.entries.push(
    {
        mode: "高级凭证",
        category: "非现金",
        date: "2025-01-04",
        lines: [
            ["交通", "支出", "1000"],
            ["车", "实物资产", "-1000"],
        ],
    },
    {
        mode: "高级凭证",
        category: "日常",
        date: "2025-01-04",
        lines: [
            ["交通", "支出", "500"],
            ["餐饮", "支出", "800"],
            ["银行", "银行", "-1300"],
        ],
    },
);
const result = report(mixed, "2025-01", false, "2025-01-31");
assert.deepEqual(result.issues, []);
assert.equal(result.net, jan.net - 2300n);
assert.equal(result.settled.net, jan.settled.net - 1300n);
assert.equal(result.delta, jan.delta - 1300n);

import { makePdf } from "../src/pdf.ts";
import { PDFDocument } from "pdf-lib";
const font = readFileSync("src/fonts/NotoSansSC-Regular.ttf");
const pdfRows = Array.from({ length: 51 }, (_, i) => ({
    bold: i === 50,
    cells: ["银行卡" + i, "−2,800.00", "—", "—", "—"],
}));
pdfRows[0].cells[0] = "长期储蓄账户".repeat(6);
const sheetData = {
    title: "资产负债表",
    basis: "期末余额",
    headers: ["项目", "2025-01", "2024-12", "差额", "变动幅度"],
    rows: pdfRows,
};
const pdf = await PDFDocument.load(
    await makePdf(
        [sheetData, { ...sheetData, title: "收支结余表", rows: pdfRows.slice(1, 3) }],
        font,
        "2025-01-31",
    ),
);
assert.equal(pdf.getPageCount(), 4);
assert.match(pdf.getTitle(), /2025-01/);
assert.ok(pdf.getPages().every((p) => p.getWidth() > p.getHeight()));
console.log("通过：PDF 长名称、多页和合并报表");

const refundCase = structuredClone(data);
refundCase.entries.push({
    mode: "退款",
    category: "食品",
    date: "2025-02-10",
    cents: "18",
    lines: [
        ["银行", "银行", "18"],
        ["食品", "支出", "-18"],
    ],
});
for (const paid of [true, false]) {
    const before = report(data, "2025-02", paid, "2025-02-28");
    const after = report(refundCase, "2025-02", paid, "2025-02-28");
    assert.deepEqual(after.issues, []);
    assert.equal(after.incoming, before.incoming);
    assert.equal(after.out, before.out - 18n);
    assert.equal(after.endCash, before.endCash + 18n);
}
console.log("通过：退款冲减支出、现金流和双口径报表核对");

import { splitTerm } from "../src/terms.ts";
const loan = { name: "房贷", kind: "房贷" };
const rule = { ...loan, scope: "split", month: "2025-01", amount: "2000000", reserve: false };
assert.equal(splitTerm([rule], loan, 10000000n, "2024-12").unknown, 10000000n);
const parts = splitTerm([rule], loan, 10000000n, "2025-01");
assert.deepEqual([parts.current, parts.long, parts.unknown], [2000000n, 8000000n, 0n]);
assert.equal(splitTerm([rule], loan, 150n, "2025-02").current, 150n);

const saleData = JSON.parse(readFileSync(file + ".sale", "utf8"));
rmSync(file + ".sale");
const saleReport = report(saleData, "2024-02", false, "2024-02-29");
assert.deepEqual(saleReport.issues, []);
assert.equal(saleReport.delta, 389900n);
assert.equal(saleReport.net, 0n);
assert.equal(saleReport.tables[0].at(-1).value, 914900n);

assert.equal(saleReport.changes.get("卖出净额与账面差额").value, -100n);
assert.equal(saleReport.changes.get("非现金赠与").value, 6000n);
assert.equal(saleReport.tables[4].at(-1).value, saleReport.endNet);
assert.equal(
    saleReport.tables[4].slice(0, -2).reduce((n, r) => n + r.value, 0n),
    saleReport.endNet,
);
assert.equal(saleReport.groups[2].value, 50000n);
assert.equal(saleReport.groups[1].value, 339900n);

import { pending, range } from "../src/recap.ts";
assert.deepEqual(
    pending(data, "2025-01-01").map((t) => t.kind),
    ["盘点", "月度", "季度", "半年度", "年度"],
);
assert.equal(pending(data, "2025-02-26")[0].key, "盘点2025-02");
assert.equal(pending({ ...data, plan: { reviews: { "盘点2025-02": "完成" } } }, "2025-02-28").length, 0);
assert.equal(range("2025-05", "季度").first, "2025-04");

import { review } from "../src/reviewMetrics.ts";
const recap = review(saleData, "2024-02", "季度", "2024-04-01");
assert.deepEqual(recap.months, ["2024-01", "2024-02", "2024-03"]);
assert.equal(recap.metrics.find(([k]) => k === "已实现卖出收益")[1], "399.00");
assert.equal(recap.metrics.find(([k]) => k === "期末持仓浮盈亏")[1], "600.00");
assert.equal(recap.metrics.find(([k]) => k === "储蓄率")[1], "—");
assert.equal(recap.growth, 105900n);
const beforeSale = review(saleData, "2024-01", "月度", "2024-04-01");
assert.equal(beforeSale.metrics.find(([k]) => k === "期末持仓浮盈亏")[1], "0.00");
console.log("通过：期限拆分、借贷与受赠、卖出结转、净资产变动、跨年提醒及复盘指标");

assert.ok(
    pending({ ...data, plan: { reviews: { "稍后月度2025-01": "2025-02-05" } } }, "2025-02-06").some(
        (t) => t.key === "月度2025-01",
    ),
);

import { archivedAssets } from "../src/reports.ts";
const carData = JSON.parse(readFileSync(file + ".car", "utf8"));
rmSync(file + ".car");
const car = report(carData, "2024-02", false, "2024-02-29");
assert.deepEqual(car.issues, []);
assert.equal(car.net, 0n);
assert.equal(car.delta, 490000n);
assert.equal(car.groups[1].value, 790000n);
assert.equal(car.groups[2].value, -300000n);
assert.equal(car.changes.get("资产处置损益").value, -60000n);
assert.equal(car.endNet - car.startNet, -110000n);
assert.ok(archivedAssets(carData).has("汽车"));
assert.equal(report(carData, "2024-01", false, "2024-02-29").balances.get("汽车").value, 900000n);

const wallet = JSON.parse(readFileSync(file + ".fee", "utf8"));
rmSync(file + ".fee");
const withdrawal = report(wallet, "2024-02", false, "2024-02-29");
assert.deepEqual(withdrawal.issues, []);
for (const statement of [withdrawal.accrual, withdrawal.settled]) {
    assert.equal(statement.incoming, 0n);
    assert.equal(statement.out, 800n);
    assert.equal(statement.net, -800n);
}
assert.equal(withdrawal.delta, -800n);
assert.equal(withdrawal.groups[0].value, -800n);
assert.equal(withdrawal.endNet - withdrawal.startNet, -800n);
