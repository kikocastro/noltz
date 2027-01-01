import { Notebook, Document, titleOf, folderOf, pathFor } from './notebook.js'
import { copyTitle, restore } from './files.js'
import { Library } from './library.js'
import { renderRows } from './reader.js'
import { bindToolbar } from './toolbar.js'
import { $, choose, toast } from './controls.js'

export function start(host) {
    let book, doc, mode = 'home', busy = false, headings = []
    const trail = []
    const tableWidths = new Map()
    const incoming = []
    const body = $('body')
    const title = $('title')
    const article = $('reader')
    const library = new Library(
        (path, line, version) => run(() => open(path, line, version)),
        path => run(() => actions(path)),
    )

    // Navigation, folder changes and file publication are exclusive. Background
    // indexing is independent. A share received during a save waits its turn.
    async function run(action) {
        if (busy || $('sheet').open) return
        busy = true
        try {
            await action()
        } catch (error) {
            toast(error.message)
        } finally {
            busy = false
            if (incoming.length && book) queueMicrotask(receive)
        }
    }

    function status(text, error) {
        $('status').textContent = text
        if (error) toast(error)
    }
    function changed() {
        $('toast').hidden = true
        status('Editing')
        doc.change(status)
    }

    function display(next) {
        mode = next
        const editing = mode === 'edit'
        const reading = mode === 'read'
        $('home').hidden = mode !== 'home'
        $('note').hidden = mode === 'home'
        $('compose').hidden = !editing
        $('save').hidden = !editing
        $('preview').hidden = !editing
        $('reader').hidden = editing
        $('edit').hidden = editing
        $('outline').hidden = !reading
        $('share').hidden = !reading
        if (mode === 'home') {
            doc = null
            trail.length = 0
            body.value = title.value = ''
            article.replaceChildren()
            library.draw()
            return
        }
        const copy = doc.path && !book.info.editInPlace
        $('filename').textContent = doc.path ? titleOf(doc.path) : doc.title || 'New note'
        $('save').textContent = copy ? 'Save a copy' : 'Save'
        $('edit').lastChild.textContent = reading ? (copy ? 'Edit a copy' : 'Edit') : 'Back to editing'
        status(mode === 'preview' ? 'Preview' : (doc.folder || book.info.name))
    }

    async function libraryAt(listing, reset = false) {
        if (!listing) return
        book?.close()
        book = new Notebook(host, listing)
        library.show(book, reset)
        display('home')
        if (listing.draft) {
            const draft = listing.draft
            doc = new Document(book, draft, draft.folder)
            doc.dirty = true
            edit(false)
            status('Draft recovered')
            toast('Review the draft before saving.')
        }
    }

    async function location() {
        const choices = [['pick', 'Open a folder on this device', 'primary']]
        if (!book?.info.private) choices.push(['private', 'Return to private notes'])
        const op = await choose('Notes folder',
            'Uninstalling Noltz deletes private notes. In device folders, edits are saved as copies.', choices)
        if (op) await libraryAt(await host.request(op), true)
    }

    function edit(focus = true) {
        if (mode !== 'preview') {
            body.value = doc.source.value
            title.value = doc.title
            body.scrollTop = 0
        }
        title.hidden = !!doc.path
        display('edit')
        if (doc.dirty) status('Local draft')
        if (focus) (doc.path || doc.title ? body : title).focus()
    }

    function create(text = '') {
        doc = new Document(book, { text }, library.folder)
        edit()
        if (text) changed()
    }

    function jump(line) {
        // The `|---|` line of a table has no row of its own.
        const block = article.querySelector(`[data-line="${line}"]`) ||
            article.querySelector(`[data-line="${line - 1}"]`)
        if (!block) return
        block.scrollIntoView({ block: 'center' })
        block.classList.add('focus-line')
        setTimeout(() => block.classList.remove('focus-line'), 1600)
    }

    async function render(preview = false, line, scroll = 0) {
        const value = doc.source.value
        headings = []
        try {
            if (value.length > 200000 || value.split('\n', 5001).length > 5000) throw new Error()
            const rows = await book.catalog.call('render', value)
            const at = key => `${book.info.workspace}\n${doc.path}\n${key}`
            headings = renderRows(article, rows, {
                widths: {
                    saved: key => tableWidths.get(at(key)),
                    save: (key, widths) => widths ? tableWidths.set(at(key), widths) : tableWidths.delete(at(key)),
                },
                link: preview ? null : target => run(() => follow(target)),
                tick: preview || !book.info.editInPlace ? null : at => run(() => tick(at)),
            })
            if (!value) article.textContent = 'Empty note.'
            article.classList.remove('plain')
        } catch {
            article.textContent = value
            article.classList.add('plain')
            toast('Showing the original Markdown.')
        }
        display(preview ? 'preview' : 'read')
        article.scrollTop = scroll
        if (line !== undefined) jump(line)
    }

    async function open(path, line, version, target, scroll) {
        const data = await book.request('read', { path })
        const next = new Document(book, data)
        if (version && data.version !== version) {
            line = undefined
            scroll = 0
            toast('This note changed. Showing the latest version.')
        }
        if (target) {
            if (target.includes('#')) {
                line = await book.catalog.call('section', next.source.value, target)
                if (line === null) throw new Error('Section not found.')
            }
            trail.push({ path: doc.path, scroll: article.scrollTop, version: doc.version })
        }
        doc = next
        await render(false, line, scroll)
    }

    async function follow(target) {
        if (/^https?:\/\//i.test(target)) {
            const yes = await choose('Open in browser?', target, [[true, 'Open', 'primary']])
            if (yes) await host.request('external', { url: target })
            return
        }
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) throw new Error('This type of link is unsupported.')
        if (!book.info.private) {
            const current = await host.request('list')
            if (current.workspace !== book.info.workspace || current.warning ||
                current.notes.length !== library.paths.size || current.notes.some(n => !library.paths.has(n.path))) {
                throw new Error('The folder changed or is incomplete. Refresh it before opening the link.')
            }
        }
        const path = await book.catalog.call('resolve', doc.path, target)
        if (!path) throw new Error('No matching note or multiple matches. Check the path.')
        await open(path, undefined, null, target)
    }

    async function contents() {
        const refs = await book.catalog.call('backlinks', doc.path)
        const options = headings.map(h => [h, h.text])
        for (const ref of refs) options.push([ref, '↗ ' + ref.path + ' · ' + (ref.line + 1), 'link'])
        const picked = await choose('Contents and links', options.length
            ? `${headings.length} ${headings.length === 1 ? 'heading' : 'headings'} · ${refs.length} ${refs.length === 1 ? 'backlink' : 'backlinks'}` : 'This note has no headings or backlinks.', options)
        if (picked?.path) await open(picked.path, picked.line, library.paths.get(picked.path)?.version, 'backlink')
        else if (picked) jump(picked.line)
    }

    async function tick(at) {
        const scroll = article.scrollTop
        const source = doc.source
        const lines = source.value.split('\n')
        const date = new Date()
        const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
        const replacement = await book.catalog.call('tick', lines[at], String(day))
        if (replacement === null) throw new Error('Edit this task directly in the note.')
        const start = lines.slice(0, at).reduce((sum, line) => sum + line.length + 1, 0)
        const end = start + lines[at].length
        source.update(source.value.slice(0, start) + replacement + source.value.slice(end), { start, end })
        doc.dirty = true
        edit(false)
        body.setSelectionRange(start + replacement.length, start + replacement.length)
        body.scrollTop = scroll
        changed()
        toast('Review the task and tap Save.')
    }

    async function save(asCopy = false) {
        let copyTitle
        if (asCopy || (doc.path && !book.info.editInPlace)) {
            copyTitle = await choose('Save a copy', 'The original file will stay in ' + (doc.folder || book.info.name) + '.',
                [[true, 'Save a copy', 'primary']], (titleOf(doc.path) || title.value) + ' (copy)')
            if (copyTitle === null) return false
        } else if (!doc.path && !title.value.trim()) {
            title.focus()
            toast('Enter a note title.')
            return false
        }
        $('compose').inert = true
        $('save').disabled = true
        try {
            if (doc.path && !doc.dirty && copyTitle === undefined) {
                await open(doc.path)
                return true
            }
            await doc.checkpoint(status)
            status('Saving…')
            try {
                await doc.save(copyTitle)
            } catch (error) {
                if (!doc.dirty && doc.path) {
                    status('Check the saved file')
                    throw error
                }
                status('Not saved')
                if (!doc.path || copyTitle !== undefined) throw error
                const copy = await choose('Could not save', error.message, [[true, 'Save a copy', 'primary']])
                return copy ? await save(true) : false
            }
            // Keep the editor locked until the new path belongs to the active index.
            let warning
            try {
                await relist()
                doc = new Document(book, { path: doc.path, text: doc.source.raw, version: doc.version })
            } catch {
                warning = 'Note saved. Refresh the folder to reload the list.'
            }
            await render()
            toast(warning || 'Note saved', warning ? 4300 : 1600)
            return true
        } finally {
            $('compose').inert = false
            $('save').disabled = false
        }
    }

    async function share() {
        const name = titleOf(doc.path)
        const action = await choose('Share', doc.path, [
            ['share', 'Share text', 'primary'], ['export', 'Export .md file']
        ])
        if (action === 'share') await host.request('share', { title: name, text: doc.source.raw })
        if (action === 'export') {
            const copy = await choose('Export Markdown', 'Choose a name, then a local folder.',
                [[true, 'Choose folder', 'primary']], name)
            if (copy === null) return
            const saved = await book.request('export', { path: pathFor(copy), text: doc.source.raw })
            if (saved) toast('File exported.')
        }
    }

    async function relist() {
        const listing = await host.request('list')
        book.close()
        book = new Notebook(host, listing)
        library.show(book, false)
    }

    async function actions(path) {
        const name = titleOf(path)
        const picked = await choose(name, folderOf(path).slice(0, -1) || book.info.name, [
            ['open', 'Open'], ['rename', 'Rename…'], ['duplicate', 'Duplicate'], ['link', 'Copy link'],
            ['path', 'Copy path'], ['share', 'Share text'], ['delete', 'Delete', 'danger'],
        ])
        if (picked === 'open') await open(path)
        if (picked === 'rename') await rename(path)
        if (picked === 'duplicate') await duplicate(path)
        if (picked === 'link') await copy(await book.catalog.call('link', path), 'Link copied')
        if (picked === 'path') await copy(path, 'Path copied')
        if (picked === 'share') await host.request('share', { title: name, text: (await book.request('read', { path })).text })
        if (picked === 'delete') await remove(path)
    }

    async function copy(text, done) {
        if (!text) throw new Error('Refresh the folder and try again.')
        await host.request('copy', { text })
        toast(done, 1600)
    }

    async function duplicate(path) {
        const { text } = await book.request('read', { path })
        const taken = [...library.paths.keys()]
        const title = await choose('Duplicate', 'The copy goes in the same folder.',
            [[true, 'Duplicate', 'primary']], copyTitle(path, taken), 'New name')
        if (title === null) return
        await book.request('save', { path: pathFor(title, folderOf(path)), text, version: null })
        await relist()
        toast('Note duplicated', 1600)
    }

    async function rename(path) {
        const { version } = await book.request('read', { path })
        const links = (await book.catalog.call('backlinks', path)).length
        const detail = links
            ? `${links} ${links === 1 ? 'link points' : 'links point'} here and will not be updated.`
            : 'The file stays in the same folder.'
        const title = await choose('Rename', detail, [[true, 'Rename', 'primary']], titleOf(path), 'New name')
        if (title === null) return
        const to = pathFor(title, folderOf(path))
        if (to === path) return
        await book.request('rename', { path, version, to })
        await relist()
        toast('Note renamed', 1600)
    }

    async function remove(path) {
        const note = await book.request('read', { path })
        const yes = await choose('Delete ' + titleOf(path) + '?', book.info.private
            ? 'You can undo right after.'
            : 'A copy stays in the hidden .trash folder of ' + book.info.name + '.', [[true, 'Delete', 'danger']])
        if (!yes) return
        await book.request('delete', { path, version: note.version })
        // The undo belongs to this folder only.
        const workspace = book.info.workspace
        await relist()
        toast('Note deleted', 8000, {
            label: 'Undo',
            run: () => run(async () => {
                if (book.info.workspace !== workspace) throw new Error('The active folder changed.')
                await restore(book, path, note.text)
                await relist()
                toast('Note restored', 1600)
            }),
        })
    }

    async function leaveEditor() {
        if (!doc.dirty) return true
        const choice = await choose('Unsaved changes', doc.path || doc.title || 'New note',
            [['save', $('save').textContent, 'primary'], ['discard', 'Discard changes', 'danger']])
        if (choice === 'save') return save()
        if (choice !== 'discard') return false
        await doc.discard()
        return true
    }

    async function back() {
        if (mode === 'preview') return edit()
        if (mode === 'edit') {
            if (!await leaveEditor()) return
            if (doc.path) return open(doc.path)
        }
        if (mode === 'read' && trail.length) {
            const prior = trail.pop()
            return open(prior.path, undefined, prior.version, null, prior.scroll)
        }
        if (mode !== 'home') return display('home')
        if ($('query').value) {
            $('query').value = ''
            return library.draw()
        }
        if (library.folder) {
            library.folder = ''
            return library.draw()
        }
        await host.request('exit')
    }

    function receive() {
        if (!book || !incoming.length) return
        run(async () => {
            const text = incoming.shift()
            if (mode === 'preview') edit(false)
            if (mode === 'edit' && !await leaveEditor()) return
            trail.length = 0
            create(text)
        })
    }

    function event(name, text) {
        if (name === 'pause' && doc?.dirty) doc.checkpoint(status)
        if (name === 'resume' && mode === 'home' && book && !book.info.private) {
            run(async () => libraryAt(await host.request('list')))
        }
        if (name === 'back') {
            if ($('sheet').open) $('sheet').close()
            else run(back)
        }
        if (name === 'new' || name === 'share') {
            incoming.push(text || '')
            receive()
        }
    }

    bindToolbar($('format'), body, (value, hint) => {
        doc.source.update(value, hint)
        changed()
    })
    title.oninput = () => { doc.title = title.value; changed() }
    title.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) body.focus() }
    $('add').onclick = $('first').onclick = () => run(() => create())
    $('browse').onclick = () => run(async () => libraryAt(await host.request('pick'), true))
    $('location').onclick = () => run(location)
    $('refresh').onclick = () => run(async () => libraryAt(await host.request('list')))
    $('back').onclick = () => run(back)
    $('edit').onclick = () => run(() => edit())
    $('save').onclick = () => run(() => save())
    $('preview').onclick = () => run(() => render(true))
    $('outline').onclick = () => run(contents)
    $('share').onclick = () => run(share)
    document.onkeydown = e => {
        if (e.key === 'Escape' && !$('sheet').open) event('back')
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && mode === 'edit') {
            e.preventDefault()
            run(() => save())
        }
    }
    run(async () => {
        await libraryAt(await host.request('list'), true)
        await host.listen(event)
    })
}
