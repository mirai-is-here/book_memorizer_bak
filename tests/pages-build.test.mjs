import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('the Pages entry point references its built JavaScript under /book_memorizer/', async () => {
  const dist = new URL('../dist/', import.meta.url)
  const html = await readFile(new URL('index.html', dist), 'utf8')

  assert.match(html, /<div id="root"><\/div>/)
  const script = html.match(/<script\b[^>]*\bsrc="\/book_memorizer\/(assets\/[^"/]+\.js)"/)
  assert.ok(script, 'Expected a script URL under /book_memorizer/assets/')

  const bundle = await readFile(new URL(script[1], dist), 'utf8')
  assert.ok(bundle.length > 0, 'Expected a non-empty JavaScript bundle')
})
