// The only code that knows Blood's ABI. All offsets at this boundary are UTF-8 bytes.
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

export async function engine(binary, paths) {
    const { instance } = await WebAssembly.instantiate(binary)
    const e = instance.exports
    e.__wasm_call_ctors?.()

    function allocate(size) {
        const address = e.blood_alloc(size, 16) >>> 0
        if (!address) throw new Error('Not enough memory to process the note.')
        return address
    }
    function send(data, invoke) {
        const bytes = encoder.encode(JSON.stringify(data))
        const address = allocate(bytes.length)
        new Uint8Array(e.memory.buffer, address, bytes.length).set(bytes)
        const result = invoke(address, bytes.length)
        e.blood_free(address, bytes.length)
        return result
    }

    const handle = send(paths, e.noltz_open)
    if (!handle) throw new Error('Could not open the index.')
    return (op, first = '', second = '') => send([op, first, second], (address, length) => {
        let size = 16384
        while (size <= 16 * 1024 * 1024) {
            const out = allocate(size)
            const actual = e.noltz_call(handle, address, length, out, size) >>> 0
            if (actual && actual <= size) {
                const text = decoder.decode(new Uint8Array(e.memory.buffer, out, actual))
                e.blood_free(out, size)
                return JSON.parse(text)
            }
            e.blood_free(out, size)
            if (!actual) throw new Error('The index rejected the operation.')
            size = actual
        }
        throw new Error('This note is too large for formatted reading.')
    })
}
