import { renderTable } from './tables.js'

export function element(tag, text = '', className = '') {
    const node = document.createElement(tag)
    node.textContent = text
    if (className) node.className = className
    return node
}

// Source strings only become textContent. Links are inert until the host resolves
// a tap. Markdown cannot supply HTML, URLs for images, styles or event handlers.
export function renderRows(article, rows, { link, tick, widths }) {
    const page = document.createDocumentFragment()
    const headings = []
    const inline = runs => runs.map(run => {
        const node = element(run.target && link ? 'a' : 'span', run.text, run.style)
        if (run.target && link) {
            node.href = '#'
            node.onclick = event => {
                event.preventDefault()
                link(run.target)
            }
        }
        return node
    })
    for (let line = 0; line < rows.length; line++) {
        const row = rows[line]
        if (row.cells?.length && rows[line + 1]?.kind === 'trule') {
            const top = line
            const body = []
            for (line += 2; rows[line]?.kind === 'table' && rows[line].cells?.length; line++) {
                body.push({ row: rows[line], line })
            }
            line--
            page.append(renderTable({ row, line: top }, rows[top + 1], body, { cell: inline, ...widths }))
            continue
        }
        const heading = /^h[1-6]$/.test(row.kind)
        const block = element(heading ? row.kind : 'div', '', row.kind)
        const content = element('span')
        if (['task', 'ordered', 'bullet'].includes(row.kind)) {
            block.style.paddingInlineStart = Math.min(row.indent, 12) * .55 + 'em'
        }
        if (row.kind === 'task') {
            const box = element('button')
            const done = row.marker.toLowerCase() === 'x'
            box.setAttribute('role', 'checkbox')
            box.setAttribute('aria-checked', String(done))
            box.setAttribute('aria-label', row.runs.map(r => r.text).join('') || 'Task')
            box.disabled = !tick || ![' ', 'x'].includes(row.marker)
            if (!box.disabled) box.onclick = () => tick(line)
            if (done) content.className = 'done'
            block.append(box)
        } else if (row.kind === 'ordered' || row.kind === 'bullet') {
            block.append(element('span', row.marker || '•', 'marker'))
        }
        content.append(...inline(row.runs))
        block.dataset.line = line
        if (heading) headings.push({ line, text: content.textContent })
        block.append(content)
        page.append(block)
    }
    article.replaceChildren(page)
    return headings
}
