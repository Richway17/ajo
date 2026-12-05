import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const dir = join(process.cwd(), "assets/fonts");
export async function ogFonts() {
  const f = (s: string) => readFile(join(dir, `plus-jakarta-sans-${s}-normal.woff`));
  const [a, b, c, d] = await Promise.all([f("latin-600"), f("latin-ext-600"), f("latin-800"), f("latin-ext-800")]);
  return [
    { name: "Jakarta", data: a, weight: 600 as const, style: "normal" as const },
    { name: "JakartaExt", data: b, weight: 600 as const, style: "normal" as const },
    { name: "Jakarta", data: c, weight: 800 as const, style: "normal" as const },
    { name: "JakartaExt", data: d, weight: 800 as const, style: "normal" as const },
  ];
}
