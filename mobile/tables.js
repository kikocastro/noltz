// Tables in the reader. Column widths stay in memory and never reach the note.
const NARROW = 48, WIDE = 560

export const clamp = width => Math.ceil(Math.max(NARROW, Math.min(WIDE, width)))

export function renderTable(header, rule, body, { cell, saved, save }) {
    const grid = document.createElement('div')
    grid.className = 'grid'
    const table = document.createElement('table')
    const columns = Math.max(header.row.cells.length, ...body.map(b => b.row.cells.length))
    const cols = document.createElement('colgroup')
    for (let c = 0; c < columns; c++) cols.append(document.createElement('col'))
    table.append(cols)
    const add = ({ row, line }, tag) => {
        const tr = document.createElement('tr')
        // Rows that no line of the note holds have none.
        if (line !== undefined) tr.dataset.line = line
        for (let c = 0; c < columns; c++) {
            const td = document.createElement(tag)
            const how = rule.marker[c]
            if (how === 'c') td.className = 'center'
            if (how === 'r') td.className = 'end'
            const content = document.createElement('div')
            content.append(...cell(row.cells[c] || []))
            td.append(content)
            tr.append(td)
        }
        table.append(tr)
        return tr
    }
    const head = add(header, 'th')
    for (const b of body) add(b, 'td')
    const key = header.row.cells.map(runs => runs.map(r => r.text).join('')).join('\n')

    let widths = null
    const apply = next => {
        widths = next
        table.classList.toggle('sized', Boolean(next))
        table.style.width = next ? next.reduce((sum, w) => sum + w, 0) + 'px' : ''
        cols.childNodes.forEach((col, c) => { col.style.width = next ? next[c] + 'px' : '' })
    }
    const measured = () => [...head.children].map(th => clamp(th.getBoundingClientRect().width))
    const set = (c, width) => {
        const next = widths ? [...widths] : measured()
        next[c] = clamp(width)
        apply(next)
    }
    const fit = c => {
        table.classList.add('measure')
        const wanted = Math.max(...[...table.querySelectorAll('tr')].map(tr => {
            const td = tr.children[c]
            const style = getComputedStyle(td)
            return td.firstChild.getBoundingClientRect().width +
                parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 1
        }))
        table.classList.remove('measure')
        set(c, wanted)
        save(key, widths)
    }

    for (const [c, th] of [...head.children].entries()) {
        const grip = document.createElement('span')
        grip.className = 'grip'
        grip.tabIndex = 0
        grip.setAttribute('role', 'separator')
        grip.setAttribute('aria-orientation', 'vertical')
        grip.setAttribute('aria-label', `Resize column ${c + 1}`)
        let from, before, moved, tapped = 0
        grip.onpointerdown = event => {
            event.preventDefault()
            grip.setPointerCapture(event.pointerId)
            before = widths
            from = { x: event.clientX, width: th.getBoundingClientRect().width }
            moved = false
        }
        grip.onpointermove = event => {
            if (!from) return
            const by = event.clientX - from.x
            if (!moved && Math.abs(by) < 4) return
            moved = true
            set(c, from.width + by)
        }
        grip.onpointerup = event => {
            if (!from) return
            from = null
            if (moved) return save(key, widths)
            if (event.timeStamp - tapped < 400) fit(c)
            tapped = event.timeStamp
        }
        grip.onpointercancel = () => {
            if (from) apply(before)
            from = null
        }
        grip.onkeydown = event => {
            const step = { ArrowLeft: -16, ArrowRight: 16 }[event.key]
            if (step) { set(c, th.getBoundingClientRect().width + step); save(key, widths) }
            else if (event.key === 'Enter') fit(c)
            else if (event.key === 'Escape') { apply(null); save(key, null) }
            else return
            event.preventDefault()
        }
        th.append(grip)
    }
    const kept = saved(key)
    if (kept?.length === columns) apply(kept)
    grid.append(table)
    return grid
}
