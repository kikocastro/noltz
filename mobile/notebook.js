import { Source } from './edit.js'
import { Catalog } from './catalog.js'

export const titleOf = path => path.split('/').pop().replace(/\.md$/i, '')
export const folderOf = path => path.slice(0, path.lastIndexOf('/') + 1)

export function pathFor(title, folder = '') {
    const name = title.trim().replace(/\.md$/i, '').trim()
    if (!name || name.startsWith('.') || /[\\/\u0000-\u001f]/.test(name)) {
        throw new Error('Enter a title without slashes or a leading dot.')
    }
    return folder + name + '.md'
}

// Whether a fresh listing would change anything on screen.
export function sameListing(a, b) {
    const keys = ['workspace', 'name', 'warning', 'unavailable', 'editInPlace']
    if (keys.some(k => a[k] !== b[k]) || a.notes.length !== b.notes.length) return false
    const known = new Map(a.notes.map(n => [n.path, n]))
    return b.notes.every(n => known.get(n.path)?.size === n.size && known.get(n.path)?.modified === n.modified)
}

// Bytes of text the search index holds. It uses about three times as much memory.
const INDEX_BYTES = 128 * 1024 * 1024

// Each listing owns an index. Read at most one file ahead of user actions.
// A late read can only address the old worker, never its replacement.
export class Notebook {
    #host
    #closed = false
    // `previous` is the index this one replaces. Unchanged files are not read again.
    constructor(host, listing, makeIndex = notes => new Catalog(notes), previous) {
        this.cache = previous?.info.workspace === listing.workspace ? previous.cache : new Map()
        this.#host = host
        this.info = listing
        this.notes = [...listing.notes].sort((a, b) => b.modified - a.modified)
        this.catalog = makeIndex(this.notes)
    }
    request(op, args = {}) {
        if (this.#closed) throw new Error('The active folder changed.')
        return this.#host.request(op, { ...args, workspace: this.info.workspace })
    }
    async index(update) {
        await this.catalog.ready
        let budget = INDEX_BYTES
        let missed = 0
        let last = 0
        for (const [i, note] of this.notes.entries()) {
            if (this.#closed) return
            if (note.size > budget || budget <= 0) { missed++; continue }
            let known = this.cache.get(note.path)
            if (known?.size !== note.size || known.modified !== note.modified) known = null
            if (!known) {
                let data
                try {
                    data = await this.request('read', { path: note.path })
                } catch {
                    missed++
                    continue
                }
                if (this.#closed) return
                const length = new TextEncoder().encode(data.text).length
                known = { size: note.size, modified: note.modified, version: data.version,
                    value: new Source(data.text).value, length }
            }
            if (known.length > budget) { missed++; continue }
            budget -= known.length
            if (!await this.catalog.call('supply', note.path, known.value)) { missed++; continue }
            if (this.#closed) return
            if (known.preview === undefined) {
                const head = known.value.slice(0, 2048).replace(/[\uD800-\uDBFF]$/, '')
                const excerpt = await this.catalog.call('excerpt', head)
                known.preview = excerpt.slice(0, 220).trim().replace(/\s+/g, ' ')
                if (this.#closed) return
            }
            this.cache.set(note.path, known)
            note.version = known.version
            note.preview = known.preview
            if (performance.now() - last > 350) {
                update(i + 1, missed)
                last = performance.now()
            }
        }
        if (!this.#closed) update(this.notes.length, missed)
    }
    close() {
        this.#closed = true
        this.catalog.close()
    }
}

// One editor per workspace. A checkpoint never commits a note. The host serializes
// checkpoints, publication and clearing even when pause races with a button press.
export class Document {
    #timer
    #revision = 0
    constructor(book, { path = '', version = null, title = '', text = '' } = {}, folder = '') {
        this.book = book
        this.path = path
        this.version = version
        this.title = title
        this.folder = path ? folderOf(path) : folder
        this.source = new Source(text)
        this.dirty = false
        this.saving = false
    }
    change(status) {
        this.dirty = true
        this.#revision++
        clearTimeout(this.#timer)
        this.#timer = setTimeout(() => this.checkpoint(status), 250)
    }
    #data() {
        return { path: this.path, version: this.version, title: this.title, text: this.source.raw, folder: this.folder }
    }
    async checkpoint(status) {
        clearTimeout(this.#timer)
        if (!this.dirty || this.saving) return
        const revision = this.#revision
        try {
            await this.book.request('draft', this.#data())
            if (revision === this.#revision) status('Local draft')
        } catch (error) {
            if (revision === this.#revision) status('Draft not saved', error.message)
        }
    }
    async discard() {
        clearTimeout(this.#timer)
        this.#revision++
        await this.book.request('clearDraft')
        this.dirty = false
    }
    async save(copyTitle) {
        if (this.saving) throw new Error('A save is already in progress.')
        const create = !this.path || copyTitle !== undefined
        const path = create ? pathFor(copyTitle ?? this.title, this.folder) : this.path
        if (!create && !this.book.info.editInPlace) throw new Error('Choose a name for the copy.')
        this.saving = true
        try {
            const result = await this.book.request('save', {
                path, text: this.source.raw, version: create ? null : this.version
            })
            this.version = result.version
            this.path = path
            this.title = ''
            this.dirty = false
            await this.discard()
        } finally {
            this.saving = false
        }
    }
}
