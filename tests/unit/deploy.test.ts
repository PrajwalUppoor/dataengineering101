/** Deployment and project configuration: what Render and CI rely on. */
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from '../corpus'

const read = (f: string) => readFileSync(path.join(ROOT, f), 'utf8')

describe('render.yaml blueprint', () => {
  const y = read('render.yaml')
  it('defines one static web service', () => {
    expect(y).toMatch(/^services:/m)
    expect(y).toMatch(/type: web/)
    expect(y).toMatch(/runtime: static/)
  })
  it('runs the tests before building, so drifted content cannot deploy', () => {
    const cmd = y.match(/buildCommand: (.*)/)![1]
    expect(cmd).toMatch(/npm ci/)
    expect(cmd.indexOf('npm test')).toBeGreaterThan(-1)
    expect(cmd.indexOf('npm test')).toBeLessThan(cmd.indexOf('npm run build'))
  })
  it('publishes dist/ and rewrites every route to index.html for the SPA', () => {
    expect(y).toMatch(/staticPublishPath: \.\/dist/)
    expect(y).toMatch(/type: rewrite\s+source: \/\*\s+destination: \/index\.html/)
  })
  it('pins a Node version new enough for Vite', () => {
    const v = y.match(/NODE_VERSION\s+value: "(\d+)\./)![1]
    expect(Number(v)).toBeGreaterThanOrEqual(20)
  })
  it('points at the project repository and caches hashed assets', () => {
    expect(y).toMatch(/repo: https:\/\/github\.com\/PrajwalUppoor\/dataengineering101/)
    expect(y).toMatch(/path: \/assets\/\*\s+name: Cache-Control\s+value: public, max-age=31536000, immutable/)
  })
})

describe('package.json', () => {
  const pkg = JSON.parse(read('package.json'))
  it('has the scripts the README and Render use', () => {
    expect(pkg.scripts).toMatchObject({ dev: expect.any(String), build: expect.stringContaining('vite build'), test: 'vitest run', corpus: expect.stringContaining('build-corpus') })
  })
  it('declares the Node engine', () => {
    expect(pkg.engines.node).toMatch(/>=\s*20/)
  })
})

describe('repository hygiene', () => {
  it('keeps the corpus in LF on every OS and PDFs binary', () => {
    const ga = read('.gitattributes')
    expect(ga).toMatch(/eol=lf/)
    expect(ga).toMatch(/\*\.pdf binary/)
  })
  it('ignores build output and dependencies', () => {
    const gi = read('.gitignore')
    for (const x of ['node_modules', 'dist']) expect(gi).toMatch(new RegExp(`^${x}$`, 'm'))
  })
  it('ships the source PDFs and their extracted corpus', () => {
    for (let i = 1; i <= 25; i++) expect(existsSync(path.join(ROOT, 'knowledge', 'corpus', `${String(i).padStart(2, '0')}.txt`))).toBe(true)
    expect(JSON.parse(read('knowledge/corpus/manifest.json'))).toHaveLength(25)
  })
})

describe('index.html', () => {
  const h = read('index.html')
  it('has the metadata a shared link and mobile need', () => {
    expect(h).toMatch(/<meta name="viewport"/)
    expect(h).toMatch(/<meta name="description" content="[^"]{20,}"/)
    expect(h).toMatch(/<title>[^<]+<\/title>/)
    expect(h).toMatch(/lang="en"/)
  })
  it('references a favicon that exists', () => {
    expect(h).toMatch(/href="\/favicon\.svg"/)
    expect(existsSync(path.join(ROOT, 'public', 'favicon.svg'))).toBe(true)
  })
})
