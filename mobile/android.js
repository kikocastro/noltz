import { store } from './store.js'

// Only this adapter knows about the native message channel.
let next = 0
const calls = new Map()

window.noltzReply = (id, success, result) => {
    const promise = calls.get(String(id))
    calls.delete(String(id))
    if (success) promise?.resolve(result)
    else promise?.reject(new Error(result))
}

export const android = {
    store,
    request(op, args = {}) {
        return new Promise((resolve, reject) => {
            const id = String(++next)
            calls.set(id, { resolve, reject })
            try {
                window.Noltz.request(id, op, JSON.stringify(args))
            } catch (error) {
                calls.delete(id)
                reject(error)
            }
        })
    },
    listen(callback) {
        window.noltzEvent = callback
        return this.request('ready')
    }
}
