// Runs every ```python block in knowledge/research/**/*.md with the local Python.
// Each block must be self-checking (assert) and exit 0. Uses .venv-research if present
// A block whose first line is "# research-venv: NAME" runs in .venv-research-NAME instead
// (Snowpark needs connector<5, see knowledge/research/requirements-snowpark.txt).
// (py -m venv .venv-research && .venv-research/Scripts/pip install -r knowledge/research/requirements.txt).
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const root = new URL("../knowledge/research/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const venv = join(root, "..", "..", ".venv-research", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const venvPy = (name) => join(root, "..", "..", name, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const py = process.env.PYTHON || (existsSync(venv) ? venv : process.platform === "win32" ? "py" : "python3");
const files = [];
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  statSync(p).isDirectory() ? walk(p) : p.endsWith(".md") && files.push(p);
});
walk(root);

const dir = mkdtempSync(join(tmpdir(), "research-"));
let failed = 0, total = 0;
for (const file of files) {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const blocks = [...text.matchAll(/```python\n([\s\S]*?)```/g)].map((m) => m[1]);
  const fences = (text.match(/^```python\s*$/gm) || []).length;
  if (fences !== blocks.length) { failed++; console.log(`FAIL ${file.slice(root.length)}: ${fences} python fences but ${blocks.length} parsed blocks`); }
  blocks.forEach((code, i) => {
    total++;
    const script = join(dir, `block_${total}.py`);
    writeFileSync(script, code);
    const alt = code.match(/^# research-venv: (\w+)/);
    const exe = alt ? venvPy(`.venv-research-${alt[1]}`) : py;
    if (alt && !existsSync(exe)) { console.log(`skip ${file.slice(root.length)} block ${i + 1} (needs .venv-research-${alt[1]})`); return; }
    const r = spawnSync(exe, ["-I", script], { encoding: "utf8", timeout: 60000 });
    const label = `${file.slice(root.length)} block ${i + 1}`;
    if (r.status === 0) console.log(`ok   ${label}`);
    else { failed++; console.log(`FAIL ${label}\n${r.stderr || r.error}`); }
  });
}
console.log(`\n${total - failed}/${total} blocks passed`);
process.exit(failed ? 1 : 0);
