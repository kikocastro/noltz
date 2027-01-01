import { engine } from './engine.js'

let ready
onmessage = async ({ data: { id, op, args } }) => {
    try {
        if (op === 'open') {
            ready = fetch('noltz.wasm').then(r => r.arrayBuffer()).then(bytes => engine(bytes, args[0]))
            await ready
            postMessage({ id, value: true })
        } else {
            const call = await ready
            postMessage({ id, value: call(op, ...args) })
        }
    } catch (error) {
        postMessage({ id, error: error.message })
    }
}
