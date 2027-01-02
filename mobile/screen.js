import { Notebook, Document, titleOf, folderOf, pathFor, sameListing } from './notebook.js'
import { copyTitle, restore } from './files.js'
import { Library } from './library.js'
import { renderRows, inlineWith } from './reader.js'
import { findQueries, askAll, renderQuery } from './queries.js'
import { bindToolbar } from './toolbar.js'
import { $, choose, toast } from './controls.js'

export function start(host) {
    let book, doc, mode = 'home', busy = false, headings = []
    const trail = []
    const tableWidths = new Map()
    const foldedProps = new Set()
    const incoming = []
    const body = $('body')
    const title = $('title')
    const article = $('reader')
    const library = new Library(
        (path, line, version) => run(() => openListed(path, line, version)),
        path => run(() => actions(path)),
        folder => run(() => folderActions(folder)),
    )

    // Navigation, folder changes and file publication are exclusive. Background
    // indexing is independent. A share received during a save waits its turn.
    async function run(action) {
        if (busy || $('sheet').open) return
        busy = true
        const slow = setTimeout(() => document.body.classList.add('busy'), 150)
        try {
            await action()
        } catch (error) {
            toast(error.message)
        } finally {
            clearTimeout(slow)
            document.body.classList.remove('busy')
            $('loading').hidden = true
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
        if (mode === 'home' && next !== 'home') library.remember()
        const returning = mode !== 'home' && next === 'home'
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
            doc = asked = null
            trail.length = 0
            body.value = title.value = ''
            article.replaceChildren()
            library.draw()
            if (returning) library.restore()
            return
        }
        $('here').disabled = !reading
        const copy = doc.path && !book.info.editInPlace
        $('filename').textContent = doc.path ? titleOf(doc.path) : doc.title || 'New note'
        $('save').textContent = copy ? 'Save a copy' : 'Save'
        $('edit').ariaLabel = reading ? (copy ? 'Edit a copy' : 'Edit') : 'Back to editing'
        status(mode === 'preview' ? 'Preview' : (doc.folder || book.info.name))
    }

    async function libraryAt(listing, reset = false) {
        if (!listing) return
        book?.close()
        book = new Notebook(host, listing)
        answered.clear()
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
            'Uninstalling Noltz deletes private notes. Notes in device folders are edited in place.', choices)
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
        const props = article.querySelector('.props')
        let block
        if (props && line < Number(props.dataset.end)) {
            props.open = true
            block = [...props.querySelectorAll('.prop')].reverse().find(p => Number(p.dataset.line) <= line) || props
        } else {
            block = article.querySelector(`[data-line="${line}"]`) ||
                article.querySelector(`[data-line="${line - 1}"]`) ||
                [...article.querySelectorAll('.query')].find(q => q.dataset.line <= line && line <= q.dataset.end)
        }
        if (!block) return
        block.scrollIntoView({ block: 'center' })
        block.classList.add('focus-line')
        setTimeout(() => block.classList.remove('focus-line'), 1600)
    }

    // The queries on the page, how to draw one, and the index that answered them.
    let asked = null
    // The last answer to each query of this folder, which shows until there is a newer one.
    const answered = new Map()

    async function answer(queries, from) {
        const missed = await from.indexed
        const answers = await askAll(from, queries)
        const first = answers.findIndex(a => a.created)
        queries.forEach((q, i) => {
            Object.assign(q, { answer: answers[i], missed, explain: i === first })
            answered.set(q.text, { answer: q.answer, missed, explain: q.explain })
        })
    }

    // Answers that had to wait for the index, or that another listing or day made stale.
    async function update() {
        const page = asked
        const from = book
        if (!page || page.book === from) return
        page.book = from
        try {
            await answer(page.queries, from)
        } catch {
            page.queries.forEach(q => { q.answer ??= { problem: 'Index unavailable. Refresh the folder.' } })
        }
        if (asked !== page || page.book !== from) return
        const blocks = article.querySelectorAll('.query')
        page.queries.forEach((q, i) => blocks[i]?.replaceWith(renderQuery(q, page.how)))
    }

    async function render(preview = false, line, scroll = 0) {
        const value = doc.source.value
        headings = []
        asked = null
        try {
            if (value.length > 200000 || value.split('\n', 5001).length > 5000) throw new Error()
            const rows = await book.catalog.call('render', value)
            const at = key => `${book.info.workspace}\n${doc.path}\n${key}`
            const widths = {
                saved: key => tableWidths.get(at(key)),
                save: (key, widths) => widths ? tableWidths.set(at(key), widths) : tableWidths.delete(at(key)),
            }
            const link = preview ? null : (target, path) => run(() => path ? visit(path) : follow(target))
            const waiting = 'Reading notes…'
            const queries = findQueries(rows)
            if (queries.length) {
                asked = { queries, how: { cell: inlineWith(link), waiting, ...widths } }
                queries.forEach(q => Object.assign(q, answered.get(q.text)))
                // With the index ready the page opens complete, so that Back finds its place.
                // If that fails, `update` says so in place of the answer.
                if (book.ready) {
                    await answer(queries, book).then(() => { asked.book = book }, () => {})
                }
            }
            headings = renderRows(article, rows, {
                widths,
                link,
                waiting,
                tick: preview || !book.info.editInPlace ? null : at => run(() => tick(at)),
                toggle: preview || !book.info.editInPlace ? null : at => run(() => tick(at, true)),
                change: preview || !book.info.editInPlace ? null : {
                    set: (field, item) => run(() => setProperty(field, item)),
                    add: field => run(() => addItem(field)),
                    remove: (field, item) => run(() => changeProperty({ op: 'remove', line: field.line, item })),
                    create: () => run(newProperty),
                },
                fold: {
                    open: !foldedProps.has(at('props')),
                    save: open => open ? foldedProps.delete(at('props')) : foldedProps.add(at('props')),
                },
            })
            if (!value) article.textContent = 'Empty note.'
            article.classList.remove('plain')
        } catch {
            asked = null
            article.textContent = value
            article.classList.add('plain')
            toast('Showing the original Markdown.')
        }
        display(preview ? 'preview' : 'read')
        article.scrollTop = scroll
        if (line !== undefined) jump(line)
        update()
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
        if (target) slide(1)
    }

    // A followed link comes in from the right and Back from the left.
    function slide(side) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
        article.animate([{ transform: `translateX(${side * 56}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
            { duration: 220, easing: 'cubic-bezier(.2, 0, 0, 1)' })
    }

    async function openListed(path, line, version) {
        try {
            await open(path, line, version)
        } catch (error) {
            if (book.info.private) throw error
            await relist()
            if (!library.paths.has(path)) throw new Error('This note was moved or deleted.')
            await open(path, line, version)
        }
    }

    // A note that a query found. Its path needs no resolving.
    async function visit(path) {
        if (!library.paths.has(path)) throw new Error('This note was moved or deleted.')
        await open(path, undefined, null, 'query')
    }

    async function follow(target) {
        if (/^https?:\/\//i.test(target)) {
            const yes = await choose('Open in browser?', target, [[true, 'Open', 'primary']])
            if (yes) await host.request('external', { url: target })
            return
        }
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) throw new Error('This type of link is unsupported.')
        // Resolve against the index at hand: listing a device folder takes seconds.
        // Only a miss pays for a fresh listing.
        let path = await book.catalog.call('resolve', doc.path, target)
        if (path) {
            try {
                return await open(path, undefined, null, target)
            } catch (error) {
                if (book.info.private) throw error
            }
        }
        if (!book.info.private) {
            await relist()
            path = await book.catalog.call('resolve', doc.path, target)
        }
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

    async function tick(at, property = false) {
        const scroll = article.scrollTop
        const source = doc.source
        const lines = source.value.split('\n')
        const date = new Date()
        const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
        let replacement = property
            ? await book.catalog.call('toggle', source.value, String(at))
            : await book.catalog.call('tick', lines[at], String(day))
        if (replacement === null) throw new Error(`Edit this ${property ? 'property' : 'task'} directly in the note.`)
        if (property && lines[at].endsWith('\r')) replacement += '\r'

        const start = lines.slice(0, at).reduce((sum, line) => sum + line.length + 1, 0)
        const end = start + lines[at].length
        stage(start, end, replacement, scroll, property ? 'property' : 'task')
    }

    // Changes in the reader go to the editor, where they are seen and saved.
    function stage(start, end, replacement, scroll, what) {
        const source = doc.source
        source.update(source.value.slice(0, start) + replacement + source.value.slice(end), { start, end })
        doc.dirty = true
        edit(false)
        body.setSelectionRange(start + replacement.length, start + replacement.length)
        body.scrollTop = scroll
        changed()
        toast(`Review the ${what} and tap Save.`)
    }

    async function changeProperty(request) {
        const scroll = article.scrollTop
        const note = doc
        const change = await book.catalog.call('property', note.source.value, JSON.stringify(request))
        if (change === null || doc !== note) return
        if (change.problem) throw new Error(change.problem)
        const start = change.before.length
        stage(start, start + change.gone.length, change.text, scroll, 'property')
    }

    async function ask(title, detail, value, done, field, type) {
        return choose(title, detail, [[true, done, 'primary']], value, field, type)
    }

    async function setProperty(field, item) {
        const was = field.items[item] ?? ''
        // A day has the system's own picker. A date with a time stays as text.
        const day = field.kind === 'date' && was.length === 10
        const value = await ask(field.name, field.kind === 'date' && !day ? 'A date, as 2026-12-31T09:30' : '',
            was, 'Done', field.name, day ? 'date' : 'text')
        if (value !== null) await changeProperty({ op: 'set', line: field.line, item, value })
    }

    async function addItem(field) {
        const value = await ask(field.name, 'Add a value', '', 'Add', 'New value')
        if (value?.trim()) await changeProperty({ op: 'add', line: field.line, value })
    }

    async function newProperty() {
        // A byte order mark has to stay first, and then nothing after it counts as properties.
        if (doc.source.raw.startsWith('\uFEFF') && !article.querySelector('.props')) {
            throw new Error("Properties can't go in this note.")
        }
        const value = await ask('Add property', 'Name, or name: value', '', 'Add', 'Property')
        if (value?.trim()) await changeProperty({ op: 'new', value })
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

    function adopt(listing) {
        const old = book
        book = new Notebook(host, listing, undefined, old)
        old.close()
        if (doc) doc.book = book
        library.show(book, false)
        if (mode === 'read') update()
    }

    async function relist() {
        adopt(await host.request('list'))
    }

    // Another app may have changed the folder. Look without blocking taps, and replace
    // nothing while a note is being edited.
    let refreshing = false
    async function refresh() {
        if (refreshing || !book || book.info.private) return
        refreshing = true
        const from = book
        try {
            const listing = await host.request('list')
            const idle = !busy && !$('sheet').open && (mode === 'home' || mode === 'read')
            if (book !== from || !idle || sameListing(from.info, listing)) return
            const seen = doc && from.info.notes.find(n => n.path === doc.path)
            adopt(listing)
            const now = doc && library.paths.get(doc.path)
            if (seen && now && (seen.modified !== now.modified || seen.size !== now.size)) await run(reload)
        } catch {
            // The list on screen stays. Opening a note reports what is wrong with it.
        } finally {
            refreshing = false
        }
    }

    async function reload() {
        const data = await book.request('read', { path: doc.path })
        if (data.version === doc.version) return
        doc = new Document(book, data)
        await render(false, undefined, article.scrollTop)
        toast('This note changed. Showing the latest version.')
    }

    // The same sheet behind a row's button and behind the title of the open note.
    async function actions(path, reading = false) {
        const name = titleOf(path)
        const folder = folderOf(path)
        const picked = await choose(name, folder.slice(0, -1) || book.info.name, [
            reading ? ['folder', folder ? 'Go to folder' : 'Go to all notes'] : ['open', 'Open'],
            ['rename', 'Rename…'], ['duplicate', 'Duplicate'], ['link', 'Copy link'],
            ['path', 'Copy path'], ['share', 'Share text'],
            // The only way in for a note that has no properties block yet.
            ...(reading && book.info.editInPlace ? [['property', 'Add property…']] : []),
            ['delete', 'Delete', 'danger'],
        ])
        if (picked === 'open') await open(path)
        if (picked === 'folder') {
            display('home')
            library.open(folder)
        }
        if (picked === 'rename') {
            const to = await rename(path)
            if (to && reading) await open(to)
        }
        if (picked === 'duplicate') await duplicate(path)
        if (picked === 'property') await newProperty()
        if (picked === 'link') await copy(await book.catalog.call('link', path), 'Link copied')
        if (picked === 'path') await copy(path, 'Path copied')
        if (picked === 'share') await host.request('share', { title: name, text: (await book.request('read', { path })).text })
        if (picked === 'delete' && await remove(path) && reading) display('home')
    }

    async function folderActions(folder) {
        const name = folder.slice(0, -1).split('/').pop()
        const picked = await choose(name, folderOf(folder.slice(0, -1)).slice(0, -1) || book.info.name,
            [['open', 'Open'], ['delete', 'Delete folder', 'danger']])
        if (picked === 'open') library.go(folder)
        if (picked === 'delete') await removeFolder(folder, name)
    }

    async function removeFolder(folder, name) {
        const count = library.folders.get(folder) || 0
        const inside = `${count} ${count === 1 ? 'note' : 'notes'} and everything else in it. `
        const yes = await choose('Delete folder ' + name + '?', inside + (book.info.private
            ? 'You can undo right after.'
            : 'A copy stays in the hidden .trash folder of ' + book.info.name + '.'), [[true, 'Delete', 'danger']])
        if (!yes) return
        const { kept } = await book.request('deleteFolder', { path: folder })
        const workspace = book.info.workspace
        await relist()
        toast('Folder deleted', 8000, {
            label: 'Undo',
            run: () => run(async () => {
                if (book.info.workspace !== workspace) throw new Error('The active folder changed.')
                await book.request('restoreFolder', { path: folder, kept })
                await relist()
                toast('Folder restored', 1600)
            }),
        })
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
        book.moved(path, to)
        await relist()
        toast('Note renamed', 1600)
        return to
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
        return true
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
            await open(prior.path, undefined, prior.version, null, prior.scroll)
            return slide(-1)
        }
        if (mode !== 'home') return display('home')
        if ($('query').value) {
            $('query').value = ''
            return library.draw()
        }
        if (library.folder) return library.up()
        await host.request('exit')
    }

    function loading(text) {
        $('loading').lastChild.textContent = text
        $('loading').hidden = false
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
        if (name === 'resume') {
            refresh()
            // `today` may be another day by now.
            if (asked && mode === 'read') {
                asked.book = null
                update()
            }
        }
        if (name === 'scanning') loading('Reading folder…')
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
    $('here').onclick = () => run(() => actions(doc.path, true))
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
