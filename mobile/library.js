import { titleOf, folderOf } from './notebook.js'
import { element } from './reader.js'
import { icon } from './icons.js'
import { $, choose, toast } from './controls.js'

const alphabet = new Intl.Collator('en')
const date = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })
const time = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' })
function when(ms) {
    if (!ms) return ''
    const d = new Date(ms)
    return (d.toDateString() === new Date().toDateString() ? time : date).format(d)
}

const parentOf = folder => folderOf(folder.slice(0, -1))
const nameOf = folder => folder.slice(0, -1).split('/').pop()
// Segment by segment, so a folder's children stay right under it.
function byTree(a, b) {
    const x = a.split('/'), y = b.split('/')
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
        const order = alphabet.compare(x[i], y[i])
        if (order) return order
    }
    return x.length - y.length
}

export class Library {
    // By name, one folder at a time. Otherwise everything below it, newest first.
    #byName = true
    #scrolls = new Map()
    #scroll = 0
    #ticket = 0
    #limit = 80
    #timer
    #open
    #actions
    #folderActions
    folder = ''

    constructor(open, actions, folderActions) {
        this.#open = open
        this.#actions = actions
        this.#folderActions = folderActions
        $('query').oninput = () => {
            this.#ticket++
            clearTimeout(this.#timer)
            this.#timer = setTimeout(() => this.draw(), 120)
        }
        $('byName').onclick = () => this.#view(true)
        $('recent').onclick = () => this.#view(false)
        $('where').onclick = () => this.#jump()
    }

    show(book, reset) {
        this.book = book
        const info = book.info
        this.paths = new Map(book.notes.map(n => [n.path, n]))
        // Every folder with a note below it, and how many.
        this.folders = new Map()
        for (const n of book.notes) {
            for (let folder = folderOf(n.path); folder; folder = parentOf(folder)) {
                this.folders.set(folder, (this.folders.get(folder) || 0) + 1)
            }
        }
        if (reset) {
            this.folder = ''
            this.#byName = this.folders.size > 0
            this.#limit = 80
            this.#scrolls.clear()
            this.#scroll = 0
            $('query').value = ''
            $('library').scrollTop = 0
        }
        while (this.folder && !this.folders.has(this.folder)) this.folder = parentOf(this.folder)
        $('workspace').textContent = info.name
        $('warning').textContent = info.warning || ''
        $('warning').hidden = !info.warning
        $('progress').textContent = ''
        $('empty').hidden = !!book.notes.length || !!info.unavailable
        $('finder').hidden = !book.notes.length
        $('add').hidden = !book.notes.length || !!info.unavailable
        this.draw()
        book.index((count, missed) => {
            if (this.book !== book) return
            $('progress').textContent = count < book.notes.length ? 'Indexing ' + count + ' of ' + book.notes.length
                : missed ? `Partial results. Could not index ${missed} ${missed === 1 ? 'file' : 'files'}.` : ''
            if (!$('home').hidden) this.draw()
        }).catch(() => {
            if (this.book === book) $('progress').textContent = 'Index unavailable. Refresh the folder.'
        })
    }

    // A hidden list forgets where it was.
    remember() { this.#scroll = $('library').scrollTop }
    restore() { $('library').scrollTop = this.#scroll }

    go(folder, scroll = 0) {
        this.#scrolls.set(this.folder, $('library').scrollTop)
        this.folder = folder
        this.#limit = 80
        $('query').value = ''
        this.draw()
        $('library').scrollTop = scroll
    }

    open(folder) {
        this.#byName = this.folders.size > 0
        this.go(folder)
    }

    up() {
        const parent = parentOf(this.folder)
        this.go(parent, this.#scrolls.get(parent))
    }

    #view(byName) {
        this.#byName = byName
        this.#limit = 80
        this.draw()
    }

    async #jump() {
        const label = (folder, text) => folder === this.folder ? text + '  ✓' : text
        const picked = await choose('Go to folder', this.book.info.name, [
            ['', label('', 'All notes')],
            ...[...this.folders.keys()].sort(byTree).map(f =>
                [f, label(f, '\u2003'.repeat(f.split('/').length - 2) + nameOf(f))]),
        ])
        if (picked !== null) this.go(picked)
    }

    #heading() {
        $('where').firstElementChild.textContent = this.folder ? nameOf(this.folder) : 'Notes'
        $('where').disabled = !this.folders.size
        const crumbs = $('crumbs')
        crumbs.hidden = !this.folder
        const path = []
        for (let folder = this.folder; folder; folder = parentOf(folder)) path.unshift(folder)
        crumbs.replaceChildren(...['', ...path].flatMap((folder, i) => {
            const button = element('button', folder ? nameOf(folder) : this.book.info.name)
            button.disabled = folder === this.folder
            button.onclick = () => this.go(folder, this.#scrolls.get(folder))
            return i ? [icon('chevron'), button] : [button]
        }))
        crumbs.scrollLeft = crumbs.scrollWidth
    }

    #folderRow(folder) {
        const row = element('button', '', 'folder')
        row.append(icon('folder'), element('b', nameOf(folder)),
            element('span', String(this.folders.get(folder))), icon('chevron'))
        row.onclick = () => this.go(folder)
        const more = element('button', '', 'more')
        more.setAttribute('aria-label', 'Actions for folder ' + nameOf(folder))
        more.append(icon('more'))
        more.onclick = () => this.#folderActions(folder)
        const line = element('div', '', 'row')
        line.append(row, more)
        return line
    }

    async draw() {
        const ticket = ++this.#ticket
        const book = this.book
        const query = $('query').value.trim()
        this.#heading()
        $('byName').textContent = this.folders.size ? 'Folders' : 'A to Z'
        $('byName').setAttribute('aria-pressed', this.#byName)
        $('recent').setAttribute('aria-pressed', !this.#byName)
        $('views').hidden = !!query
        const list = $('entries')
        const inside = book.notes.filter(n => n.path.startsWith(this.folder))
        $('total').textContent = inside.length || ''
        if (!book.notes.length) return list.replaceChildren()
        let hits
        let notes = inside
        let folders = []
        if (query) {
            try {
                hits = await book.catalog.call('search', query, this.folder)
            } catch {
                if (ticket === this.#ticket) toast('Search failed. Refresh the folder.')
                return
            }
        } else {
            if (this.#byName) {
                notes = inside.filter(n => folderOf(n.path) === this.folder)
                    .sort((a, b) => alphabet.compare(titleOf(a.path), titleOf(b.path)))
                folders = [...this.folders.keys()].filter(f => parentOf(f) === this.folder).sort(byTree)
            }
            hits = notes.slice(0, this.#limit)
        }
        if (ticket !== this.#ticket) return
        const rows = document.createDocumentFragment()
        for (const folder of folders) rows.append(this.#folderRow(folder))
        for (const hit of hits) {
            const note = this.paths.get(hit.path)
            if (!note) continue
            const entry = element('button', '', 'entry')
            entry.append(element('b', titleOf(note.path)), element('time', when(note.modified)))
            const preview = hit.excerpt || note.preview
            if (preview) entry.append(element('span', preview))
            // Below the current folder only. The heading already names the rest.
            const path = folderOf(note.path).slice(this.folder.length, -1)
            if (path) entry.append(element('span', path, 'path'))
            entry.onclick = () => this.#open(note.path, hit.line, query ? note.version : null)
            const more = element('button', '', 'more')
            more.setAttribute('aria-label', 'Actions for ' + titleOf(note.path))
            more.append(icon('more'))
            more.onclick = () => this.#actions(note.path)
            const row = element('div', '', 'row')
            row.append(entry, more)
            rows.append(row)
        }
        if (!hits.length && !folders.length) rows.append(element('p', 'No notes found.', 'muted'))
        if (query && this.folder) {
            const all = element('button', 'Search all folders', 'link')
            all.onclick = () => { this.folder = ''; this.draw() }
            rows.append(all)
        }
        if (!query && hits.length < notes.length) {
            const more = element('button', 'Show more', 'link')
            more.onclick = () => { this.#limit += 80; this.draw() }
            rows.append(more)
        }
        if (query && hits.length === 100) rows.append(element('p', 'Showing up to 100 results.', 'muted'))
        list.replaceChildren(rows)
    }
}
