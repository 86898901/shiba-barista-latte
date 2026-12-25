import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, inflateSync } from 'node:zlib'

test('render a full-color 1024 square PNG under 1 MiB', async t => {
  const dir = mkdtempSync(join(process.cwd(), 'render-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const previous = process.env.OUTPUT_DIR
  process.env.OUTPUT_DIR = dir
  try {
    await import("./main.ts")
  } finally {
    if (previous === undefined) delete process.env.OUTPUT_DIR
    else process.env.OUTPUT_DIR = previous
  }
  const png = readFileSync(join(dir, 'entry.png'))
  assert.ok(png.length < 1024 ** 2)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const types = []
  let raw
  for (let i = 8; i < png.length;) {
    const end = i + 8 + png.readUInt32BE(i)
    const type = png.toString('ascii', i + 4, i + 8)
    types.push(type)
    assert.equal(crc32(png.subarray(i + 4, end)), png.readUInt32BE(end), type)
    const data = png.subarray(i + 8, end)
    if (type === 'IHDR') {
      assert.equal(data.readUInt32BE(0), 1024)
      assert.equal(data.readUInt32BE(4), 1024)
      assert.deepEqual([...data.subarray(8)], [8, 2, 0, 0, 0])
    }
    if (type === 'IDAT') raw = inflateSync(data)
    i = end + 4
  }
  assert.deepEqual(types, ['IHDR', 'IDAT', 'IEND'])
  assert.equal(raw.length, 1024 * 3073)
  // Reverse the Sub filter before counting distinct RGB values.
  const colors = new Set()
  for (let row = 0; row < raw.length; row += 3073) {
    assert.equal(raw[row], 1)
    for (let i = row + 4; i < row + 3073; i++) raw[i] += raw[i - 3]
    for (let i = row + 1; i < row + 3073; i += 3) colors.add(raw.readUIntBE(i, 3))
  }
  assert.ok(colors.size > 10000)
  t.diagnostic(`${png.length} bytes, ${colors.size} distinct colors`)
})
