import { element } from './reader.js'
import { icon } from './icons.js'

export const $ = id => document.getElementById(id)
for (const node of document.querySelectorAll('[data-icon]')) node.prepend(icon(node.dataset.icon))

let hideToast
export function toast(message, duration = 4300, action) {
    clearTimeout(hideToast)
    $('toast').textContent = message
    if (action) {
        const button = element('button', action.label)
        button.onclick = () => {
            $('toast').hidden = true
            action.run()
        }
        $('toast').append(button)
    }
    $('toast').hidden = false
    hideToast = setTimeout(() => { $('toast').hidden = true }, duration)
}

// Values belong to the caller. Never derive a path or action from the label.
export function choose(title, detail, choices, initial, field = 'Copy name', type = 'text') {
    return new Promise(resolve => {
        const sheet = $('sheet')
        $('sheetTitle').textContent = title
        $('detail').textContent = detail
        const options = $('options')
        options.replaceChildren()
        let input
        let result = null
        if (initial !== undefined) {
            input = element('input')
            input.type = type
            input.value = initial
            input.setAttribute('aria-label', field)
            input.onkeydown = e => {
                if (e.key === 'Enter' && !e.isComposing) options.querySelector('button').click()
            }
            options.append(input)
        }
        for (const [value, label, style] of choices) {
            const button = element('button', label, style)
            button.onclick = () => {
                result = input ? input.value : value
                sheet.close()
            }
            options.append(button)
        }
        $('cancel').onclick = () => sheet.close()
        sheet.onclick = e => {
            if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top) sheet.close()
        }
        sheet.onclose = () => resolve(result)
        sheet.showModal()
        sheet.scrollTop = 0
        input?.select()
    })
}
