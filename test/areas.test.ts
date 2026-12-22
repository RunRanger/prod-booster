import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const client = join(import.meta.dirname, '../client')
const areas = ['planung', 'mobil', 'info']

test('kein Bereich importiert Dateien eines anderen Bereichs', () => {
  for (const dir of [...areas, 'common']) {
    const others = areas.filter((area) => area !== dir)
    for (const file of readdirSync(join(client, dir)).filter((f) => /\.tsx?$/.test(f))) {
      const source = readFileSync(join(client, dir, file), 'utf8')
      for (const [, path] of source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        assert.ok(!others.some((area) => path.split('/').includes(area)), `${dir}/${file} importiert ${path}`)
      }
    }
  }
})
