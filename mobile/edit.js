// The textarea works in UTF-16 offsets and always returns LF. Keep the disk
// spelling of each separator outside that control, including the final one.
export class Source {
    #bom
    #value
    #eol
    #mixed
    #original

    constructor(raw) {
        this.#bom = raw.startsWith('\uFEFF') ? '\uFEFF' : ''
        this.#value = raw.slice(this.#bom.length).replace(/\r\n?/g, '\n')
        if (!raw.includes('\r')) {
            this.#eol = '\n'
            return
        }
        const endings = raw.match(/\r\n?|\n/g) ?? []
        const counts = new Map([['\n', 0], ['\r\n', 0], ['\r', 0]])
        for (const eol of endings) counts.set(eol, counts.get(eol) + 1)
        this.#eol = [...counts].sort((a, b) => b[1] - a[1])[0][0]
        if (counts.get(this.#eol) !== endings.length) {
            this.#mixed = endings
            this.#original = {value: this.#value, endings}
        }
    }

    get value() { return this.#value }

    get raw() {
        if (!this.#mixed && this.#eol === '\n') return this.#bom + this.#value
        if (!this.#mixed) return this.#bom + this.#value.replaceAll('\n', this.#eol)
        let i = 0
        return this.#bom + this.#value.replace(/\n/g, (_, at) => {
            const eol = this.#mixed[i++]
            // Two adjacent lines must survive if an edit puts a bare CR before LF.
            if (eol === '\n' && this.#value[at - 1] === '\n' && this.#mixed[i - 2] === '\r') return '\r\n'
            return eol
        })
    }

    // Capture {start, end, inputType} in beforeinput when possible. IMEs
    // occasionally replace a different range, so hints are never authoritative.
    update(next, hint) {
        if (this.#mixed) {
            if (next === this.#original.value) this.#mixed = this.#original.endings
            else this.#adjust(next, hint)
        }
        this.#value = next
    }

    #adjust(next, hint) {
        const {start, end} = replaced(this.#value, next, hint)
        const added = lines(next.slice(start, end + next.length - this.#value.length))
        const removed = lines(this.#value.slice(start, end))
        if (added === removed) return
        const first = lines(this.#value.slice(0, start))
        this.#mixed = this.#mixed.slice(0, first + Math.min(added, removed))
            .concat(Array(Math.max(0, added - removed)).fill(this.#eol), this.#mixed.slice(first + removed))
    }
}

function lines(text) {
    return text.match(/\n/g)?.length ?? 0
}

function replaced(old, next, hint) {
    const delta = next.length - old.length
    if (hint) {
        let {start, end, inputType} = hint
        if (start === end && delta < 0) {
            if (inputType?.endsWith('Backward')) start += delta
            else end -= delta
        }
        if (start >= 0 && end <= old.length && end + delta >= start &&
            old.slice(0, start) === next.slice(0, start) && old.slice(end) === next.slice(end + delta)) {
            return {start, end}
        }
    }
    let start = 0
    let end = old.length
    while (start < Math.min(old.length, next.length) && old[start] === next[start]) start++
    while (end > start && end + delta > start && old[end - 1] === next[end + delta - 1]) end--
    return {start, end}
}

const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'})
const pairs = new Map([
    ['bold', ['**', '**']], ['italic', ['*', '*']], ['wiki', ['[[', ']]']], ['code', ['`', '`']]
])

// Return one replacement and the selection after it. The host can apply this
// through the browser's own edit transaction, keeping IME and undo behavior.
export function format(value, start, end, command) {
    if (command === 'continue' && start !== end) return null
    const first = start === 0 ? 0 : value.lastIndexOf('\n', start - 1) + 1
    const nl = value.indexOf('\n', end)
    const last = end > start && value[end - 1] === '\n' ? end - 1 : nl < 0 ? value.length : nl

    // Segment only the affected lines, even in a long note.
    const block = value.slice(first, last)
    const segments = graphemes.segment(block)
    const right = segments.containing(end - first - 1)
    if (right) {
        const boundary = first + right.index + right.segment.length
        if (start === end) start = boundary
        end = boundary
    }
    const left = segments.containing(start - first)
    if (left) start = first + left.index
    if (pairs.has(command)) return wrap(value, start, end, ...pairs.get(command))
    if (command === 'continue') return continuation(block, first, start)
    if (!['task', 'bullet', 'quote', 'heading'].includes(command)) return null
    const lines = block.split('\n')
    const edits = lines.map(line => line.trim() || lines.length === 1 ? prefix(line, command) : null)
    // A partly formatted selection should acquire one consistent style.
    const addStyle = edits.some(edit => edit?.[2])

    let anchor = start
    let focus = end
    let at = first
    const text = lines.map((line, i) => {
        const base = at
        at += line.length + 1
        if (!edits[i] || (addStyle && !edits[i][2])) return line
        const [offset, cut, add] = edits[i]
        const from = base + offset
        const shift = pos => pos < from ? 0 : add.length - Math.min(pos - from, cut)
        anchor += shift(start)
        focus += shift(end)
        return line.slice(0, offset) + add + line.slice(offset + cut)
    }).join('\n')
    return {start: first, end: last, text, anchor, focus}
}

function wrap(value, start, end, left, right) {
    const n = left.length
    function wrapped(a, b) {
        if (a < 0 || b > value.length || b - a < n * 2) return false
        if (!value.startsWith(left, a) || !value.endsWith(right, b)) return false
        // A bold run is not an italic marker.
        if (left !== '*') return true
        const run = value[a - 1] === '*' ? (value[a - 2] === '*' ? a - 2 : a - 1) : a
        return !value.startsWith('**', run) || value.startsWith('***', run)
    }
    if (wrapped(start - n, end + n)) {
        return {start: start - n, end: end + n, text: value.slice(start, end), anchor: start - n, focus: end - n}
    }
    if (wrapped(start, end)) {
        return {start, end, text: value.slice(start + n, end - n), anchor: start, focus: end - 2 * n}
    }
    return {start, end, text: left + value.slice(start, end) + right, anchor: start + n, focus: end + n}
}

// Only the prefix at the caret is touched. Rendering and link parsing use core.
const lead = /^([ \t]*(?:>[ \t]*)*)(?:(#{1,6})[ \t]+|([-+*]|\d{1,9}[.)])[ \t]+(?:\[(.)\](?:[ \t]+|$))?)?/u

function prefix(line, command) {
    const [full, indent, heading, list, status] = lead.exec(line)
    const at = indent.length
    const cut = full.length - at
    if (command === 'quote') {
        const quote = indent.lastIndexOf('>')
        return quote < 0 ? [at, 0, '> '] : [quote, at - quote, '']
    }
    if (command === 'heading') return [at, cut, heading === '#' ? '' : '# ']
    if (command === 'bullet') return [at, cut, list && !status ? '' : '- ']
    if (status) return [full.indexOf('[') + 1, status.length, status === ' ' ? 'x' : ' ']
    if (list) return [full.length, 0, '[ ] ']
    return [at, cut, '- [ ] ']
}

function continuation(line, first, caret) {
    const [full, indent, heading, list, task] = lead.exec(line)
    const quote = indent.lastIndexOf('>')
    const col = caret - first
    if (heading || (!list && quote < 0) || col < full.length) return null
    if (/^[ \t]*([-*])(?:[ \t]*\1){2,}[ \t]*$/.test(line)) return null
    if (/^[ \t]*$/.test(line.slice(full.length))) {
        const start = first + (list ? indent.length : quote)
        return {start, end: first + line.length, text: '', anchor: start, focus: start}
    }
    const marker = list?.replace(/^\d+/, number => String(Number(number) + 1))
    const text = '\n' + indent + (marker ? marker + ' ' : '') + (task ? '[ ] ' : '')
    const anchor = caret + text.length
    const end = line[col] === ' ' ? caret + 1 : caret
    return {start: caret, end, text, anchor, focus: anchor}
}
