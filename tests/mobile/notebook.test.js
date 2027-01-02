import test from 'node:test'
import assert from 'node:assert/strict'
import { Notebook, Document, pathFor, wallTime } from '../../mobile/notebook.js'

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

// Stands in for the browser database, across app starts.
function memory() {
    const kept = new Map()
    return {
        kept,
        async load(workspace) {
            for (const [key, entry] of kept) if (entry.workspace !== workspace) kept.delete(key)
            return [...kept.values()].map(entry => ({ ...entry }))
        },
        async write(workspace, entries, removed) {
            for (const path of removed) kept.delete(path)
            for (const entry of entries) kept.set(entry.path, { ...entry, workspace })
        }
    }
}

// One app start over the same folder: which files it read and what search received.
async function launch(store, files, extra = {}) {
    const reads = []
    const supplied = new Map()
    const host = { store, request: async (op, { path }) => {
        reads.push(path)
        return { text: files[path].text, version: files[path].text }
    } }
    const listing = { workspace: 'w', ...extra, notes: Object.entries(files)
        .map(([path, f]) => ({ path, size: f.text.length, modified: f.modified })) }
    const book = new Notebook(host, listing, () => ({ close() {}, call: async (op, path, text) => {
        if (op === 'supply') supplied.set(path, text)
        return op === 'supply' ? true : ''
    } }))
    await book.index(() => {})
    return { book, reads: reads.sort(), supplied }
}

test('a later start reads only the files that changed', async () => {
    const store = memory()
    const files = { 'a.md': { text: 'um', modified: 1 }, 'b.md': { text: 'dois', modified: 2 },
        'c.md': { text: 'três', modified: 3 } }
    assert.deepEqual((await launch(store, files)).reads, ['a.md', 'b.md', 'c.md'])

    files['b.md'] = { text: 'DOIS', modified: 4 }
    delete files['c.md']
    const next = await launch(store, files)
    assert.deepEqual(next.reads, ['b.md'])
    assert.deepEqual([next.supplied.get('a.md'), next.supplied.get('b.md')], ['um', 'DOIS'])
    assert.deepEqual([...store.kept.keys()].sort(), ['a.md', 'b.md'])

    assert.deepEqual((await launch(store, files, { workspace: 'other' })).reads, ['a.md', 'b.md'])
    assert.equal(store.kept.get('a.md').workspace, 'other')
})

test('a partial listing forgets nothing and opening a note corrects stale text', async () => {
    const store = memory()
    const files = { 'a.md': { text: 'um', modified: 1 }, 'b.md': { text: 'dois', modified: 2 } }
    await launch(store, files)
    await launch(store, { 'a.md': files['a.md'] }, { warning: 'Some files could not be listed.' })
    assert.equal(store.kept.size, 2)

    // Same size and date, other bytes.
    files['a.md'] = { text: 'UM', modified: 1 }
    const { book, reads } = await launch(store, files)
    assert.deepEqual(reads, [])
    await book.request('read', { path: 'a.md' })
    assert.deepEqual((await launch(store, files)).reads, ['a.md'])
})

test('private notes, undated files and a broken store are read every time', async () => {
    const store = memory()
    const files = { 'a.md': { text: 'um', modified: 1 }, 'b.md': { text: 'dois', modified: 0 } }
    await launch(store, files, { private: true })
    assert.equal(store.kept.size, 0)
    await launch(store, files)
    assert.deepEqual([...store.kept.keys()], ['a.md'])

    const broken = { load: async () => { throw new Error('no') }, write: async () => { throw new Error('no') } }
    const { supplied } = await launch(broken, files)
    assert.equal(supplied.size, 2)
})

test('a note keeps its earliest known date through edits, renames and restarts', async () => {
    const day = 86400000
    const store = memory()
    const files = { 'a.md': { text: 'um', modified: 10 * day }, 'b.md': { text: 'dois', modified: 20 * day } }
    const created = book => Object.fromEntries(book.stamps().map(s => [s.path, s.created]))
    const first = await launch(store, files)
    assert.equal(await first.book.indexed, 0)
    assert.deepEqual(created(first.book), { 'a.md': wallTime(10 * day), 'b.md': wallTime(20 * day) })

    // An edit that another app made, met by opening the note before the index gets to it.
    files['a.md'] = { text: 'UM!', modified: 30 * day }
    await first.book.request('read', { path: 'a.md' })
    const next = await launch(store, files)
    assert.deepEqual(next.reads, ['a.md'])
    assert.deepEqual(created(next.book), { 'a.md': wallTime(10 * day), 'b.md': wallTime(20 * day) })
    assert.equal(next.book.stamps()[0].modified, wallTime(30 * day))

    // A file put back from an older copy is as old as that copy.
    files['b.md'] = { text: 'two', modified: 5 * day }
    assert.equal(created((await launch(store, files)).book)['b.md'], wallTime(5 * day))

    next.book.moved('a.md', 'c.md')
    const listing = { workspace: 'w', notes: [{ path: 'c.md', size: 3, modified: 30 * day }] }
    const renamed = new Notebook({ store, request: async () => ({ text: 'UM!', version: 'c' }) }, listing,
        () => ({ close() {}, call: async op => op === 'supply' ? true : '' }), next.book)
    await renamed.index(() => {})
    assert.deepEqual(created(renamed), { 'c.md': wallTime(10 * day) })
    assert.deepEqual([...store.kept.keys()], ['c.md'])
})

test('entries from before dates were kept count from their last change', async () => {
    const store = memory()
    const files = { 'a.md': { text: 'um', modified: 86400000 } }
    await launch(store, files)
    delete store.kept.get('a.md').born
    files['a.md'] = { text: 'UM', modified: 9 * 86400000 }
    assert.equal((await launch(store, files)).book.stamps()[0].created, wallTime(86400000))
})
