import { format } from './edit.js'
import { icon } from './icons.js'
import { element } from './reader.js'

const commands = [
    ['bold', 'Bold'], ['italic', 'Italic'], ['task', 'Task'],
    ['heading', 'Heading', 'H'], ['wiki', 'Link to note', '[[ ]]'],
    ['bullet', 'List', '• ≡'], ['quote', 'Quote'], ['code', 'Code'],
    ['undo', 'Undo'], ['redo', 'Redo'],
]

export function bindToolbar(bar, input, onChange) {
    let hint
    function update() {
        onChange(input.value, hint)
        hint = null
    }
    function apply(command) {
        input.focus()
        if (command === 'undo' || command === 'redo') return document.execCommand(command)
        const edit = format(input.value, input.selectionStart, input.selectionEnd, command)
        if (!edit) return false
        const { start, end, text, anchor, focus } = edit
        input.setSelectionRange(start, end)
        hint = { start, end }
        if (!document.execCommand(text ? 'insertText' : 'delete', false, text)) {
            input.setRangeText(text, start, end, 'end')
            update()
        }
        input.setSelectionRange(anchor, focus)
        return true
    }
    input.onbeforeinput = event => {
        if (!event.isComposing && event.inputType === 'insertLineBreak' && event.cancelable && apply('continue')) {
            event.preventDefault()
            return
        }
        hint = { start: input.selectionStart, end: input.selectionEnd, inputType: event.inputType }
    }
    input.oninput = update
    input.onkeydown = event => {
        if (!event.isComposing && (event.ctrlKey || event.metaKey) && !event.altKey) {
            const cmd = { b: 'bold', i: 'italic', e: 'code' }[event.key.toLowerCase()]
            if (cmd) { event.preventDefault(); apply(cmd) }
        }
    }
    for (const [command, label, symbol] of commands) {
        const button = element('button', symbol)
        button.setAttribute('aria-label', label)
        if (!symbol) button.append(icon(command))
        button.onmousedown = e => e.preventDefault()
        button.onclick = () => apply(command)
        bar.append(button)
    }
}
