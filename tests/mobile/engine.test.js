import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Source } from '../../mobile/edit.js'
import { engine } from '../../mobile/engine.js'
import { findQueries } from '../../mobile/queries.js'

const bytes = readFileSync(new URL('../../target/mobile/noltz.wasm', import.meta.url))

test('the offline module has no imports and isolates path generations', async () => {
    assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(bytes)), [])
    const a = await engine(bytes, ['A/Café.md', 'A/Plan.md', 'B/Plan.md', 'Evening.md'])
    const b = await engine(bytes, ['A/Plan.md'])
    assert.equal(a('supply', 'A/Café.md', '# Dicas\nAção [[Plan#Chá|hoje]]'), true)
    assert.equal(a('supply', 'stale.md', 'other'), false)
    assert.equal(a('resolve', 'A/Café.md', 'Plan#Chá'), 'A/Plan.md')
    assert.equal(a('resolve', 'Evening.md', 'Plan'), null)
    assert.equal(a('section', '# Hoje\n## Chá', 'Plan#Chá'), 1)
    assert.equal(a('backlinks', 'A/Plan.md')[0].path, 'A/Café.md')
    assert.equal(a('search', 'acao')[0].line, 1)
    assert.equal(a('search', 'acao', 'B/').length, 0)
    assert.deepEqual(b('search', 'acao'), [])
    assert.deepEqual(b('backlinks', 'A/Plan.md'), [])
})

test('reader crosses memory growth with Unicode and untrusted text intact', async () => {
    const call = await engine(bytes, [])
    const text = '# **Jardim**\n- [ ] 🌱\n' + '<script>hello</script>\n'.repeat(1500)
    const rows = call('render', text)
    assert.equal(rows[0].kind, 'h1')
    assert.equal(rows[0].runs[0].text, 'Jardim')
    assert.equal(rows[1].kind, 'task')
    assert.equal(rows[1].runs[0].text, '🌱')
    assert.equal(rows[1501].runs[0].text, '<script>hello</script>')
    assert.equal(call('tick', '- [ ] 🌱', '20000'), '- [x] 🌱 ✅ 2024-10-04')
    assert.equal(call('tick', 'não é tarefa', '20000'), null)
})

test('reader properties arrive as fields and keep line numbers', async () => {
    const call = await engine(bytes, [])
    const text = '---\r\ncreated: 2026-04-19\r\nlistened: false\r\nrating:\r\nsources:\r\n  - memory:1\r\n  - memory:2\r\nmore:\r\n  nested: x\r\n---\r\n# Title\r\n'
    const rows = call('render', text)
    assert.equal(rows[0].kind, 'props')
    assert.equal(rows[0].end, 10)
    assert.deepEqual(rows[0].fields.map(f => [f.name, f.kind, f.line]),
        [['created', 'date', 1], ['listened', 'check', 2], ['rating', 'text', 3], ['sources', 'list', 4], ['more', 'raw', 7]])
    assert.deepEqual(rows[0].fields[3].values.map(v => v.text), ['memory:1', 'memory:2'])
    assert.equal(rows[10].kind, 'h1')
    assert.equal(call('toggle', text, '2'), 'listened: true')
})

test('reader property changes come back as one splice of the note', async () => {
    const call = await engine(bytes, [])
    const text = '---\nstatus: open\ntags: [plants, water]\n---\nBody 🌱\n'
    const fields = call('render', text).find(row => row.kind === 'props').fields
    assert.deepEqual(fields.find(field => field.name === 'tags').items, ['plants', 'water'])
    const change = request => {
        const splice = call('property', text, JSON.stringify(request))
        if (splice === null || splice.problem) return splice
        return splice.before + splice.text + text.slice(splice.before.length + splice.gone.length)
    }
    assert.equal(change({ op: 'set', line: 1, value: 'done' }), text.replace('open', 'done'))
    assert.equal(change({ op: 'remove', line: 2, item: 0 }), text.replace('[plants, water]', '[water]'))
    assert.equal(change({ op: 'new', value: 'owner: Ana' }), text.replace('water]\n', 'water]\nowner: Ana\n'))
    assert.match(change({ op: 'add', line: 2, value: 'water' }).problem, /already there/)
})

test('reader tables arrive as cells and the note keeps its bytes', async () => {
    const call = await engine(bytes, [])
    const text = '| Plant | Days |\n|---|--:|\n| Mint \\| lime | 30 |\n'
    const rows = call('render', text)
    assert.deepEqual(rows[0].cells.map(c => c[0].text), ['Plant', 'Days'])
    assert.equal(rows[1].kind, 'trule')
    assert.equal(rows[1].marker, 'lr')
    assert.equal(rows[2].cells[0].map(r => r.text).join(''), 'Mint | lime')
})

test('the Mac smoke fixture opens and round-trips on mobile', async () => {
    const path = 'Welcome.md'
    const source = readFileSync(new URL('../../examples/vault/Welcome.md', import.meta.url))
    const page = new Source(source.toString('utf8'))
    const call = await engine(bytes, [path, 'Projects/Garden plan.md'])
    assert.equal(call('supply', path, page.value), true)
    assert.equal(call('render', page.value).find(row => row.kind === 'h1').runs[0].text, 'Welcome to Noltz')
    assert.equal(call('search', 'acao')[0].path, path)
    assert.equal(call('resolve', path, 'Projects/Garden plan|the garden plan'), 'Projects/Garden plan.md')
    assert.deepEqual(Buffer.from(page.raw), source)
})

test('a dataview block becomes a table whose rows lead to their notes', async () => {
    const files = { 'Hub.md': '', 'Garden/C# 100%.md': '---\ncreated: 2026-12-30\n---\n', 'inbox/Raw.md': '', 'Old.md': '' }
    const call = await engine(bytes, Object.keys(files))
    for (const [path, text] of Object.entries(files)) call('supply', path, text)
    const now = Date.UTC(2027, 0, 2, 15)
    call('stamp', JSON.stringify(Object.keys(files).map(path =>
        ({ path, size: 1, modified: now - 3600000, created: path === 'Old.md' ? now - 90 * 86400000 : now }))))
    const note = '## New\n```dataview\nTABLE WITHOUT ID file.link AS "Note", dateformat(file.cday, "yyyy-MM-dd") AS "Created"\n' +
        'FROM -"inbox"\nWHERE file.cday >= date(today) - dur(7 days)\nSORT file.cday DESC\n```\n```js\nx\n```\n~~~Dataview\nTASK'
    const rows = call('render', note)
    const queries = findQueries(rows)
    assert.deepEqual(queries.map(q => [q.line, q.end]), [[1, 6], [10, 12]])
    assert.equal(rows[1].query, queries[0])
    const answer = call('query', queries[0].text, String(now))
    assert.deepEqual(answer.heads, ['Note', 'Created'])
    assert.deepEqual(answer.rows.map(r => [r[0][0].path, r[1][0].text]),
        [['Hub.md', '2027-01-02'], ['Garden/C# 100%.md', '2026-12-30']])
    assert.equal(answer.created, true)
    assert.match(call('query', queries[1].text, String(now)).problem, /only TABLE and LIST/)
})
