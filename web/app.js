const apiBaseURL = '/api';

const promptEl = document.getElementById('prompt');
const modelEl = document.getElementById('model');
const modelPicker = document.getElementById('modelPicker');
const modelTrigger = document.getElementById('modelTrigger');
const modelValueEl = document.getElementById('modelValue');
const modelPop = document.getElementById('modelPop');
const modelSearch = document.getElementById('modelSearch');
const modelList = document.getElementById('modelList');
const modelCount = document.getElementById('modelCount');
const modelRefresh = document.getElementById('modelRefresh');
const modelRefreshText = document.getElementById('modelRefreshText');
const modelHint = document.getElementById('modelHint');
const documentEl = document.getElementById('document');
const documentStatsEl = document.getElementById('documentStats');
const namesEl = document.getElementById('names');
const uploadZone = document.getElementById('uploadZone');
const namesLoadingEl = document.getElementById('namesLoading');
const nameMappingEl = document.getElementById('nameMapping');
const parseErrorEl = document.getElementById('parseError');
const translateBtn = document.getElementById('translateBtn');
const translateBtnText = document.getElementById('translateBtnText');
const downloadBtn = document.getElementById('downloadBtn');
const downloadBtnText = document.getElementById('downloadBtnText');
const chaptersEl = document.getElementById('chapters');
const openReaderBtn = document.getElementById('openReaderBtn');
const readerEl = document.getElementById('reader');
const readerBackBtn = document.getElementById('readerBackBtn');
const readerPrevBtn = document.getElementById('readerPrevBtn');
const readerNextBtn = document.getElementById('readerNextBtn');
const readerChapterSelect = document.getElementById('readerChapterSelect');
const readerCounter = document.getElementById('readerCounter');
const readerTitle = document.getElementById('readerTitle');
const readerStatus = document.getElementById('readerStatus');
const readerBody = document.getElementById('readerBody');
const readerSourcePane = document.getElementById('readerSourcePane');
const readerTargetPane = document.getElementById('readerTargetPane');
const readerSource = document.getElementById('readerSource');
const readerTarget = document.getElementById('readerTarget');
const readerSourceMeta = document.getElementById('readerSourceMeta');
const readerTargetMeta = document.getElementById('readerTargetMeta');
const readerFootInfo = document.getElementById('readerFootInfo');
const readerFontDown = document.getElementById('readerFontDown');
const readerFontUp = document.getElementById('readerFontUp');
const readerCopyBtn = document.getElementById('readerCopyBtn');
const readerRegenBtn = document.getElementById('readerRegenBtn');
const readerDownloadBtn = document.getElementById('readerDownloadBtn');
const readerDownloadBtnText = document.getElementById('readerDownloadBtnText');
const readerViewButtons = Array.from(document.querySelectorAll('.reader-view-toggle button'));
const chaptersSummaryEl = document.getElementById('chaptersSummary');
const toastContainer = document.getElementById('toastContainer');
const workspaceStatus = document.getElementById('workspaceStatus');

let nameMapping = [];
let translated = false;
let translateID;
let chapters = [];
let chapterEls = [];
let translatingAll = false;

let models = [];
let filteredModels = [];
let modelError = '';
let pickerOpen = false;
let activeModelIndex = 0;
let needsConfig = false;
let isDesktop = false;
let readerOpen = false;
let readerIndex = 0;
let readerView = 'both';
let readerLastSourceKey = '';
let readerLastTargetKey = '';
let readerLastIndex = -1;
let readerSize = 16;
try {
    const savedSize = parseInt(localStorage.getItem('translate-ai.readerSize') || '', 10);
    if (Number.isFinite(savedSize) && savedSize >= 12 && savedSize <= 24) readerSize = savedSize;
    const savedView = localStorage.getItem('translate-ai.readerView');
    if (savedView === 'both' || savedView === 'source' || savedView === 'translation') readerView = savedView;
} catch (e) { /* storage unavailable */ }

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
}

function applyReaderSize() {
    readerBody.style.setProperty('--reader-size', readerSize + 'px');
}

function showToast(message, type = 'info', duration = 3000) {
    if (!message) return;
    while (toastContainer.children.length >= 4) {
        toastContainer.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', 'status');
    el.textContent = message;
    toastContainer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => el.remove(), 220);
    }, duration);
}

function updateDocumentStats() {
    const text = documentEl.value;
    const chars = text.length;
    const lines = text.trim() ? text.split(/\r?\n/).filter(line => line.trim()).length : 0;
    documentStatsEl.textContent = `${chars.toLocaleString()} characters · ${lines} line${lines === 1 ? '' : 's'}`;
}

/* ---------------- Model picker ---------------- */

function updateModelDisplay() {
    const current = modelEl.value.trim();
    modelValueEl.textContent = current || 'Select model';
    modelValueEl.classList.toggle('muted', !current);

    if (needsConfig) {
        modelHint.textContent = 'Set API Base URL and API key in Settings';
    } else if (modelError) {
        modelHint.textContent = '⚠ ' + modelError;
    } else if (!current) {
        modelHint.textContent = 'Please choose a model';
    } else if (!models.length || models.includes(current)) {
        modelHint.textContent = models.length ? `${models.length} models available` : '';
    } else {
        modelHint.textContent = '⚠ Model not in /v1/models list, still requested by this name';
    }
}

function setActiveModel(idx, scroll = true) {
    if (!filteredModels.length) return;
    activeModelIndex = (idx + filteredModels.length) % filteredModels.length;
    const items = modelList.querySelectorAll('.picker-item');
    items.forEach((el, i) => el.classList.toggle('active', i === activeModelIndex));
    const active = items[activeModelIndex];
    if (active && scroll) active.scrollIntoView({block: 'nearest'});
}

function renderModelList() {
    const terms = modelSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    filteredModels = models.filter(m => terms.every(t => m.toLowerCase().includes(t)));
    modelCount.textContent = models.length ? `${filteredModels.length}/${models.length}` : '';
    if (activeModelIndex >= filteredModels.length) {
        activeModelIndex = Math.max(0, filteredModels.length - 1);
    }

    modelList.innerHTML = '';
    if (!filteredModels.length) {
        const empty = document.createElement('div');
        empty.className = 'picker-empty';
        empty.textContent = needsConfig ? 'Configure API settings first' : modelError ? modelError : models.length ? 'No matching models' : 'Loading models…';
        modelList.appendChild(empty);
        return;
    }

    filteredModels.forEach((model, idx) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'picker-item';
        if (model === modelEl.value.trim()) item.classList.add('selected');
        if (idx === activeModelIndex) item.classList.add('active');
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', model === modelEl.value.trim() ? 'true' : 'false');

        const label = document.createElement('span');
        label.textContent = model;
        item.appendChild(label);
        if (model === modelEl.value.trim()) {
            const check = document.createElement('span');
            check.className = 'picker-check';
            check.setAttribute('aria-hidden', 'true');
            check.textContent = '✓';
            item.appendChild(check);
        }

        item.addEventListener('mouseenter', () => {
            if (activeModelIndex !== idx) setActiveModel(idx, false);
        });
        item.addEventListener('click', () => pickModel(model));
        modelList.appendChild(item);
    });
}

function openPicker() {
    pickerOpen = true;
    modelPop.hidden = false;
    modelTrigger.setAttribute('aria-expanded', 'true');
    modelSearch.value = '';
    activeModelIndex = 0;
    renderModelList();
    const selectedIdx = filteredModels.indexOf(modelEl.value.trim());
    if (selectedIdx >= 0) setActiveModel(selectedIdx, true);
    modelSearch.focus();
}

function closePicker() {
    pickerOpen = false;
    modelPop.hidden = true;
    modelTrigger.setAttribute('aria-expanded', 'false');
}

function pickModel(model) {
    modelEl.value = model;
    updateModelDisplay();
    closePicker();
}

async function loadConfigState() {
    try {
        const response = await fetch(apiBaseURL + '/config');
        const data = await response.json();
        if (data.code === 0 && data.body) {
            needsConfig = !data.body.base_url || !data.body.has_api_key;
        }
    } catch (e) { /* keep previous state */ }
    updateModelDisplay();
}

async function loadModels(announce = false) {
    if (needsConfig) {
        models = [];
        modelError = '';
        if (announce) {
            showToast('Configure API Base URL and API key in Settings first', 'error');
        }
        updateModelDisplay();
        if (pickerOpen) renderModelList();
        return;
    }
    modelRefresh.disabled = true;
    const prevLabel = modelRefreshText.textContent;
    modelRefreshText.textContent = 'Refreshing…';
    try {
        const response = await fetch(apiBaseURL + '/translate/models');
        const data = await response.json();
        if (data.code !== 0) {
            throw new Error(data.message || 'Failed to load models');
        }
        models = data.body?.models || [];
        modelError = '';
        const defaultModel = data.body?.default;
        if (!modelEl.value.trim() && defaultModel) {
            modelEl.value = defaultModel;
        }
        if (announce) {
            showToast(`Loaded ${models.length} models`, 'success', 1800);
        }
    } catch (e) {
        modelError = e.message || String(e);
        if (announce) {
            showToast('Failed to load models: ' + modelError, 'error');
        }
    } finally {
        modelRefresh.disabled = false;
        modelRefreshText.textContent = prevLabel || 'Refresh';
        updateModelDisplay();
        if (pickerOpen) renderModelList();
    }
}

modelTrigger.addEventListener('click', () => {
    if (pickerOpen) {
        closePicker();
    } else {
        openPicker();
    }
});
modelTrigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && !pickerOpen) {
        e.preventDefault();
        openPicker();
    }
});
modelSearch.addEventListener('input', () => {
    activeModelIndex = 0;
    renderModelList();
});
modelSearch.addEventListener('keydown', (e) => {
    if (!pickerOpen) return;
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveModel(activeModelIndex + 1);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveModel(activeModelIndex - 1);
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredModels[activeModelIndex]) pickModel(filteredModels[activeModelIndex]);
    } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePicker();
        modelTrigger.focus();
    } else if (e.key === 'Tab') {
        closePicker();
    }
});
modelRefresh.addEventListener('click', () => loadModels(true));
document.addEventListener('click', (e) => {
    if (pickerOpen && !modelPicker.contains(e.target)) {
        closePicker();
    }
});

/* ---------------- Translation ---------------- */

function setTranslated(value) {
    translated = value;
    downloadBtn.hidden = !translated;
    readerDownloadBtn.hidden = !translated;
    if (!translated) {
        downloadBtn.disabled = false;
        readerDownloadBtn.disabled = false;
    }
}

function setTranslatingAll(value) {
    translatingAll = value;
    translateBtn.disabled = value;
    translateBtn.classList.toggle('is-loading', value);
    translateBtnText.textContent = value ? 'Translating…' : 'Translate';
    chapters.forEach((_, idx) => updateChapter(idx));
    updateSummary();
    updateWorkspaceStatus();
}

async function sse(url, data, onEvent) {
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'text/event-stream',
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        let message = `HTTP ${response.status}`;
        try {
            const contentType = response.headers.get('content-type') || '';
            if (contentType.includes('json')) {
                const errBody = await response.json();
                if (errBody.message || errBody.error) message = errBody.message || errBody.error;
            } else {
                const text = await response.text();
                if (text) message = text.slice(0, 200);
            }
        } catch (e) { /* ignore body parse failure */ }
        throw new Error(message);
    }
    if (!response.body) {
        throw new Error('Empty response stream');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let eventName = '';
    let dataLines = [];

    const dispatch = () => {
        if (dataLines.length === 0 && !eventName) {
            return;
        }
        onEvent(eventName || '', dataLines.join('\n'));
        eventName = '';
        dataLines = [];
    };

    const processLine = (line) => {
        if (line === '') {
            dispatch();
            return;
        }
        if (line.startsWith(':')) {
            return;
        }
        const idx = line.indexOf(':');
        const field = idx === -1 ? line : line.slice(0, idx);
        let value = idx === -1 ? '' : line.slice(idx + 1);
        if (value.startsWith(' ')) {
            value = value.slice(1);
        }
        if (field === 'event') {
            eventName = value;
        } else if (field === 'data') {
            dataLines.push(value);
        }
    };

    while (true) {
        const {value, done} = await reader.read();
        if (done) {
            break;
        }
        buffer += decoder.decode(value, {stream: true});
        let nl;
        while ((nl = buffer.indexOf('\n')) >= 0) {
            let line = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            if (line.endsWith('\r')) {
                line = line.slice(0, -1);
            }
            processLine(line);
        }
    }

    buffer += decoder.decode();
    if (buffer.length > 0) {
        for (let line of buffer.split(/\r?\n/)) {
            if (line.endsWith('\r')) {
                line = line.slice(0, -1);
            }
            processLine(line);
        }
    }
    dispatch();
}

const CHINESE_NUMBERS = {
    '零': 0, '一': 1, '二': 2, '三': 3, '四': 4,
    '五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
    '十': 10, '百': 100, '千': 1000, '万': 10000,
};

function parseChineseNumber(s) {
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    let result = 0;
    let temp = 0;
    for (const ch of s) {
        const num = CHINESE_NUMBERS[ch];
        if (num === undefined) continue;
        if (num >= 10) {
            if (temp === 0) temp = 1;
            result += temp * num;
            temp = 0;
        } else {
            temp = num;
        }
    }
    if (temp > 0) result += temp;
    return result;
}

function parseChapterHeading(line) {
    let m = line.match(/^第\s*([一二三四五六七八九十百千万零\d]+)\s*章\s*(.*)$/);
    if (m) return {number: parseChineseNumber(m[1]), title: m[2].trim()};
    m = line.match(/^(\d+)\.?\s*(.*)$/);
    if (m) return {number: parseInt(m[1], 10), title: m[2].trim()};
    m = line.match(/^([一二三四五六七八九十百千万零\d]+|\d+)\s(.*)$/);
    if (m) return {number: parseChineseNumber(m[1]), title: m[2].trim()};
    return null;
}

// 与后端 pkg/parser 的章节切分规则保持一致，仅用于实时分段预览和给结果卡片补标题/原文
function parseChaptersPreview(text) {
    const lines = text.split('\n');
    const chapters = [];
    let current = null;
    for (const raw of lines) {
        const line = raw.trim();
        const heading = parseChapterHeading(line);
        if (heading) {
            if (current && current.text !== '') chapters.push(current);
            current = {number: heading.number, title: heading.title, text: ''};
        } else {
            if (!current) current = {number: 0, title: '', text: ''};
            if (current.text !== '') current.text += '\n\n';
            current.text += line;
        }
    }
    if (current && current.text !== '') chapters.push(current);
    return chapters;
}

function updatePreview() {
    if (translatingAll) return;
    if (readerOpen) closeReader();
    if (translated || translateID || chapters.some(c => c.translated_text)) {
        translateID = undefined;
        setTranslated(false);
    }
    const parsed = parseChaptersPreview(documentEl.value);
    chapters = parsed.map((c, idx) => ({
        number: c.number,
        title: c.title,
        text: c.text,
        translated_text: '',
        translating: false,
        status: 'preview',
        collapsed: idx !== 0,
    }));
    chapterEls = [];
    renderChapters();
    updateSummary();
}

function handlerEvent(event, data) {
    switch (event) {
        case 'split': {
            const splitRes = JSON.parse(data);
            const previous = chapters;
            chapters = [];
            chapterEls = [];
            for (let i = 0; i < splitRes.chapter_count; i++) {
                const src = previous[i] || {};
                chapters.push({
                    number: src.number || 0,
                    title: src.title || '',
                    text: src.text || '',
                    translated_text: '',
                    translating: true,
                    status: 'translating',
                    collapsed: typeof src.collapsed === 'boolean' ? src.collapsed : i !== 0,
                });
            }
            renderChapters();
            break;
        }
        case 'translate_id':
            translateID = data;
            break;
        case 'raw': {
            const rawRes = JSON.parse(data);
            const chapter = chapters[rawRes.index];
            if (!chapter) break;
            chapter.number = rawRes.data.number;
            chapter.title = rawRes.data.title;
            chapter.text = rawRes.data.text;
            updateChapter(rawRes.index);
            break;
        }
        case 'chunk': {
            const chunkRes = JSON.parse(data);
            const chapter = chapters[chunkRes.index];
            if (!chapter) break;
            if (chunkRes.type === 'error') {
                chapter.translated_text += chunkRes.data || '';
                chapter.translating = false;
                chapter.status = 'error';
            } else if (chunkRes.type === 'done') {
                chapter.translating = false;
                chapter.status = 'done';
            } else {
                chapter.translated_text += chunkRes.data || '';
            }
            updateChapter(chunkRes.index);
            break;
        }
        case 'error': {
            showToast(data || 'Translation failed', 'error', 5000);
            break;
        }
    }
}

function chapterTitle(chapter, idx) {
    const number = chapter.number || (idx + 1);
    const title = chapter.title || '';
    const dot = title.length ? '.' : '';
    return `Chapter ${number}${dot} ${title}`.trim();
}

const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
const ICON_REGEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.9-3.9L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.9 3.9L21 15"/><path d="M21 20v-5h-5"/></svg>';

function renderEmptyState() {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = '<div class="empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></svg></div><h3>No translation yet</h3><p>Paste text in the Source pane and press Translate.<br>Chapters stream in here as they finish.</p>';
    chaptersEl.appendChild(empty);
}

function renderSkeleton() {
    const wrap = document.createElement('div');
    wrap.className = 'skeleton-list';
    for (let i = 0; i < 3; i++) {
        const card = document.createElement('div');
        card.className = 'skeleton-card';
        card.innerHTML = '<div class="skeleton-line w-40"></div><div class="skeleton-line w-90"></div><div class="skeleton-line w-70"></div>';
        wrap.appendChild(card);
    }
    chaptersEl.appendChild(wrap);
}

function renderChapters() {
    chaptersEl.innerHTML = '';
    chapterEls = [];

    if (!chapters.length) {
        if (translatingAll) {
            renderSkeleton();
        } else {
            renderEmptyState();
        }
        updateSummary();
        return;
    }

    chapters.forEach((chapter, idx) => {
        const el = document.createElement('div');
        el.className = 'chapter';

        const head = document.createElement('div');
        head.className = 'chapter-head';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'chapter-heading';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'chapter-toggle';
        toggleBtn.setAttribute('aria-label', 'Toggle chapter content');
        toggleBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
        toggleBtn.addEventListener('click', () => toggleChapter(idx));

        const titleEl = document.createElement('div');
        titleEl.className = 'chapter-title';
        titleEl.title = 'Open in side-by-side reader';
        titleEl.addEventListener('click', () => openReader(idx));

        const badgeEl = document.createElement('span');
        badgeEl.className = 'chapter-status';

        titleWrap.appendChild(toggleBtn);
        titleWrap.appendChild(titleEl);
        titleWrap.appendChild(badgeEl);

        const actions = document.createElement('div');
        actions.className = 'chapter-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'chapter-action';
        copyBtn.innerHTML = ICON_COPY + '<span>Copy</span>';
        const copyBtnText = copyBtn.querySelector('span');
        copyBtn.addEventListener('click', () => copyChapter(idx, copyBtn));

        const regenBtn = document.createElement('button');
        regenBtn.type = 'button';
        regenBtn.className = 'chapter-action';
        regenBtn.innerHTML = ICON_REGEN + '<span>Regenerate</span>';
        const regenBtnText = regenBtn.querySelector('span');
        regenBtn.addEventListener('click', () => reTranslateDocument(idx));

        actions.appendChild(copyBtn);
        actions.appendChild(regenBtn);

        head.appendChild(titleWrap);
        head.appendChild(actions);

        const body = document.createElement('div');
        body.className = 'chapter-body';

        const sourceEl = document.createElement('div');
        sourceEl.className = 'chapter-source';

        const translatedWrap = document.createElement('div');
        translatedWrap.className = 'chapter-translated';

        const translatedTextEl = document.createElement('span');
        const dotEl = document.createElement('span');
        dotEl.className = 'dot scale-animation';

        translatedWrap.appendChild(translatedTextEl);
        translatedWrap.appendChild(dotEl);

        body.appendChild(sourceEl);
        body.appendChild(translatedWrap);

        el.appendChild(head);
        el.appendChild(body);
        chaptersEl.appendChild(el);

        chapterEls.push({titleEl, toggleBtn, badgeEl, copyBtn, copyBtnText, regenBtn, regenBtnText, sourceEl, translatedTextEl, dotEl, translatedWrap, bodyEl: body});
        updateChapter(idx);
    });
    if (readerOpen) syncReaderChapters();
    updateSummary();
}

function toggleChapter(idx) {
    const chapter = chapters[idx];
    if (!chapter) return;
    chapter.collapsed = !chapter.collapsed;
    updateChapter(idx);
}

function updateChapter(idx) {
    const chapter = chapters[idx];
    const els = chapterEls[idx];
    if (!chapter || !els) {
        return;
    }
    const status = chapter.status || (chapter.translating ? 'translating' : '');
    const isPreview = status === 'preview';
    els.titleEl.textContent = chapterTitle(chapter, idx);
    els.sourceEl.textContent = chapter.text || '';
    els.translatedTextEl.textContent = chapter.translated_text || '';
    els.dotEl.hidden = !chapter.translating;

    els.badgeEl.hidden = !status;
    els.badgeEl.className = `chapter-status status-${status || 'pending'}`;
    els.badgeEl.textContent = status === 'translating' ? 'Translating' : status === 'done' ? 'Done' : status === 'error' ? 'Failed' : status === 'preview' ? 'Preview' : 'Queued';

    els.translatedWrap.hidden = isPreview;
    els.translatedWrap.classList.toggle('is-error', status === 'error');
    els.copyBtn.hidden = isPreview;
    els.regenBtn.hidden = isPreview;
    els.copyBtn.disabled = !chapter.translated_text;
    els.regenBtn.disabled = chapter.translating || translatingAll;
    els.regenBtnText.textContent = chapter.translating ? 'Regenerating…' : 'Regenerate';
    const card = els.titleEl.closest('.chapter');
    if (card) {
        card.classList.toggle('is-preview', isPreview);
        card.classList.toggle('is-collapsed', !!chapter.collapsed);
    }
    if (els.bodyEl) els.bodyEl.hidden = !!chapter.collapsed;
    if (els.toggleBtn) {
        els.toggleBtn.classList.toggle('collapsed', !!chapter.collapsed);
        els.toggleBtn.setAttribute('aria-expanded', chapter.collapsed ? 'false' : 'true');
    }
    updateSummary();
    if (readerOpen && readerIndex === idx) updateReader();
}

function syncReaderChapters() {
    if (!readerOpen) return;
    if (!chapters.length) {
        closeReader();
        return;
    }
    if (readerIndex >= chapters.length) readerIndex = chapters.length - 1;
    if (readerIndex < 0) readerIndex = 0;
    readerChapterSelect.innerHTML = '';
    chapters.forEach((chapter, idx) => {
        const option = document.createElement('option');
        option.value = String(idx);
        option.textContent = chapterTitle(chapter, idx);
        readerChapterSelect.appendChild(option);
    });
    readerChapterSelect.value = String(readerIndex);
}

function openReader(idx = 0) {
    if (!chapters.length) return;
    readerIndex = Math.max(0, Math.min(chapters.length - 1, idx));
    readerOpen = true;
    readerEl.hidden = false;
    document.body.classList.add('reader-open');
    applyReaderSize();
    setReaderView(readerView);
    syncReaderChapters();
    updateReader();
}

function closeReader() {
    readerOpen = false;
    readerEl.hidden = true;
    document.body.classList.remove('reader-open');
}

function goReader(idx) {
    if (!chapters.length) return;
    readerIndex = Math.max(0, Math.min(chapters.length - 1, idx));
    readerChapterSelect.value = String(readerIndex);
    updateReader();
}

function setReaderView(view) {
    const valid = view === 'source' || view === 'translation' ? view : 'both';
    readerView = valid;
    readerBody.classList.toggle('single', valid !== 'both');
    readerSourcePane.hidden = valid === 'translation';
    readerTargetPane.hidden = valid === 'source';
    readerViewButtons.forEach(btn => btn.classList.toggle('on', btn.dataset.view === valid));
    try { localStorage.setItem('translate-ai.readerView', valid); } catch (e) { /* ignore */ }
}

function splitReaderParagraphs(text) {
    return String(text || '').replace(/\r\n/g, '\n').split(/\n+/).map(line => line.trim()).filter(Boolean);
}

function updateReader() {
    if (!readerOpen) return;
    if (!chapters.length) {
        closeReader();
        return;
    }
    if (readerChapterSelect.options.length !== chapters.length) {
        syncReaderChapters();
    }
    if (readerIndex >= chapters.length) readerIndex = chapters.length - 1;
    if (readerIndex < 0) readerIndex = 0;

    const chapter = chapters[readerIndex];
    const status = chapter.status || (chapter.translating ? 'translating' : '');
    readerChapterSelect.value = String(readerIndex);
    readerTitle.textContent = chapterTitle(chapter, readerIndex);
    readerCounter.textContent = `${readerIndex + 1} / ${chapters.length}`;
    readerPrevBtn.disabled = readerIndex <= 0;
    readerNextBtn.disabled = readerIndex >= chapters.length - 1;

    readerStatus.hidden = !status;
    readerStatus.className = `chapter-status status-${status || 'pending'}`;
    readerStatus.textContent = status === 'translating' ? 'Translating' : status === 'done' ? 'Done' : status === 'error' ? 'Failed' : status === 'preview' ? 'Preview' : 'Queued';

    const source = chapter.text || '';
    const target = chapter.translated_text || '';
    const sourceParas = splitReaderParagraphs(source);
    const targetParas = splitReaderParagraphs(target);

    if (readerLastIndex !== readerIndex) {
        readerLastIndex = readerIndex;
        readerLastSourceKey = '';
        readerLastTargetKey = '';
        readerSource.scrollTop = 0;
        readerTarget.scrollTop = 0;
    }

    readerSourceMeta.textContent = source ? `${source.length.toLocaleString()} chars · ${sourceParas.length} paragraph${sourceParas.length === 1 ? '' : 's'}` : '';
    let targetMeta = '';
    if (target) {
        targetMeta = `${target.length.toLocaleString()} chars · ${targetParas.length} paragraph${targetParas.length === 1 ? '' : 's'}`;
        if (sourceParas.length && targetParas.length !== sourceParas.length) {
            targetMeta += ` (source ${sourceParas.length})`;
        }
    }
    readerTargetMeta.textContent = targetMeta;

    const sourceKey = `${readerIndex}|${source}`;
    if (sourceKey !== readerLastSourceKey) {
        readerSource.innerHTML = sourceParas.length
            ? sourceParas.map((para, idx) => `<p data-p="${idx}">${escapeHtml(para)}</p>`).join('')
            : '<p class="reader-muted">No content</p>';
        readerLastSourceKey = sourceKey;
    }

    const targetKey = [readerIndex, target, status, chapter.translating ? 1 : 0].join('|');
    if (targetKey !== readerLastTargetKey) {
        const atBottom = readerTarget.scrollTop + readerTarget.clientHeight >= readerTarget.scrollHeight - 40;
        let html = '';
        if (targetParas.length) {
            html = targetParas.map((para, idx) => {
                const caret = chapter.translating && idx === targetParas.length - 1 ? '<span class="reader-caret">▍</span>' : '';
                return `<p data-p="${idx}">${escapeHtml(para)}${caret}</p>`;
            }).join('');
        } else if (chapter.translating) {
            html = '<p class="reader-muted"><span class="reader-spinner"></span>Waiting for model response…</p>';
        } else if (status === 'error') {
            html = '<p class="reader-muted">Translation failed.</p>';
        } else if (status === 'preview') {
            html = '<p class="reader-muted">Not translated yet. Click Translate to start.</p>';
        } else {
            html = '<p class="reader-muted">No translation yet.</p>';
        }
        readerTarget.innerHTML = html;
        readerTarget.classList.toggle('is-error', status === 'error' && targetParas.length > 0);
        readerLastTargetKey = targetKey;
        if (atBottom) readerTarget.scrollTop = readerTarget.scrollHeight;
    }

    readerFootInfo.textContent = target
        ? `${sourceParas.length} source paragraph${sourceParas.length === 1 ? '' : 's'} · ${targetParas.length} translated`
        : `${sourceParas.length} source paragraph${sourceParas.length === 1 ? '' : 's'}`;

    readerCopyBtn.disabled = !target;
    readerRegenBtn.disabled = chapter.translating || translatingAll || status === 'preview';
    readerRegenBtn.textContent = chapter.translating ? 'Regenerating…' : 'Regenerate';
    readerDownloadBtn.hidden = !translated;
    readerDownloadBtn.disabled = downloadBtn.disabled;
    readerDownloadBtnText.textContent = downloadBtnText.textContent;
}

function updateWorkspaceStatus() {
    if (!workspaceStatus) return;
    const active = translatingAll || chapters.some(c => c.translating);
    const failed = chapters.some(c => c.status === 'error');
    let text = 'Ready';
    let cls = 'status-ready';
    if (active) {
        text = 'Translating';
        cls = 'status-busy';
    } else if (chapters.length && chapters.every(c => c.status === 'preview')) {
        text = 'Ready';
        cls = 'status-ready';
    } else if (chapters.length && failed) {
        text = 'Completed with errors';
        cls = 'status-error';
    } else if (chapters.length) {
        text = 'Completed';
        cls = 'status-done';
    }
    workspaceStatus.textContent = text;
    workspaceStatus.className = 'status-pill ' + cls;
}

function updateSummary() {
    if (!chapters.length) {
        chaptersSummaryEl.hidden = true;
        chaptersSummaryEl.textContent = '';
        openReaderBtn.hidden = true;
        updateWorkspaceStatus();
        return;
    }
    openReaderBtn.hidden = false;
    const total = chapters.length;
    const done = chapters.filter(c => c.status === 'done').length;
    const failed = chapters.filter(c => c.status === 'error').length;
    const active = chapters.filter(c => c.translating).length;
    const allPreview = chapters.every(c => c.status === 'preview');
    let text = `${total} chapter${total > 1 ? 's' : ''}`;
    if (allPreview) {
        text += ` · preview`;
    } else if (active > 0) {
        text += ` · ${done}/${total} finished · translating…`;
    } else if (failed > 0) {
        text += ` · ${done} finished · ${failed} failed`;
    } else {
        text += ` · all finished`;
    }
    chaptersSummaryEl.textContent = text;
    chaptersSummaryEl.hidden = false;
    updateWorkspaceStatus();
}

async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('Copy failed');
}

async function copyChapter(idx, btn) {
    const chapter = chapters[idx];
    if (!chapter || !chapter.translated_text) return;
    try {
        await copyText(chapter.translated_text);
        const label = btn.querySelector('span');
        if (label) {
            const prev = label.textContent;
            label.textContent = 'Copied';
            setTimeout(() => {
                if (label.textContent === 'Copied') label.textContent = prev;
            }, 1200);
        }
        showToast('Chapter copied', 'success', 1600);
    } catch (e) {
        showToast('Copy failed: ' + (e.message || e), 'error');
    }
}

/* ---------------- Name mapping ---------------- */

function renderNameMapping(errorMessage = '') {
    nameMappingEl.innerHTML = '';
    for (const mapping of nameMapping) {
        const chip = document.createElement('div');
        chip.className = 'chip';
        chip.textContent = `@${mapping.original_name} (${mapping.new_name})`;
        nameMappingEl.appendChild(chip);
    }
    parseErrorEl.textContent = errorMessage || '';
    parseErrorEl.hidden = !errorMessage;
}

async function detectDesktopMode() {
    try {
        const response = await fetch(apiBaseURL + '/version');
        const data = await response.json();
        if (data.code === 0 && data.body?.desktop) {
            isDesktop = true;
            document.body.classList.add('desktop-mode');
        }
    } catch (e) { /* ignore */ }
}

async function pickNamesNative() {
    namesLoadingEl.hidden = false;
    parseErrorEl.hidden = true;
    parseErrorEl.textContent = '';
    try {
        const response = await fetch(apiBaseURL + '/translate/pick_names', {method: 'POST'});
        let data;
        try {
            data = await response.json();
        } catch (e) {
            throw new Error(`HTTP ${response.status}`);
        }
        if (data.message === 'cancelled') {
            return;
        }
        if (data.code !== 0) {
            nameMapping.splice(0);
            renderNameMapping(data.message || 'Failed to parse name mapping');
            showToast(data.message || 'Failed to parse name mapping', 'error');
            return;
        }
        nameMapping.splice(0, nameMapping.length, ...(data.body || []));
        renderNameMapping();
        showToast(`Loaded ${nameMapping.length} name mapping${nameMapping.length === 1 ? '' : 's'}`, 'success', 2000);
    } catch (e) {
        nameMapping.splice(0);
        renderNameMapping(e.message || String(e));
        showToast('Failed to parse name mapping: ' + (e.message || e), 'error');
    } finally {
        namesLoadingEl.hidden = true;
    }
}

async function handleFileChange(event) {
    const target = event.target;
    const fileInput = target.files && target.files.length > 0 ? target.files[0] : null;
    if (!fileInput) {
        return;
    }

    namesEl.disabled = true;
    namesLoadingEl.hidden = false;
    parseErrorEl.hidden = true;
    parseErrorEl.textContent = '';

    try {
        const formData = new FormData();
        formData.append('file', fileInput);

        const response = await fetch(apiBaseURL + '/translate/parse_names', {
            method: 'POST',
            body: formData,
        });

        let data;
        try {
            data = await response.json();
        } catch (e) {
            throw new Error(`HTTP ${response.status}`);
        }

        nameMapping.splice(0);
        if (data.code === 0) {
            nameMapping.push(...(data.body || []));
            renderNameMapping();
            showToast(`Loaded ${nameMapping.length} name mapping${nameMapping.length === 1 ? '' : 's'}`, 'success', 2000);
        } else {
            renderNameMapping(data.message || 'Failed to parse name mapping');
            showToast(data.message || 'Failed to parse name mapping', 'error');
        }
    } catch (e) {
        nameMapping.splice(0);
        renderNameMapping(e.message || String(e));
        showToast('Failed to parse name mapping: ' + (e.message || e), 'error');
    } finally {
        namesEl.disabled = false;
        namesLoadingEl.hidden = true;
        namesEl.value = '';
    }
}

/* ---------------- Main actions ---------------- */

async function translateDocument() {
    if (translatingAll) return;

    if (needsConfig) {
        showToast('Configure API Base URL and API key in Settings first', 'error');
        openConfigModal();
        return;
    }

    const documentValue = documentEl.value;
    if (!documentValue.trim()) {
        showToast('Please enter document content first', 'error');
        documentEl.focus();
        return;
    }

    setTranslated(false);
    translateID = undefined;
    const parsedPreview = parseChaptersPreview(documentValue);
    const previousCollapsed = chapters.map(c => !!c.collapsed);
    const keepCollapsed = previousCollapsed.length === parsedPreview.length;
    chapters = parsedPreview.map((c, idx) => ({
        number: c.number,
        title: c.title,
        text: c.text,
        translated_text: '',
        translating: true,
        status: 'translating',
        collapsed: keepCollapsed ? previousCollapsed[idx] : idx !== 0,
    }));
    chapterEls = [];
    setTranslatingAll(true);
    renderChapters();
    chaptersSummaryEl.hidden = false;
    chaptersSummaryEl.textContent = 'Preparing document…';
    if (chapters.length) openReader(0);

    try {
        await sse(apiBaseURL + '/translate', {
            prompt: promptEl.value,
            model: modelEl.value,
            name_mapping: nameMapping,
            document: documentValue,
        }, handlerEvent);

        if (translateID) setTranslated(true);
        showToast('Translation finished', 'success', 2200);
    } catch (e) {
        showToast('Translation failed: ' + (e.message || e), 'error', 5000);
    } finally {
        chapters.forEach(chapter => {
            if (chapter.translating) {
                chapter.translating = false;
                chapter.status = 'error';
            }
        });
        setTranslatingAll(false);
        if (!chapters.length) renderChapters();
        chapters.forEach((_, idx) => updateChapter(idx));
        updateSummary();
    }
}

function downloadFileWithPOST(url, data, filename) {
    return fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
    })
        .then(response => {
            if (!response.ok) {
                throw new Error('Network error');
            }
            return response.blob();
        })
        .then(blob => {
            const downloadUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = downloadUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(downloadUrl);
            document.body.removeChild(a);
        });
}

async function saveDocumentDesktop() {
    downloadBtn.disabled = true;
    readerDownloadBtn.disabled = true;
    const prevLabel = downloadBtnText.textContent;
    downloadBtnText.textContent = 'Saving…';
    readerDownloadBtnText.textContent = 'Saving…';
    try {
        const response = await fetch(apiBaseURL + '/translate/save', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({translate_id: translateID}),
        });
        let data;
        try {
            data = await response.json();
        } catch (e) {
            throw new Error(`HTTP ${response.status}`);
        }
        if (data.message === 'cancelled') return;
        if (data.code !== 0) throw new Error(data.message || 'Save failed');
        showToast(`Saved to ${data.body?.path || 'file'}`, 'success', 5000);
    } catch (e) {
        showToast('Save failed: ' + (e.message || e), 'error', 5000);
    } finally {
        downloadBtn.disabled = false;
        readerDownloadBtn.disabled = false;
        downloadBtnText.textContent = prevLabel || 'Download';
        readerDownloadBtnText.textContent = prevLabel || 'Download';
    }
}

async function downloadDocument() {
    if (!translateID) {
        showToast('Nothing to download yet', 'error');
        return;
    }
    if (isDesktop) {
        await saveDocumentDesktop();
        return;
    }
    downloadBtn.disabled = true;
    readerDownloadBtn.disabled = true;
    const prevLabel = downloadBtnText.textContent;
    downloadBtnText.textContent = 'Downloading…';
    readerDownloadBtnText.textContent = 'Downloading…';
    try {
        await downloadFileWithPOST(apiBaseURL + '/translate/download', {translate_id: translateID}, 'translated.docx');
        showToast('Download ready', 'success', 2000);
    } catch (e) {
        showToast('Download failed: ' + (e.message || e), 'error');
    } finally {
        downloadBtn.disabled = false;
        readerDownloadBtn.disabled = false;
        downloadBtnText.textContent = prevLabel || 'Download';
        readerDownloadBtnText.textContent = prevLabel || 'Download';
    }
}

async function reTranslateDocument(chapterIdx) {
    if (translatingAll) return;
    const chapter = chapters[chapterIdx];
    if (!chapter || chapter.translating) return;

    setTranslated(false);
    chapter.translated_text = '';
    chapter.translating = true;
    chapter.status = 'translating';
    updateChapter(chapterIdx);

    try {
        await sse(apiBaseURL + '/translate/retry', {
            prompt: promptEl.value,
            model: modelEl.value,
            name_mapping: nameMapping,
            translate_id: translateID,
            chapter_idx: chapterIdx,
        }, handlerEvent);

        if (translateID) setTranslated(true);
    } catch (e) {
        chapter.translating = false;
        chapter.status = 'error';
        showToast('Regenerate failed: ' + (e.message || e), 'error', 5000);
    } finally {
        if (chapter.translating) {
            chapter.translating = false;
            if (!chapter.status || chapter.status === 'translating') {
                chapter.status = 'error';
            }
        }
        updateChapter(chapterIdx);
        updateSummary();
    }
}

translateBtn.addEventListener('click', translateDocument);
downloadBtn.addEventListener('click', downloadDocument);
namesEl.addEventListener('change', handleFileChange);
uploadZone.addEventListener('click', (e) => {
    if (!isDesktop) return;
    e.preventDefault();
    pickNamesNative();
});
uploadZone.addEventListener('keydown', (e) => {
    if (isDesktop && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        pickNamesNative();
    }
});
documentEl.addEventListener('input', () => {
    updateDocumentStats();
    updatePreview();
});
[promptEl, documentEl].forEach(el => {
    el.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            translateDocument();
        }
    });
});

// Cmd/Ctrl+A fallback for editable fields (desktop WebView can lack native key equivalents)
document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'a') return;
    const target = e.target;
    const isEditable = target && (
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' && ['text', 'password', 'search'].includes(target.type))
    );
    if (isEditable) {
        e.preventDefault();
        target.select();
    }
});

openReaderBtn.addEventListener('click', () => openReader(Math.min(readerIndex, chapters.length - 1)));

readerBackBtn.addEventListener('click', closeReader);
readerPrevBtn.addEventListener('click', () => goReader(readerIndex - 1));
readerNextBtn.addEventListener('click', () => goReader(readerIndex + 1));
readerChapterSelect.addEventListener('change', (e) => goReader(Number(e.target.value)));
readerViewButtons.forEach(btn => {
    btn.addEventListener('click', () => setReaderView(btn.dataset.view));
});

function changeReaderSize(delta) {
    readerSize = Math.max(12, Math.min(24, readerSize + delta));
    applyReaderSize();
    try { localStorage.setItem('translate-ai.readerSize', String(readerSize)); } catch (e) { /* ignore */ }
}
readerFontDown.addEventListener('click', () => changeReaderSize(-1));
readerFontUp.addEventListener('click', () => changeReaderSize(1));

// Paragraph hover linking and proportional scroll sync between the two panes
(() => {
    const highlight = (e) => {
        if (readerView !== 'both') return;
        const p = e.target && e.target.closest ? e.target.closest('p[data-p]') : null;
        readerEl.querySelectorAll('p.hl').forEach(el => el.classList.remove('hl'));
        if (!p) return;
        readerEl.querySelectorAll(`p[data-p="${p.dataset.p}"]`).forEach(el => el.classList.add('hl'));
    };
    readerSource.addEventListener('mouseover', highlight);
    readerTarget.addEventListener('mouseover', highlight);
    let lock = false;
    const sync = (from, to) => () => {
        if (lock || readerView !== 'both') return;
        lock = true;
        const maxFrom = from.scrollHeight - from.clientHeight;
        const maxTo = to.scrollHeight - to.clientHeight;
        if (maxFrom > 0 && maxTo > 0) {
            to.scrollTop = (from.scrollTop / maxFrom) * maxTo;
        }
        requestAnimationFrame(() => { lock = false; });
    };
    readerSource.addEventListener('scroll', sync(readerSource, readerTarget));
    readerTarget.addEventListener('scroll', sync(readerTarget, readerSource));
})();
readerCopyBtn.addEventListener('click', async () => {
    const chapter = chapters[readerIndex];
    if (!chapter || !chapter.translated_text) return;
    try {
        await copyText(chapter.translated_text);
        const prev = readerCopyBtn.textContent;
        readerCopyBtn.textContent = 'Copied';
        showToast('Chapter copied', 'success', 1600);
        setTimeout(() => {
            if (readerCopyBtn.textContent === 'Copied') readerCopyBtn.textContent = prev;
        }, 1200);
    } catch (e) {
        showToast('Copy failed: ' + (e.message || e), 'error');
    }
});
readerRegenBtn.addEventListener('click', () => reTranslateDocument(readerIndex));
readerDownloadBtn.addEventListener('click', downloadDocument);

document.addEventListener('keydown', (e) => {
    if (!readerOpen || !configModal.hidden) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') closeReader();
        return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        goReader(readerIndex - 1);
    } else if (e.key === 'ArrowRight' || e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        goReader(readerIndex + 1);
    } else if (e.key === 'Escape') {
        e.preventDefault();
        closeReader();
    }
});

/* ---------------- Settings modal ---------------- */

const configBtn = document.getElementById('configBtn');
const configModal = document.getElementById('configModal');
const configClose = document.getElementById('configClose');
const configCancel = document.getElementById('configCancel');
const configSave = document.getElementById('configSave');
const baseUrlInput = document.getElementById('baseUrlInput');
const apiKeyInput = document.getElementById('apiKeyInput');
const apiKeyHint = document.getElementById('apiKeyHint');
const configErrorEl = document.getElementById('configError');
const updateSection = document.getElementById('updateSection');
const versionText = document.getElementById('versionText');
const checkUpdateBtn = document.getElementById('checkUpdateBtn');
const updateMessageEl = document.getElementById('updateMessage');
const applyUpdateBtn = document.getElementById('applyUpdateBtn');

function showConfigError(message) {
    configErrorEl.textContent = message || '';
    configErrorEl.hidden = !message;
}

async function requestConfig(url, options) {
    const response = await fetch(url, options);
    let data;
    try {
        data = await response.json();
    } catch (e) {
        throw new Error(`HTTP ${response.status}`);
    }
    if (data.code !== 0) {
        throw new Error(data.message || `HTTP ${response.status}`);
    }
    return data.body;
}

function showUpdateMessage(message, isError) {
    updateMessageEl.textContent = message || '';
    updateMessageEl.classList.toggle('error', !!isError);
    updateMessageEl.hidden = !message;
}

function resetUpdateUi() {
    showUpdateMessage('');
    applyUpdateBtn.hidden = true;
    applyUpdateBtn.disabled = false;
    checkUpdateBtn.disabled = false;
    checkUpdateBtn.textContent = 'Check for Updates';
}

async function loadVersionInfo() {
    try {
        const info = await requestConfig(apiBaseURL + '/version');
        versionText.textContent = `Version ${info.version}`;
        updateSection.hidden = !info.desktop;
    } catch (e) {
        updateSection.hidden = true;
    }
}

async function checkForUpdates() {
    checkUpdateBtn.disabled = true;
    checkUpdateBtn.textContent = 'Checking…';
    applyUpdateBtn.hidden = true;
    showUpdateMessage('Checking for updates…');
    try {
        const result = await requestConfig(apiBaseURL + '/update/check');
        if (result.has_update) {
            showUpdateMessage(`New version ${result.latest_version} available (current ${result.current_version})`);
            applyUpdateBtn.textContent = `Update to ${result.latest_version}`;
            applyUpdateBtn.hidden = false;
            applyUpdateBtn.disabled = false;
        } else {
            showUpdateMessage(`You're up to date (${result.current_version})`);
        }
    } catch (e) {
        showUpdateMessage('⚠ ' + (e.message || String(e)), true);
    } finally {
        checkUpdateBtn.disabled = false;
        checkUpdateBtn.textContent = 'Check for Updates';
    }
}

async function applyUpdate() {
    const prevLabel = applyUpdateBtn.textContent;
    applyUpdateBtn.disabled = true;
    applyUpdateBtn.textContent = 'Downloading…';
    checkUpdateBtn.disabled = true;
    showUpdateMessage('Downloading and installing update…');
    try {
        await requestConfig(apiBaseURL + '/update/apply', {method: 'POST'});
        showUpdateMessage('Update installed, restarting…');
    } catch (e) {
        showUpdateMessage('⚠ ' + (e.message || String(e)), true);
        applyUpdateBtn.disabled = false;
        applyUpdateBtn.textContent = prevLabel;
        checkUpdateBtn.disabled = false;
    }
}

async function openConfigModal() {
    showConfigError('');
    baseUrlInput.value = '';
    apiKeyInput.value = '';
    apiKeyInput.placeholder = '';
    apiKeyHint.textContent = 'Loading configuration…';
    configSave.disabled = true;
    configSave.textContent = 'Save';
    configModal.hidden = false;
    document.body.classList.add('modal-open');
    resetUpdateUi();
    updateSection.hidden = true;
    loadVersionInfo();

    try {
        const cfg = await requestConfig(apiBaseURL + '/config');
        needsConfig = !cfg.base_url || !cfg.has_api_key;
        updateModelDisplay();
        baseUrlInput.value = cfg.base_url || '';
        apiKeyInput.placeholder = cfg.has_api_key ? cfg.api_key_masked : 'sk-...';
        apiKeyHint.textContent = cfg.has_api_key
            ? `Current key: ${cfg.api_key_masked} (leave blank to keep it)`
            : 'No API key configured yet.';
    } catch (e) {
        showConfigError(e.message || String(e));
    } finally {
        configSave.disabled = false;
        if (!configModal.hidden) baseUrlInput.focus();
    }
}

function closeConfigModal() {
    configModal.hidden = true;
    document.body.classList.remove('modal-open');
    showConfigError('');
}

async function saveConfig() {
    const base_url = baseUrlInput.value.trim();
    const api_key = apiKeyInput.value.trim();
    if (!base_url) {
        showConfigError('Base URL cannot be empty');
        baseUrlInput.focus();
        return;
    }

    showConfigError('');
    configSave.disabled = true;
    configSave.textContent = 'Saving…';
    try {
        const saved = await requestConfig(apiBaseURL + '/config', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({base_url, api_key}),
        });
        needsConfig = !saved.base_url || !saved.has_api_key;
        closeConfigModal();
        showToast('API settings saved', 'success', 2000);
        if (needsConfig) {
            updateModelDisplay();
        } else {
            await loadModels(true);
        }
    } catch (e) {
        showConfigError(e.message || String(e));
    } finally {
        configSave.disabled = false;
        configSave.textContent = 'Save';
    }
}

configBtn.addEventListener('click', openConfigModal);
checkUpdateBtn.addEventListener('click', checkForUpdates);
applyUpdateBtn.addEventListener('click', applyUpdate);
configClose.addEventListener('click', closeConfigModal);
configCancel.addEventListener('click', closeConfigModal);
configSave.addEventListener('click', saveConfig);
configModal.addEventListener('click', (e) => {
    if (e.target === configModal) {
        closeConfigModal();
    }
});
[baseUrlInput, apiKeyInput].forEach(el => {
    el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            saveConfig();
        }
    });
});
configModal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const focusables = Array.from(configModal.querySelectorAll('button, input, textarea'))
        .filter(el => !el.disabled && !el.hidden && el.type !== 'hidden' && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
    }
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pickerOpen) {
        closePicker();
        modelTrigger.focus();
    } else if (e.key === 'Escape' && !configModal.hidden) {
        closeConfigModal();
        configBtn.focus();
    }
});

const resultPaneEl = document.querySelector('.result-pane');
if (resultPaneEl) {
    const updatePaneDensity = (width) => {
        resultPaneEl.classList.toggle('compact-head', width < 560);
    };
    if ('ResizeObserver' in window) {
        new ResizeObserver(entries => {
            for (const entry of entries) updatePaneDensity(entry.contentRect.width);
        }).observe(resultPaneEl);
    } else {
        updatePaneDensity(resultPaneEl.getBoundingClientRect().width);
    }
}

const isMacPlatform = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
document.getElementById('modKey').textContent = isMacPlatform ? '⌘' : 'Ctrl';
document.getElementById('enterKey').textContent = isMacPlatform ? '↵' : 'Enter';

detectDesktopMode();
updateDocumentStats();
updateModelDisplay();
updatePreview();
loadConfigState().then(() => loadModels());
