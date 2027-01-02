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

// The time a clock on the wall here showed, as if it were UTC. Queries know no time zones.
export const wallTime = ms => ms > 0 ? ms - new Date(ms).getTimezoneOffset() * 60000 : 0

// Bytes of text the search index holds. It uses about three times as much memory.
const INDEX_BYTES = 128 * 1024 * 1024

// The earliest change known of a note. Entries from before this was kept have only the last one.
const born = known => known ? known.born ?? known.modified : 0

// Each listing owns an index. Read at most one file ahead of user actions.
// A late read can only address the old worker, never its replacement.
export class Notebook {
    #host
    #store
    #closed = false
    // Settles with the number of files that could not be read, once the index has the rest.
    indexed = null
    ready = false
    // `previous` is the index this one replaces. Unchanged files are not read again.
    constructor(host, listing, makeIndex = notes => new Catalog(notes), previous) {
        this.cache = previous?.info.workspace === listing.workspace ? previous.cache : new Map()
        this.#host = host
        // Private notes already sit in app storage. A second copy would gain nothing.
        this.#store = listing.private ? undefined : host.store
        this.info = listing
        this.notes = [...listing.notes].sort((a, b) => b.modified - a.modified)
        this.catalog = makeIndex(this.notes)
    }
    request(op, args = {}) {
        if (this.#closed) throw new Error('The active folder changed.')
        const reply = this.#host.request(op, { ...args, workspace: this.info.workspace })
        if (op !== 'read') return reply
        return reply.then(data => {
            // A writer can keep both size and date. The text just read is the evidence.
            const known = this.cache.get(args.path)
            if (known?.version && known.version !== data.version) {
                this.#forget(args.path, known)
                this.#write([args.path])
            }
            return data
        })
    }
    // Drops what was read but not when the note is from. No file has a size below zero, so it is read again.
    #forget(path, known) {
        this.cache.set(path, { born: born(known), size: -1, modified: -1, version: '', value: '', length: 0 })
    }
    // A note that only changed its name is as old as before.
    moved(from, to) {
        const known = this.cache.get(from)
        if (known) this.#forget(to, known)
    }
    // Folder access on Android has no creation dates. A note is at least as old as its earliest known change.
    // `core.dataview` prefers what the note itself says.
    stamps() {
        return this.notes.map(({ path, size, modified }) => {
            const first = born(this.cache.get(path))
            const created = first && modified > 0 ? Math.min(first, modified) : first || modified
            return { path, size, modified: wallTime(modified), created: wallTime(created) }
        })
    }
    // Stored text only saves reading. Without it the folder is simply read again.
    async #restore() {
        if (!this.#store || this.cache.size) return
        try {
            for (const { path, workspace, ...known } of await this.#store.load(this.info.workspace)) {
                if (!this.cache.has(path)) this.cache.set(path, { ...known, saved: true })
            }
        } catch (error) {
            console.warn('Index not restored: ' + error?.name)
        }
    }
    async #write(paths, removed = []) {
        if (!this.#store || !paths.length && !removed.length) return
        const entries = paths.flatMap(path => {
            const known = this.cache.get(path)
            return known ? [{ ...known, path, saved: undefined }] : []
        })
        try {
            await this.#store.write(this.info.workspace, entries, removed)
            for (const path of paths) {
                const known = this.cache.get(path)
                if (known) known.saved = true
            }
        } catch (error) {
            console.warn('Index not stored: ' + error?.name)
        }
    }
    index(update) {
        this.indexed = this.#index(update)
        return this.indexed
    }
    async #index(update) {
        await this.catalog.ready
        await this.#restore()
        let unsaved = []
        let reads = 0
        let budget = INDEX_BYTES
        let missed = 0
        let last = 0
        for (const [i, note] of this.notes.entries()) {
            if (this.#closed) return
            if (note.size > budget || budget <= 0) { missed++; continue }
            let known = this.cache.get(note.path)
            const first = born(known)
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
                reads++
                const length = new TextEncoder().encode(data.text).length
                known = { size: note.size, modified: note.modified, version: data.version,
                    born: first && note.modified > 0 ? Math.min(first, note.modified) : first || note.modified,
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
            // Without a date, a later start could not tell a changed file apart.
            if (!known.saved && note.modified > 0) unsaved.push(note.path)
            if (unsaved.length >= 50) {
                await this.#write(unsaved)
                unsaved = []
            }
            if (performance.now() - last > 350) {
                update(i + 1, missed)
                last = performance.now()
            }
        }
        if (this.#closed) return
        update(this.notes.length, missed)
        // A partial listing proves nothing about the notes it leaves out.
        const gone = []
        if (!this.info.warning && !this.info.unavailable) {
            const listed = new Set(this.notes.map(n => n.path))
            for (const path of this.cache.keys()) if (!listed.has(path)) gone.push(path)
            for (const path of gone) this.cache.delete(path)
        }
        await this.#write(unsaved, gone)
        if (this.#store) console.info(`Index: ${reads} read of ${this.notes.length}`)
        this.ready = true
        return missed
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
