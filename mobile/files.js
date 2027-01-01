import { titleOf, folderOf, pathFor } from './notebook.js'

// The first "name (copy)" that no note beside `path` has.
export function copyTitle(path, paths) {
    const taken = new Set(paths.map(p => p.normalize('NFC').toLowerCase()))
    for (let n = 1; ; n++) {
        const title = titleOf(path) + (n === 1 ? ' (copy)' : ` (copy ${n})`)
        if (!taken.has(pathFor(title, folderOf(path)).normalize('NFC').toLowerCase())) return title
    }
}

// Undo creates the file again with the same bytes. A note that took its place in the meantime survives.
export function restore(book, path, text) {
    return book.request('save', { path, text, version: null })
}
