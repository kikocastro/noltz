const strokes = {
    back: 'M20 12H4m7-7-7 7 7 7',
    down: 'm7 10 5 5 5-5',
    chevron: 'm9 6 6 6-6 6',
    plus: 'M12 5v14M5 12h14',
    refresh: 'M20 10a8 8 0 1 0-1.6 7M20 4v6h-6',
    folder: 'M2.5 7V5.5Q2.5 4 4 4h5l2 2h9q1.5 0 1.5 1.5v11Q21.5 20 20 20H4q-1.5 0-1.5-1.5V7M3 9h18',
    sort: 'M3 6h12M3 12h8m-8 6h4M18 5v14l-3-3m3 3 3-3',
    pen: 'm15 6 3.5 3.5M4 20l4.6-.9L21 6.7a1.4 1.4 0 0 0 0-2l-1.7-1.7a1.4 1.4 0 0 0-2 0L4.9 15.4Z',
    search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
    outline: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h8',
    share: 'M7 11 16 6M7 13l9 5M21 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM21 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM8 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
    eye: 'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    task: 'M20 12v6q0 2-2 2H6q-2 0-2-2V6q0-2 2-2h10M9 11l3 3 9-9',
    quote: 'M5 5h5v7q0 6-5 7m0-14v7h5M15 5h5v7q0 6-5 7m0-14v7h5',
    code: 'm7 7-5 5 5 5m10-10 5 5-5 5m-4-13-3 16',
    bold: 'M6 4h7a4 4 0 0 1 0 8H6m7 0h1a4 4 0 0 1 0 8H6V4',
    italic: 'M11 4h8M5 20h8M15 4 9 20',
    undo: 'M4 4v6h6M4 10q5-6 12-3 6 3 4 9-2 5-8 4',
    redo: 'M20 4v6h-6m6 0q-5-6-12-3-6 3-4 9 2 5 8 4',
    more: 'M12 5h0M12 12h0M12 19h0',
    page: 'M5 3h10l4 4v14H5ZM14 3v5h5M9 12h6m-6 4h4',
}
export function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('class', 'icon')
    path.setAttribute('d', strokes[name])
    svg.append(path)
    return svg
}
