import { PDFDocument, PageSizes, rgb, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
export type Sheet = {
    title: string;
    basis: string;
    headers: string[];
    rows: { cells: string[]; bold: boolean }[];
};
const ink = rgb(0.1, 0.2, 0.19),
    teal = rgb(0.04, 0.36, 0.29),
    muted = rgb(0.31, 0.4, 0.39),
    tint = rgb(0.9, 0.96, 0.94),
    white = rgb(1, 1, 1);
const [height, width] = PageSizes.A4;
const left = 36,
    right = width - left,
    top = height - 99;
const cols = [left, 244, 389, 534, 679, right];

export async function makePdf(
    sheets: Sheet[],
    fontBytes: Uint8Array,
    stamp: string,
    period = sheets[0].headers[1],
) {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const font = await doc.embedFont(fontBytes, { subset: true });
    const supported = new Set(font.getCharacterSet());
    doc.setTitle("云雀记账 · " + period + " · " + (sheets.length > 1 ? "财务报表" : sheets[0].title));
    doc.setAuthor("云雀记账");
    let page: PDFPage;

    function text(
        s: string,
        x: number,
        y: number,
        size: number,
        color = ink,
        max = width,
        alignRight = false,
    ) {
        for (const c of s)
            if (!supported.has(c.codePointAt(0)!))
                throw Error("PDF 字体不支持字符「" + c + "」，请更换该字符后再导出。");
        const scale = Math.min(size, max / font.widthOfTextAtSize(s, 1));
        if (alignRight) x -= font.widthOfTextAtSize(s, scale);
        page.drawText(s, { x, y, size: scale, font, color });
    }

    function band(y: number, h: number, color: typeof teal) {
        page.drawRectangle({ x: left, y, width: right - left, height: h, color });
    }

    function line(y: number) {
        page.drawLine({
            start: { x: left, y },
            end: { x: right, y },
            thickness: 0.45,
            color: rgb(0.82, 0.88, 0.86),
        });
    }

    for (const sheet of sheets) {
        let y = 0;

        function newPage() {
            page = doc.addPage([width, height]);
            text("云雀记账    /    个人财务报告", left, height - 33, 10, teal);
            text(
                period + "    ·    " + sheet.basis + "    ·    人民币 / 元",
                right,
                height - 64,
                11,
                muted,
                400,
                true,
            );
            text(sheet.title, left, height - 66, 22);
            band(top, 22, teal);
            sheet.headers.forEach((s, i) =>
                text(
                    s,
                    i ? cols[i + 1] - 10 : left + 10,
                    top + 7,
                    10,
                    white,
                    cols[i + 1] - cols[i] - 20,
                    i > 0,
                ),
            );
            y = top;
        }

        newPage();
        for (const row of sheet.rows) {
            const label = row.cells[0].replace(/\s+/g, " ");
            const chunks: string[] = [];
            let part = "";
            for (const char of label) {
                if (font.widthOfTextAtSize(part + char, 10) > cols[1] - left - 20) {
                    chunks.push(part);
                    part = "";
                }
                part += char;
            }
            chunks.push(part);
            const h = 24 + 14 * (chunks.length - 1);
            if (y - h < 48) newPage();
            if (row.bold) band(y - h, h, tint);
            const color = row.bold ? teal : ink;
            chunks.forEach((s, i) => text(s, left + 10, y - 16 - i * 14, 10, color));
            row.cells.forEach((s, i) => {
                if (i) text(s, cols[i + 1] - 10, y - 16, 10, color, cols[i + 1] - cols[i] - 20, true);
            });
            y -= h;
            line(y);
        }
    }
    const pages = doc.getPages();
    pages.forEach((p, i) => {
        page = p;
        line(39);
        text("生成日期  " + stamp + "     ·     — 表示无可比数据", left, 21, 9, muted);
        text("第 " + (i + 1) + " 页   /   共 " + pages.length + " 页", right, 21, 9, muted, 150, true);
    });
    return doc.save();
}
