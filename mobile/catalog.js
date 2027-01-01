// A worker and its pending calls belong to exactly one folder listing.
export class Catalog {
    #worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    #pending = new Map()
    #next = 0
    #closed = false
    constructor(notes) {
        this.#worker.onmessage = ({ data: { id, error, value } }) => {
            const call = this.#pending.get(id)
            this.#pending.delete(id)
            if (error) this.close()
            if (error) call?.reject(new Error(error))
            else call?.resolve(value)
        }
        this.#worker.onerror = () => this.close()
        this.ready = this.call('open', notes.map(n => n.path))
    }
    call(op, ...args) {
        return new Promise((resolve, reject) => {
            if (this.#closed) return reject(new Error('Refresh the folder to reopen the index.'))
            const id = ++this.#next
            this.#pending.set(id, { resolve, reject })
            this.#worker.postMessage({ id, op, args })
        })
    }
    close() {
        this.#closed = true
        this.#worker.terminate()
        for (const p of this.#pending.values()) p.reject(new Error('Index closed.'))
        this.#pending.clear()
    }
}
