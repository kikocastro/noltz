import { element } from './reader.js'
import { renderTable } from './tables.js'

// Marks the first row of each `dataview` block with its text and where it ends.
export function findQueries(rows) {
    const found = []
    for (let line = 0; line < rows.length; line++) {
        const row = rows[line]
        if (row.kind !== 'fence' || !row.marker) continue
        let end = line + 1
        while (rows[end]?.kind === 'code') end++
        if (row.marker.toLowerCase() === 'dataview') {
            row.query = { text: rows.slice(line + 1, end).map(r => r.runs.map(run => run.text).join('')).join('\n'), line, end }
            found.push(row.query)
        }
        line = end
    }
    return found
}

// Dates and sizes go along once, then one call answers each query.
export async function askAll(book, queries) {
    await book.catalog.call('stamp', JSON.stringify(book.stamps()))
    const now = String(Date.now() - new Date().getTimezoneOffset() * 60000)
    return Promise.all(queries.map(q => book.catalog.call('query', q.text, now)))
}

const CREATED = 'Android doesn’t say when a file was created. These dates are the note’s own “created” property, ' +
    'or else its earliest change that Noltz has seen.'

// Without an answer yet, `waiting` shows. What can't be answered keeps its text, so nothing is hidden.
export function renderQuery({ text, line, end, answer, missed, explain }, { cell, waiting, ...widths }) {
    const block = element('div', '', 'query')
    block.dataset.line = line
    block.dataset.end = end
    const say = (words, name = 'hint') => block.append(element('p', words, name))
    if (!answer) {
        say(waiting)
        return block
    }
    if (answer.problem) {
        say(answer.problem, 'problem')
        block.append(element('div', text, 'code'))
        return block
    }
    const runs = parts => parts.map(part => ({ text: part.text, path: part.path, target: part.target }))
    if (answer.list) {
        for (const row of answer.rows) {
            const item = element('div', '', 'bullet')
            const content = element('span')
            row.forEach((parts, i) => content.append(...i ? [': '] : [], ...cell(runs(parts))))
            item.append(element('span', '•', 'marker'), content)
            block.append(item)
        }
    } else if (answer.heads.length) {
        const header = { row: { cells: answer.heads.map(name => [{ text: name }]) } }
        const body = answer.rows.map(row => ({ row: { cells: row.map(runs) } }))
        const grid = renderTable(header, { marker: '' }, body, { cell, ...widths })
        grid.querySelector('th > div').append(element('span', String(answer.total), 'count'))
        block.append(grid)
    }
    if (!answer.total) say('No results.')
    if (answer.rows.length < answer.total) say(`Showing ${answer.rows.length} of ${answer.total}.`)
    if (missed) say(`${missed} ${missed === 1 ? 'note' : 'notes'} could not be read, so this can be incomplete.`)
    if (explain) say(CREATED)
    return block
}
