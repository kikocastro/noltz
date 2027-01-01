// Text already read from the device folder, kept in the app's private storage so that a
// later start reads only what changed. Raise VERSION when the stored fields change.
const VERSION = 1
// Notes per request: one reply holding a whole vault can exceed the browser's message limit.
const PAGE = 200
let opening

function database() {
    opening ??= new Promise((resolve, reject) => {
        const request = indexedDB.open('index', VERSION)
        request.onupgradeneeded = () => {
            const db = request.result
            if (db.objectStoreNames.contains('notes')) db.deleteObjectStore('notes')
            db.createObjectStore('notes', { keyPath: ['workspace', 'path'] })
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
    return opening
}

async function transaction(work) {
    const db = await database()
    return new Promise((resolve, reject) => {
        const active = db.transaction('notes', 'readwrite')
        const request = work(active.objectStore('notes'))
        active.oncomplete = () => resolve(request?.result)
        active.onabort = () => reject(active.error)
    })
}

export const store = {
    // Only one folder is kept: loading another forgets the last.
    async load(workspace) {
        await transaction(notes => {
            notes.delete(IDBKeyRange.upperBound([workspace], true))
            notes.delete(IDBKeyRange.lowerBound([workspace, []], true))
        })
        const found = []
        let from = [workspace]
        for (;;) {
            const page = await transaction(notes =>
                notes.getAll(IDBKeyRange.bound(from, [workspace, []], true, true), PAGE))
            found.push(...page)
            if (page.length < PAGE) return found
            from = [workspace, page.at(-1).path]
        }
    },
    write(workspace, entries, removed) {
        return transaction(notes => {
            for (const entry of entries) notes.put({ ...entry, workspace })
            for (const path of removed) notes.delete([workspace, path])
        })
    }
}
