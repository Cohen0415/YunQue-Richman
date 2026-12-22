import { globSync, readFileSync, writeFileSync } from "node:fs";
import * as prettier from "prettier";
import ts from "typescript";

function declaresFunction(statement) {
    if (ts.isFunctionDeclaration(statement)) return !!statement.body;
    return (
        ts.isVariableStatement(statement) &&
        statement.declarationList.declarations.some(
            ({ initializer }) =>
                initializer && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer)),
        )
    );
}

// Prettier 保留已有空行，但不会在相邻声明之间补空行。只处理同一层级的语句。
function spaceFunctions(file, text) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
    const lines = text.split("\n");

    const lineOf = (pos) => source.getLineAndCharacterOfPosition(pos).line;

    function visit(node) {
        if (ts.isSourceFile(node) || ts.isBlock(node)) {
            const statements = node.statements;
            for (let i = 1; i < statements.length; i++) {
                const prev = statements[i - 1];
                const next = statements[i];
                if (!declaresFunction(prev) && !declaresFunction(next)) continue;
                const comment = ts.getLeadingCommentRanges(text, next.getFullStart())?.[0];
                const line = lineOf(comment?.pos ?? next.getStart(source));
                if (line === lineOf(prev.end) + 1) lines[line] = "\n" + lines[line];
            }
        }
        ts.forEachChild(node, visit);
    }

    visit(source);
    return lines.join("\n");
}

const write = process.argv.includes("--write");
const files = globSync(["src/**/*.{ts,tsx,css}", "scripts/**/*.mjs", "tests/**/*.mjs"]);
for (const file of files) {
    const input = readFileSync(file, "utf8");
    const options = await prettier.resolveConfig(file);
    let output = await prettier.format(input, { ...options, filepath: file, endOfLine: "lf" });
    if (!file.endsWith(".css")) output = spaceFunctions(file, output);
    if (input.replaceAll("\r\n", "\n") === output) continue;
    if (write) {
        writeFileSync(file, input.includes("\r\n") ? output.replaceAll("\n", "\r\n") : output);
    } else {
        console.error(file, "格式不一致，请运行 npm run format");
        process.exitCode = 1;
    }
}
