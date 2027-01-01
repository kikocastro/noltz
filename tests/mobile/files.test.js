import test from 'node:test'
import assert from 'node:assert/strict'
import { copyTitle, restore } from '../../mobile/files.js'

test('a duplicate takes the first free name beside the note', () => {
    assert.equal(copyTitle('Garden/Plan.md', ['Garden/Plan.md']), 'Plan (copy)')
    assert.equal(copyTitle('Garden/Plan.md', ['garden/PLAN (copy).md']), 'Plan (copy 2)')
    assert.equal(copyTitle('Garden/Plan.md', ['Plan (copy).md']), 'Plan (copy)')
    assert.equal(copyTitle('Café.md', ['Cafe\u0301 (copy).md']), 'Café (copy 2)')
})

test('undo creates the deleted note again and replaces nothing', async () => {
    const calls = []
    const book = { request: async (op, args) => calls.push([op, args]) }
    await restore(book, 'Garden/Plan.md', '\uFEFFOlá\r\n')
    assert.deepEqual(calls, [['save', { path: 'Garden/Plan.md', text: '\uFEFFOlá\r\n', version: null }]])
})
