import test from 'node:test'
import assert from 'node:assert/strict'
import { Source, format } from '../../mobile/edit.js'

test('textarea hides only the first BOM and keeps all original line endings on disk', () => {
    const raw = '\uFEFF# Ação\r\n\r\ntexto\n<!-- oculto -->\rZ\uFEFF\n'
    const source = new Source(raw)
    assert.equal(source.value, '# Ação\n\ntexto\n<!-- oculto -->\nZ\uFEFF\n')
    assert.equal(source.raw, raw)
    source.update(source.value.replace('texto', 'Cafe\u0301 🧑🏽‍🚀'))
    assert.equal(source.raw, raw.replace('texto', 'Cafe\u0301 🧑🏽‍🚀'))
})

test('pasting across several lines preserves surrounding separators and uses the prevailing style', () => {
    const source = new Source('a\nb\r\nc\r\nd\r\n')
    source.update('a\nbeta\ngama\ndelta\nd\n')
    assert.equal(source.raw, 'a\nbeta\r\ngama\r\ndelta\r\nd\r\n')
    source.update('a\nb\nc\nd\n')
    assert.equal(source.raw, 'a\nb\r\nc\r\nd\r\n')
})

test('beforeinput resolves which of two identical newlines was removed', () => {
    for (const [hint, raw] of [
        [{start: 2, end: 2, inputType: 'deleteContentBackward'}, 'a\nb'],
        [{start: 2, end: 2, inputType: 'deleteContentForward'}, 'a\r\nb'],
        [{start: 1, end: 2}, 'a\nb'],
        [{start: 2, end: 3}, 'a\r\nb']
    ]) {
        const source = new Source('a\r\n\nb')
        source.update('a\nb', hint)
        assert.equal(source.raw, raw)
    }
})

test('adding a line next to an existing one keeps its predecessor and successor intact', () => {
    const source = new Source('a\r\nb\nc\n')
    source.update('a\n\nb\nc\n', {start: 1, end: 1})
    assert.equal(source.raw, 'a\n\r\nb\nc\n')
})

test('stale keyboard hints do not change unrelated separators', () => {
    const source = new Source('a\r\nb\nc\n')
    source.update('a\nbc\n', {start: 0, end: 0})
    assert.equal(source.raw, 'a\r\nbc\n')
})

test('bringing CR and LF together cannot collapse two lines into one', () => {
    const source = new Source('a\rb\nc')
    source.update('a\n\nc')
    assert.equal(new Source(source.raw).value, source.value)
})

// `|` marks a collapsed caret or final endpoint. `^` marks a selection start.
function check(command, before, expected) {
    const value = before.replace(/[|^]/g, '')
    const marked = before.includes('^')
    const start = marked ? before.indexOf('^') : before.indexOf('|')
    const end = before.indexOf('|') - Number(marked)
    const result = format(value, start, end, command)
    assert.ok(result)
    const {text, anchor, focus} = result
    const next = value.slice(0, result.start) + text + value.slice(result.end)
    const withEnd = next.slice(0, focus) + '|' + next.slice(focus)
    assert.equal(anchor === focus ? withEnd : withEnd.slice(0, anchor) + '^' + withEnd.slice(anchor), expected)
}

test('inline formatting works twice and never splits an emoji or accent', () => {
    check('bold', '^Nota|', '**^Nota|**')
    check('bold', '**^Nota|**', '^Nota|')
    check('italic', '**^Nota|**', '***^Nota|***')
    check('italic', '***^Nota|***', '**^Nota|**')
    check('wiki', '|', '[[|]]')
    check('wiki', 'uma ^casa azul|', 'uma [[^casa azul|]]')
    check('code', '^a + b|', '`^a + b|`')
    check('code', '👩|🏾‍💻', '👩🏾‍💻`|`')
    check('bold', 'Cafe^\u0301|', 'Caf**^e\u0301|**')
    check('bold', '^👩|🏾‍💻', '**^👩🏾‍💻|**')
})

test('line commands keep indentation, trailing text and the selection', () => {
    check('heading', 'algo\na|b', 'algo\n# a|b')
    check('heading', '# a|b', 'a|b')
    check('heading', '#tag|', '# #tag|')
    check('heading', '^a\n\n# b|', '# ^a\n\n# b|')
    check('heading', '^# a\n\n# b|', '^a\n\nb|')
    check('quote', '  a|b', '  > a|b')
    check('quote', '> cita|ção', 'cita|ção')
    check('bullet', '^um\ndois|\ntrês', '- ^um\n- dois|\ntrês')
    check('bullet', '^um\n|dois', '- ^um\n|dois')
    check('bullet', '- item|', 'item|')
    check('task', '|', '- [ ] |')
    check('task', '- |Comprar pão', '- [ ] |Comprar pão')
    check('task', '> - [ ] pão|', '> - [x] pão|')
    check('task', '1) [X] pão|', '1) [ ] pão|')
})

test('Enter continues a list, resets tasks and exits an empty item', () => {
    check('continue', '> - [x] fazer|', '> - [x] fazer\n> - [ ] |')
    check('continue', '  9. um| dois', '  9. um\n  10. |dois')
    check('continue', '3) um|', '3) um\n4) |')
    check('continue', '> a|', '> a\n> |')
    check('continue', '* x|', '* x\n* |')
    check('continue', '- a\n- [ ] |', '- a\n|')
    check('continue', '> - |', '> |')
    check('continue', '> > |', '> |')
    assert.equal(format('- - -', 5, 5, 'continue'), null)
    assert.equal(format('texto', 3, 3, 'continue'), null)
    assert.equal(format('- a', 0, 0, 'continue'), null)
    assert.equal(format('abc', 1, 2, 'unknown'), null)
})
