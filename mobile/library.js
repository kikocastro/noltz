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

export class Library {
    #alphabetical = false
    #ticket = 0
    #limit = 80
    #timer
    #open
    #actions
    folder = ''

    constructor(open, actions) {
        this.#open = open
        this.#actions = actions
        $('query').oninput = () => {
            this.#ticket++
            clearTimeout(this.#timer)
            this.#timer = setTimeout(() => this.draw(), 120)
        }
        $('sort').onclick = () => {
            this.#alphabetical = !this.#alphabetical
            $('sort').lastChild.textContent = this.#alphabetical ? 'A to Z' : 'Recent'
            this.draw()
        }
        $('scope').onclick = () => this.#scope()
    }

    show(book, reset) {
        this.book = book
        const info = book.info
        this.paths = new Map(book.notes.map(n => [n.path, n]))
        if (reset) {
            this.folder = ''
            this.#limit = 80
            $('query').value = ''
            $('library').scrollTop = 0
        }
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

    async #scope() {
        const folders = new Set()
        for (const n of this.book.notes) {
            let path = folderOf(n.path)
            while (path) {
                folders.add(path)
                path = folderOf(path.slice(0, -1))
            }
        }
        const selected = await choose('Search in', this.book.info.name, [
            ['', 'All folders'], ...[...folders].sort(alphabet.compare).map(f => [f, f.slice(0, -1)])
        ])
        if (selected !== null) {
            this.folder = selected
            this.#limit = 80
            this.draw()
        }
    }

    async draw() {
        const ticket = ++this.#ticket
        const book = this.book
        const query = $('query').value.trim()
        $('scope').lastChild.textContent = this.folder.slice(0, -1) || 'All folders'
        $('sort').hidden = !!query
        const list = $('entries')
        const notes = book.notes.filter(n => n.path.startsWith(this.folder))
        $('total').textContent = notes.length || ''
        if (!book.notes.length) return list.replaceChildren()
        let hits
        if (query) {
            try {
                hits = await book.catalog.call('search', query, this.folder)
            } catch {
                if (ticket === this.#ticket) toast('Search failed. Refresh the folder.')
                return
            }
        } else {
            if (this.#alphabetical) notes.sort((a, b) => alphabet.compare(titleOf(a.path), titleOf(b.path)))
            hits = notes.slice(0, this.#limit)
        }
        if (ticket !== this.#ticket) return
        const rows = document.createDocumentFragment()
        for (const hit of hits) {
            const note = this.paths.get(hit.path)
            if (!note) continue
            const entry = element('button', '', 'entry')
            entry.append(element('b', titleOf(note.path)), element('time', when(note.modified)))
            const preview = hit.excerpt || note.preview
            if (preview) entry.append(element('span', preview))
            const path = folderOf(note.path).slice(0, -1)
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
        if (!hits.length) rows.append(element('p', 'No notes found.', 'muted'))
        if (!query && hits.length < notes.length) {
            const more = element('button', 'Show more', 'link')
            more.onclick = () => { this.#limit += 80; this.draw() }
            rows.append(more)
        }
        if (query && hits.length === 100) rows.append(element('p', 'Showing up to 100 results.', 'muted'))
        list.replaceChildren(rows)
    }
}
