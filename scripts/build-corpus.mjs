// Extracts plain text from every PDF in knowledge/pdfs into knowledge/corpus/<NN>.txt
// The corpus is the ground truth that every piece of learning content is tested against.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const PDF_DIR = path.join(root, 'knowledge', 'pdfs')
export const CORPUS_DIR = path.join(root, 'knowledge', 'corpus')

export async function extractPdfText(file) {
  const data = new Uint8Array(await readFile(file))
  const doc = await getDocument({ data, useSystemFonts: true, verbosity: 0 }).promise
  let out = ''
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const content = await page.getTextContent()
    for (const item of content.items) {
      if (!('str' in item)) continue
      out += item.str
      out += item.hasEOL ? '\n' : ' '
    }
    out += '\n'
  }
  await doc.cleanup?.()
  return out
}

export async function listPdfs() {
  return (await readdir(PDF_DIR)).filter((f) => f.toLowerCase().endsWith('.pdf')).sort()
}

async function main() {
  await mkdir(CORPUS_DIR, { recursive: true })
  const manifest = []
  for (const f of await listPdfs()) {
    const num = f.slice(0, 2)
    const text = await extractPdfText(path.join(PDF_DIR, f))
    await writeFile(path.join(CORPUS_DIR, `${num}.txt`), text, 'utf8')
    manifest.push({ num: Number(num), file: f, chars: text.length })
    console.log(`${f} -> corpus/${num}.txt (${text.length} chars)`)
  }
  await writeFile(path.join(CORPUS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
