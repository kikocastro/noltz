import { renderTable } from './tables.js'
import { renderQuery } from './queries.js'

export function element(tag, text = '', className = '') {
    const node = document.createElement(tag)
    node.textContent = text
    if (className) node.className = className
    return node
}

// Source strings only become textContent. Links are inert until the host resolves
// a tap. Markdown cannot supply HTML, URLs for images, styles or event handlers.
function button(text, label, act, className = '') {
    const node = element('button', text, className)
    node.setAttribute('aria-label', label)
    node.onclick = act
    return node
}

// Names and values, folded or open as the reader left them. With `change`, a tap on a name or a
// value edits it; a link in a value is still followed.
function renderProps(row, { inline, toggle, fold, change }) {
    const props = element('details', '', 'props')
    props.open = fold?.open ?? true
    props.ontoggle = () => fold?.save(props.open)
    props.dataset.line = 0
    props.dataset.end = row.end
    props.append(element('summary', 'Properties'))
    for (const field of row.fields) {
        const prop = element('div', '', `prop ${field.kind}`)
        prop.dataset.line = field.line
        const value = element('div', '', 'prop-value')
        if (field.kind === 'check') {
            const box = element('button')
            box.setAttribute('role', 'checkbox')
            box.setAttribute('aria-checked', String(field.on))
            box.setAttribute('aria-label', field.name)
            box.disabled = !toggle
            if (toggle) box.onclick = () => toggle(field.line)
            value.append(box)
        } else if (field.kind === 'list') {
            // Empty items don't show, but still count.
            let shown = 0
            field.items?.forEach((text, item) => {
                if (!text) return
                const chip = element('span', '', 'chip')
                chip.append(...inline([field.values[shown++]]))
                if (change) {
                    chip.onclick = () => change.set(field, item)
                    chip.append(button('×', `Remove ${text}`, event => {
                        event.stopPropagation()
                        change.remove(field, item)
                    }, 'drop'))
                }
                value.append(chip)
            })
            if (change) value.append(button('+', `Add to ${field.name}`, () => change.add(field), 'add'))
        } else {
            value.append(...inline(field.values))
        }
        const editable = change && field.name && !['check', 'list', 'raw'].includes(field.kind)
        if (editable) value.onclick = () => change.set(field, 0)
        if (editable) {
            prop.append(button(field.name, `Edit ${field.name}`, () => change.set(field, 0), 'prop-name'))
        } else if (field.name) {
            prop.append(element('div', field.name, 'prop-name'))
        }
        prop.append(value)
        props.append(prop)
    }
    if (change) props.append(button('+ Add property', 'Add property', () => change.create(), 'new-prop'))
    return props
}

// A run with a `path` leads to that very note. Any other target is resolved as a link.
export const inlineWith = link => runs => runs.map(run => {
    const leads = link && (run.path || run.target)
    const node = element(leads ? 'a' : 'span', run.text, run.style ?? '')
    if (leads) {
        node.href = '#'
        node.onclick = event => {
            event.preventDefault()
            event.stopPropagation()
            link(run.target, run.path)
        }
    }
    return node
})

export function renderRows(article, rows, { link, tick, toggle, fold, change, widths, waiting }) {
    const page = document.createDocumentFragment()
    const headings = []
    const inline = inlineWith(link)
    for (let line = 0; line < rows.length; line++) {
        const row = rows[line]
        if (row.kind === 'hidden') continue
        if (row.query) {
            page.append(renderQuery(row.query, { cell: inline, waiting, ...widths }))
            // The closing fence, if there is one.
            line = row.query.end
            continue
        }
        if (row.kind === 'props') {
            page.append(renderProps(row, { inline, toggle, fold, change }))
            continue
        }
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
