import { zipSync, strToU8 } from "fflate";
import { invoke } from "@tauri-apps/api/core";
export type Grid = (bigint | string)[][];

function decimal(n: bigint) {
    const a = n < 0n ? -n : n;
    return (n < 0n ? "-" : "") + a / 100n + "." + String(a % 100n).padStart(2, "0");
}

function escape(xml: string) {
    return xml.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function workbook(rows: Grid) {
    const ns = "http://schemas.openxmlformats.org/";
    const sheets = ns + "spreadsheetml/2006/main",
        rel = ns + "officeDocument/2006/relationships";

    const links = (kind: string, file: string) =>
        strToU8(
            '<Relationships xmlns="' +
                ns +
                'package/2006/relationships"><Relationship Id="rId1" Type="' +
                rel +
                "/" +
                kind +
                '" Target="' +
                file +
                '"/></Relationships>',
        );

    const sheet = rows
        .map(
            (row) =>
                "<row>" +
                row
                    .map((cell) =>
                        typeof cell === "bigint" && cell < 1000000000000000n && cell > -1000000000000000n
                            ? "<c><v>" + decimal(cell) + "</v></c>"
                            : '<c t="inlineStr"><is><t>' +
                              escape(typeof cell === "string" ? cell : decimal(cell)) +
                              "</t></is></c>",
                    )
                    .join("") +
                "</row>",
        )
        .join("");
    return zipSync({
        "[Content_Types].xml": strToU8(
            '<Types xmlns="' +
                ns +
                'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        ),
        "_rels/.rels": links("officeDocument", "xl/workbook.xml"),
        "xl/workbook.xml": strToU8(
            '<workbook xmlns="' +
                sheets +
                '" xmlns:r="' +
                rel +
                '"><sheets><sheet name="云雀记账" sheetId="1" r:id="rId1"/></sheets></workbook>',
        ),
        "xl/_rels/workbook.xml.rels": links("worksheet", "worksheets/sheet1.xml"),
        "xl/worksheets/sheet1.xml": strToU8(
            '<worksheet xmlns="' +
                sheets +
                '"><cols><col min="1" max="12" width="26" customWidth="1"/></cols><sheetData>' +
                sheet +
                "</sheetData></worksheet>",
        ),
    });
}

export function download(rows: Grid, ext: string, label: string) {
    const bytes =
        ext === "xlsx"
            ? workbook(rows)
            : strToU8(
                  "\ufeff" +
                      rows
                          .map((line) =>
                              line
                                  .map((c) =>
                                      typeof c === "bigint"
                                          ? decimal(c)
                                          : '"' +
                                            (/^[\s]*[=+@-]/.test(c) ? "'" : "") +
                                            c.replaceAll('"', '""') +
                                            '"',
                                  )
                                  .join(","),
                          )
                          .join("\r\n"),
              );
    return invoke<boolean>("export_file", {
        label,
        ext,
        bytes: Array.from(bytes),
    });
}
