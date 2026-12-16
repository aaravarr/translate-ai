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
const modelHint = document.getElementById('modelHint');
const documentEl = document.getElementById('document');
const documentStatsEl = document.getElementById('documentStats');
const namesEl = document.getElementById('names');
const namesLoadingEl = document.getElementById('namesLoading');
const nameMappingEl = document.getElementById('nameMapping');
const parseErrorEl = document.getElementById('parseError');
const translateBtn = document.getElementById('translateBtn');
const translateBtnText = document.getElementById('translateBtnText');
const downloadBtn = document.getElementById('downloadBtn');
const downloadBtnText = document.getElementById('downloadBtnText');
const chaptersEl = document.getElementById('chapters');
const chaptersSummaryEl = document.getElementById('chaptersSummary');
const toastContainer = document.getElementById('toastContainer');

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

    if (modelError) {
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
        empty.textContent = modelError ? modelError : models.length ? 'No matching models' : 'Loading models…';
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

async function loadModels(announce = false) {
    modelRefresh.disabled = true;
    const prevLabel = modelRefresh.textContent;
    modelRefresh.textContent = 'Refreshing…';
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
        modelRefresh.textContent = prevLabel || '↻ Refresh';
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
    if (!translated) downloadBtn.disabled = false;
}

function setTranslatingAll(value) {
    translatingAll = value;
    translateBtn.disabled = value;
    translateBtn.classList.toggle('is-loading', value);
    translateBtnText.textContent = value ? 'Translating…' : 'Translate';
    chapters.forEach((_, idx) => updateChapter(idx));
    updateSummary();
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

function handlerEvent(event, data) {
    switch (event) {
        case 'split': {
            const splitRes = JSON.parse(data);
            chapters = [];
            chapterEls = [];
            for (let i = 0; i < splitRes.chapter_count; i++) {
                chapters.push({translated_text: '', translating: true, status: 'translating'});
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
    const number = chapter.number || idx;
    const title = chapter.title || '';
    const dot = title.length ? '.' : '';
    return `Chapter ${number} ${dot} ${title}`;
}

function renderChapters() {
    chaptersEl.innerHTML = '';
    chapterEls = [];

    chapters.forEach((chapter, idx) => {
        const el = document.createElement('div');
        el.className = 'chapter';

        const head = document.createElement('div');
        head.className = 'chapter-head';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'chapter-heading';

        const titleEl = document.createElement('div');
        titleEl.className = 'chapter-title';

        const badgeEl = document.createElement('span');
        badgeEl.className = 'chapter-status';

        titleWrap.appendChild(titleEl);
        titleWrap.appendChild(badgeEl);

        const actions = document.createElement('div');
        actions.className = 'chapter-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-small';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', () => copyChapter(idx, copyBtn));

        const regenBtn = document.createElement('button');
        regenBtn.type = 'button';
        regenBtn.className = 'btn btn-small';
        regenBtn.textContent = 'Regenerate';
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

        chapterEls.push({titleEl, badgeEl, copyBtn, regenBtn, sourceEl, translatedTextEl, dotEl, translatedWrap});
        updateChapter(idx);
    });
    updateSummary();
}

function updateChapter(idx) {
    const chapter = chapters[idx];
    const els = chapterEls[idx];
    if (!chapter || !els) {
        return;
    }
    const status = chapter.status || (chapter.translating ? 'translating' : '');
    els.titleEl.textContent = chapterTitle(chapter, idx);
    els.sourceEl.textContent = chapter.text || '';
    els.translatedTextEl.textContent = chapter.translated_text || '';
    els.dotEl.hidden = !chapter.translating;

    els.badgeEl.hidden = !status;
    els.badgeEl.className = `chapter-status status-${status || 'pending'}`;
    els.badgeEl.textContent = status === 'translating' ? 'Translating' : status === 'done' ? 'Done' : status === 'error' ? 'Failed' : 'Queued';

    els.translatedWrap.classList.toggle('is-error', status === 'error');
    els.copyBtn.disabled = !chapter.translated_text;
    els.regenBtn.disabled = chapter.translating || translatingAll;
    els.regenBtn.textContent = chapter.translating ? 'Regenerating…' : 'Regenerate';
    updateSummary();
}

function updateSummary() {
    if (!chapters.length) {
        chaptersSummaryEl.hidden = true;
        chaptersSummaryEl.textContent = '';
        return;
    }
    const total = chapters.length;
    const done = chapters.filter(c => c.status === 'done').length;
    const failed = chapters.filter(c => c.status === 'error').length;
    const active = chapters.filter(c => c.translating).length;
    let text = `${total} chapter${total > 1 ? 's' : ''}`;
    if (active > 0) {
        text += ` · ${done}/${total} finished · translating…`;
    } else if (failed > 0) {
        text += ` · ${done} finished · ${failed} failed`;
    } else {
        text += ` · all finished`;
    }
    chaptersSummaryEl.textContent = text;
    chaptersSummaryEl.hidden = false;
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
        const prev = btn.textContent;
        btn.textContent = 'Copied';
        showToast('Chapter copied', 'success', 1600);
        setTimeout(() => {
            if (btn.textContent === 'Copied') btn.textContent = prev;
        }, 1200);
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

    const documentValue = documentEl.value;
    if (!documentValue.trim()) {
        showToast('Please enter document content first', 'error');
        documentEl.focus();
        return;
    }

    setTranslated(false);
    translateID = undefined;
    chapters = [];
    chapterEls = [];
    renderChapters();
    chaptersSummaryEl.hidden = false;
    chaptersSummaryEl.textContent = 'Preparing document…';
    setTranslatingAll(true);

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

async function downloadDocument() {
    if (!translateID) {
        showToast('Nothing to download yet', 'error');
        return;
    }
    downloadBtn.disabled = true;
    const prevLabel = downloadBtnText.textContent;
    downloadBtnText.textContent = 'Downloading…';
    try {
        await downloadFileWithPOST(apiBaseURL + '/translate/download', {translate_id: translateID}, 'translated.docx');
        showToast('Download ready', 'success', 2000);
    } catch (e) {
        showToast('Download failed: ' + (e.message || e), 'error');
    } finally {
        downloadBtn.disabled = false;
        downloadBtnText.textContent = prevLabel || 'Download';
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
documentEl.addEventListener('input', updateDocumentStats);
[promptEl, documentEl].forEach(el => {
    el.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            translateDocument();
        }
    });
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
        await requestConfig(apiBaseURL + '/config', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({base_url, api_key}),
        });
        closeConfigModal();
        showToast('API settings saved', 'success', 2000);
        await loadModels(true);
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

updateDocumentStats();
updateModelDisplay();
loadModels();
