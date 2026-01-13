import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11.12.2/+esm'
import pako from 'https://cdn.jsdelivr.net/npm/pako@2.1.0/+esm'

const SAVED_INPUT_KEY = 'mermaid-code';
const EXAMPLE = 'graph TD; A-->B;'
const INDENTATION = '    ';
const EXAMPLES = [
    'sequence',
    'flowchart',
    'entity',
    'sankey',
]

const colors = {
    primary: '#FFBC52',
    primaryLighter: '#FFD699',
    secondary: '#47A9FF',
    background: '#001426',
    backgroundLighter: '#001B33',
    backgroundDarker: '#000C17',
    foreground: '#FFF5E6',
    red: '#F86262',
    green: '#1BC554',
    blue: '#47A9FF',
    pink: '#F2699E',
    purple: '#B469F2',
}

mermaid.initialize({
    startOnLoad: false,
    // https://mermaid.ai/open-source/config/theming.html
    theme: "base",
    themeVariables: {
        fontFamily: '"Alata", sans-serif',
        darkMode: true,
        background: colors.backgroundLighter,
        mainBkg: colors.primary,
        mainTextColor: colors.background,
        primaryColor: colors.primary,
        primaryTextColor: colors.background,
        primaryBorderColor: colors.primary,
        secondaryColor: colors.secondary,
        secondaryTextColor: colors.background,
        secondaryBorderColor: colors.secondary,
        tertiaryColor: colors.backgroundLighter,
        tertiaryTextColor: colors.foreground,
        tertiaryBorderColor: colors.purple,
        lineColor: colors.primary,
        textColor: colors.foreground,
        nodeBkg: colors.primary,
        nodeBorder: colors.primary,
        nodeTextColor: colors.background,
        clusterBkg: colors.backgroundLighter,
        clusterBorder: colors.purple,
        defaultBkg: colors.backgroundLighter,
        titleColor: colors.foreground,
        edgeLabelBackground: colors.backgroundLighter,
        /* Sequence diagrams */
        actorBkg: colors.primary,
        actorBorder: colors.primaryLighter,
        signalColor: colors.foreground,
        signalTextColor: colors.foreground,
        loopTextColor: colors.purple,
        labelBoxBorderColor: colors.purple,
        labelBoxBkgColor: colors.purple,
        /* Notes */
        noteBkgColor: colors.purple,
        noteTextColor: colors.background,
        noteBorderColor: colors.purple,
        /* Error messages */
        errorBkgColor: colors.red,
        errorTextColor: colors.primary,
    }
});

const source = document.getElementById('source');
const errorDiv = document.getElementById('error');
const graphDiv = document.getElementById('graphDiv');
const minimizeBtn = document.getElementById('minimizeBtn');
const expandBtn = document.getElementById('expandBtn');
const editorPane = document.getElementById('editorPane');
const pasteBtn = document.getElementById('pasteBtn');
const resizer = document.getElementById('resizer');
const examplesSelect = document.getElementById('examples');
const loadExampleBtn = document.getElementById('loadExampleBtn');
const zoomSelect = document.getElementById('zoomSelect');

examplesSelect.innerHTML = '';
EXAMPLES.forEach(example => {
    const option = document.createElement('option');
    option.value = example;
    option.textContent = example;
    examplesSelect.appendChild(option);
});

const uint8ToBase64 = (u8Arr) => {
    const CHUNK_SIZE = 0x8000;
    let index = 0;
    let length = u8Arr.length;
    let result = '';
    while (index < length) {
        result += String.fromCharCode.apply(null, u8Arr.subarray(index, Math.min(index + CHUNK_SIZE, length)));
        index += CHUNK_SIZE;
    }
    return btoa(result).replace(/\+/g, '-').replace(/\//g, '_');
};

const serialize = (code) => {
    const data = new TextEncoder().encode(code);
    const compressed = pako.deflate(data, { level: 9 });
    return uint8ToBase64(compressed);
};

const deserialize = (state) => {
    const str = atob(state.replace(/-/g, '+').replace(/_/g, '/'));
    const len = str.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = str.charCodeAt(i);
    }
    const data = pako.inflate(bytes);
    return new TextDecoder().decode(data);
};

async function render() {
    const code = source.value;
    localStorage.setItem(SAVED_INPUT_KEY, code);
    window.location.hash = `pako:${serialize(code)}`;
    try {
        await mermaid.parse(code);
        errorDiv.style.display = 'none';
        errorDiv.textContent = '';
        
        const { svg } = await mermaid.render('mermaid-svg', code);
        graphDiv.innerHTML = svg;
        graphDiv.firstElementChild.style = ''
    } catch (e) {
        errorDiv.style.display = 'block';
        let msg = e.message;
        if (e.hash && e.hash.loc) {
            msg = `Error at line ${e.hash.loc.first_line}, column ${e.hash.loc.first_column}:\n` + msg;
        }
        errorDiv.textContent = msg;
    }
};

let renderTimeout;
source.addEventListener('input', () => {
    clearTimeout(renderTimeout);
    renderTimeout = setTimeout(render, 300);
});

source.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
        e.preventDefault();
        const start = source.selectionStart;
        const end = source.selectionEnd;
        const value = source.value;
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        let effectiveEnd = end;
        if (end > start && value.charAt(end - 1) === '\n') {
            effectiveEnd = end - 1;
        }
        const lineEnd = value.indexOf('\n', effectiveEnd);
        const endLinePos = lineEnd === -1 ? value.length : lineEnd;

        if (e.shiftKey) {
            const linesText = value.substring(lineStart, endLinePos);
            const lines = linesText.split('\n');
            let modified = false;
            const newLines = lines.map(line => {
                if (line.startsWith(INDENTATION)) {
                    modified = true;
                    return line.substring(INDENTATION.length);
                }
                return line;
            });

            if (modified) {
                const newText = newLines.join('\n');
                source.value = value.substring(0, lineStart) + newText + value.substring(endLinePos);
                if (start === end) {
                    source.selectionStart = source.selectionEnd = Math.max(lineStart, start - INDENTATION.length);
                } else {
                    source.selectionStart = lineStart;
                    source.selectionEnd = lineStart + newText.length;
                }
                render();
            }
        } else if (start !== end && value.substring(start, end).includes('\n')) {
            const linesText = value.substring(lineStart, endLinePos);
            const lines = linesText.split('\n');
            const newLines = lines.map(line => INDENTATION + line);
            const newText = newLines.join('\n');
            source.value = value.substring(0, lineStart) + newText + value.substring(endLinePos);
            source.selectionStart = lineStart;
            source.selectionEnd = lineStart + newText.length;
            render();
        } else {
            source.value = value.substring(0, start) + INDENTATION + value.substring(end);
            source.selectionStart = source.selectionEnd = start + INDENTATION.length;
            render();
        }
    }
});

zoomSelect.addEventListener('change', () => {
    console.log('zoomSelect.value', zoomSelect.value)
    if (zoomSelect.value === 'fit') {
        graphDiv.classList.add('fit');
    } else {
        graphDiv.classList.remove('fit');
    }
});
zoomSelect.dispatchEvent(new Event('change'));

minimizeBtn.addEventListener('click', () => {
    editorPane.classList.add('collapsed');
    expandBtn.style.display = 'block';
});

expandBtn.addEventListener('click', () => {
    editorPane.classList.remove('collapsed');
    expandBtn.style.display = 'none';
});

pasteBtn.addEventListener('click', async () => {
    try {
        const text = await navigator.clipboard.readText();
        source.value = text;
        render();
    } catch (err) {
        console.error('Failed to read clipboard contents: ', err);
    }
});

loadExampleBtn.addEventListener('click', async () => {
    if (confirm('Are you sure you want to load a new example? Your current changes will be lost.')) {
        try {
            const response = await fetch(`examples/${examplesSelect.value}.mmd`);
            if (!response.ok) throw new Error('Failed to load example');
            const text = await response.text();
            source.value = text;
            render();
        } catch (err) {
            console.error('Failed to load example: ', err);
        }
    }
});

let isResizing = false;

resizer.addEventListener('mousedown', (e) => {
    isResizing = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
});

document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    editorPane.style.width = `${e.clientX}px`;
});

document.addEventListener('mouseup', () => {
    isResizing = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
});

const savedInput = localStorage.getItem(SAVED_INPUT_KEY);
let initialCode = EXAMPLE;

if (window.location.hash.startsWith('#pako:')) {
    try {
        const hash = window.location.hash.substring(6);
        const decoded = deserialize(hash);
        let code = decoded;
        try {
            const json = JSON.parse(decoded);
            if (json.code) code = json.code;
        } catch {}

        if (savedInput && savedInput !== code) {
            if (confirm('Load diagram from URL? This will overwrite your local changes.')) {
                initialCode = code;
            } else {
                initialCode = savedInput;
            }
        } else {
            initialCode = code;
        }
    } catch (e) {
        console.error('Failed to decode URL hash', e);
        if (savedInput) initialCode = savedInput;
    }
} else if (savedInput) {
    initialCode = savedInput;
}

source.value = initialCode;

// Initial render
render();