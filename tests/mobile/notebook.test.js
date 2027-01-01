import test from 'node:test'
import assert from 'node:assert/strict'
import { Notebook, Document, pathFor } from '../../mobile/notebook.js'

test('late text from another folder never enters the current index', async () => {
    const read = Promise.withResolvers()
    const old = { workspace: 'old', notes: [{ path: 'a.md', size: 12 }] }
    const host = { request: (op, args) => {
        assert.equal(op, 'read')
        assert.equal(args.workspace, 'old')
        return read.promise
    } }
    const book = new Notebook(host, old, () => ({ close() {}, call() { assert.fail() } }))
    const task = book.index(() => assert.fail())
    await Promise.resolve()
    book.close()
    read.resolve({ text: 'stale' })
    await task
    assert.throws(() => book.request('read'))
})

test('conflicts leave the draft intact and copies use exclusive creation', async () => {
    const calls = []
    const book = {
        info: { editInPlace: true },
        async request(op, args) {
            calls.push([op, args])
            if (op === 'save' && args.version !== null) throw new Error('conflict')
            return { version: 'v2' }
        }
    }
    const doc = new Document(book, { path: 'A/B.md', text: '\uFEFFação\r\n', version: 'v1' })
    doc.source.update('ação!\n')
    doc.change(() => {})
    await doc.checkpoint(() => {})
    await assert.rejects(doc.save(), /conflict/)
    assert.equal(doc.dirty, true)
    assert.deepEqual(calls.map(c => c[0]), ['draft', 'save'])
    await doc.save('B 2')
    assert.equal(doc.path, 'A/B 2.md')
    assert.deepEqual(calls[2], ['save', { path: 'A/B 2.md', version: null, text: '\uFEFFação!\r\n' }])
    assert.equal(calls[3][0], 'clearDraft')
    assert.equal(doc.dirty, false)
})

test('a provider without in-place editing gets only a new destination', async () => {
    const calls = []
    const book = { info: { editInPlace: false }, request(op, args) {
        calls.push([op, args])
        return { version: 'new' }
    } }
    const doc = new Document(book, { path: 'A/fonte.md', text: 'novo', version: 'orig' })
    await assert.rejects(doc.save())
    assert.equal(calls.length, 0)
    await doc.save('outra')
    assert.deepEqual(calls[0], ['save', { path: 'A/outra.md', text: 'novo', version: null }])
    for (const name of ['', '.git', '../x', 'a/b', '\\', '.md']) assert.throws(() => pathFor(name))
})

test('English validation and draft status preserve non-English titles and text', async () => {
    assert.throws(() => pathFor('.hidden'), /Enter a title/)
    assert.equal(pathFor('Café'), 'Café.md')
    const messages = []
    const book = { async request(op, data) {
        assert.equal(op, 'draft')
        assert.equal(data.text, 'Ação')
    } }
    const doc = new Document(book, { text: 'Ação' })
    doc.change(() => {})
    await doc.checkpoint(text => messages.push(text))
    assert.deepEqual(messages, ['Local draft'])
})

test('a vault of tens of megabytes is searchable in full', async () => {
    const text = 'horta '.repeat(1024 * 1024 / 6)
    const notes = Array.from({ length: 60 }, (_, i) => ({ path: `n${i}.md`, size: text.length, modified: i }))
    let supplied = 0
    const book = new Notebook({ request: async () => ({ text, version: 'v' }) }, { workspace: 'w', notes },
        () => ({ close() {}, call: async op => op === 'supply' ? (supplied++, true) : '' }))
    let missed
    await book.index((_, n) => { missed = n })
    assert.equal(missed, 0)
    assert.equal(supplied, 60)
})
