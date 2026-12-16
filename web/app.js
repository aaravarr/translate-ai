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
const namesEl = document.getElementById('names');
const nameMappingEl = document.getElementById('nameMapping');
const parseErrorEl = document.getElementById('parseError');
const translateBtn = document.getElementById('translateBtn');
const downloadBtn = document.getElementById('downloadBtn');
const chaptersEl = document.getElementById('chapters');

let nameMapping = [];
let documentValue = '';
let translated = false;
let translateID;
let chapters = [];
let chapterEls = [];

let models = [];
let filteredModels = [];
let modelError = '';
let pickerOpen = false;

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

function renderModelList() {
    const terms = modelSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    filteredModels = models.filter(m => terms.every(t => m.toLowerCase().includes(t)));
    modelCount.textContent = models.length ? `${filteredModels.length}/${models.length}` : '';

    modelList.innerHTML = '';
    if (!filteredModels.length) {
        const empty = document.createElement('div');
        empty.className = 'picker-empty';
        empty.textContent = modelError ? modelError : models.length ? 'No matching models' : 'Loading models…';
        modelList.appendChild(empty);
        return;
    }

    for (const model of filteredModels) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'picker-item' + (model === modelEl.value.trim() ? ' selected' : '');
        item.setAttribute('role', 'option');
        item.textContent = model;
        item.addEventListener('click', () => pickModel(model));
        modelList.appendChild(item);
    }
}

function openPicker() {
    pickerOpen = true;
    modelPop.hidden = false;
    modelTrigger.setAttribute('aria-expanded', 'true');
    modelSearch.value = '';
    renderModelList();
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

async function loadModels() {
    modelRefresh.disabled = true;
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
    } catch (e) {
        modelError = e.message || String(e);
    } finally {
        modelRefresh.disabled = false;
        updateModelDisplay();
        if (pickerOpen) {
            renderModelList();
        }
    }
}

modelTrigger.addEventListener('click', () => {
    if (pickerOpen) {
        closePicker();
    } else {
        openPicker();
    }
});
modelSearch.addEventListener('input', renderModelList);
modelRefresh.addEventListener('click', loadModels);
document.addEventListener('click', (e) => {
    if (pickerOpen && !modelPicker.contains(e.target)) {
        closePicker();
    }
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pickerOpen) {
        closePicker();
        modelTrigger.focus();
    }
});

function setTranslated(value) {
    translated = value;
    downloadBtn.hidden = !translated;
}

async function sse(url, data, onEvent) {
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'text/event-stream',
        },
        body: JSON.stringify(data),
    });

    if (!response.body) {
        return;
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
    console.log(event, data);

    switch (event) {
        case 'split': {
            const splitRes = JSON.parse(data);
            chapters.splice(0);
            for (let i = 0; i < splitRes.chapter_count; i++) {
                chapters.push({translated_text: '', translating: true});
            }
            renderChapters();
            break;
        }
        case 'translate_id':
            translateID = data;
            break;
        case 'raw': {
            const rawRes = JSON.parse(data);
            chapters[rawRes.index].number = rawRes.data.number;
            chapters[rawRes.index].title = rawRes.data.title;
            chapters[rawRes.index].text = rawRes.data.text;
            updateChapter(rawRes.index);
            break;
        }
        case 'chunk': {
            const chunkRes = JSON.parse(data);
            if (chunkRes.type !== 'done') {
                chapters[chunkRes.index].translated_text += chunkRes.data;
            }
            if (chunkRes.type === 'done' || chunkRes.type === 'error') {
                chapters[chunkRes.index].translating = false;
            }
            updateChapter(chunkRes.index);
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

        const titleEl = document.createElement('div');
        titleEl.className = 'chapter-title';

        const btn = document.createElement('button');
        btn.className = 'btn btn-small';
        btn.textContent = 'Regenerate';
        btn.addEventListener('click', () => reTranslateDocument(idx));

        head.appendChild(titleEl);
        head.appendChild(btn);

        const body = document.createElement('div');
        body.className = 'chapter-body';

        const sourceEl = document.createElement('div');
        sourceEl.className = 'chapter-source';

        const translatedEl = document.createElement('div');
        translatedEl.className = 'chapter-translated';

        const translatedTextEl = document.createElement('span');
        const dotEl = document.createElement('span');
        dotEl.className = 'dot scale-animation';

        translatedEl.appendChild(translatedTextEl);
        translatedEl.appendChild(dotEl);

        body.appendChild(sourceEl);
        body.appendChild(translatedEl);

        el.appendChild(head);
        el.appendChild(body);
        chaptersEl.appendChild(el);

        chapterEls.push({titleEl, sourceEl, translatedTextEl, dotEl});
        updateChapter(idx);
    });
}

function updateChapter(idx) {
    const chapter = chapters[idx];
    const els = chapterEls[idx];
    if (!chapter || !els) {
        return;
    }
    els.titleEl.textContent = chapterTitle(chapter, idx);
    els.sourceEl.textContent = chapter.text || '';
    els.translatedTextEl.textContent = chapter.translated_text || '';
    els.dotEl.hidden = !chapter.translating;
}

function renderNameMapping() {
    nameMappingEl.innerHTML = '';
    for (const mapping of nameMapping) {
        const chip = document.createElement('div');
        chip.className = 'chip';
        chip.textContent = `@${mapping.original_name} (${mapping.new_name})`;
        nameMappingEl.appendChild(chip);
    }
    parseErrorEl.textContent = '';
    parseErrorEl.hidden = true;
}

async function handleFileChange(event) {
    let fileInput = null;
    const target = event.target;
    if (target.files && target.files.length > 0) {
        fileInput = target.files[0];
    }
    if (!fileInput) {
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput);

    const response = await fetch(apiBaseURL + '/translate/parse_names', {
        method: 'POST',
        body: formData,
    });

    const data = await response.json();

    nameMapping.splice(0);
    parseErrorEl.textContent = '';

    if (data.code === 0) {
        nameMapping.push(...data.body);
    } else {
        parseErrorEl.textContent = data.message;
    }

    renderNameMapping();
    if (parseErrorEl.textContent) {
        parseErrorEl.hidden = false;
    }
}

async function translateDocument() {
    documentValue = documentEl.value;
    setTranslated(false);

    await sse(apiBaseURL + '/translate', {
        prompt: promptEl.value,
        model: modelEl.value,
        name_mapping: nameMapping,
        document: documentValue,
    }, handlerEvent);

    setTranslated(true);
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
        })
        .catch(error => {
            console.error('Downloading error: ', error);
        });
}

function downloadDocument() {
    downloadFileWithPOST(apiBaseURL + '/translate/download', {translate_id: translateID}, 'translated.docx');
}

async function reTranslateDocument(chapterIdx) {
    setTranslated(false);

    chapters[chapterIdx].translated_text = '';
    chapters[chapterIdx].translating = true;
    updateChapter(chapterIdx);

    await sse(apiBaseURL + '/translate/retry', {
        prompt: promptEl.value,
        model: modelEl.value,
        name_mapping: nameMapping,
        translate_id: translateID,
        chapter_idx: chapterIdx,
    }, handlerEvent);

    setTranslated(true);
}

translateBtn.addEventListener('click', translateDocument);
downloadBtn.addEventListener('click', downloadDocument);
namesEl.addEventListener('change', handleFileChange);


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
    }
}

async function applyUpdate() {
    applyUpdateBtn.disabled = true;
    checkUpdateBtn.disabled = true;
    showUpdateMessage('Downloading and installing update…');
    try {
        await requestConfig(apiBaseURL + '/update/apply', {method: 'POST'});
        showUpdateMessage('Update installed, restarting…');
    } catch (e) {
        showUpdateMessage('⚠ ' + (e.message || String(e)), true);
        applyUpdateBtn.disabled = false;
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
    configModal.hidden = false;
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
        baseUrlInput.focus();
    }
}

function closeConfigModal() {
    configModal.hidden = true;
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
    try {
        await requestConfig(apiBaseURL + '/config', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({base_url, api_key}),
        });
        closeConfigModal();
        await loadModels();
    } catch (e) {
        showConfigError(e.message || String(e));
    } finally {
        configSave.disabled = false;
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
apiKeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        saveConfig();
    }
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !configModal.hidden) {
        closeConfigModal();
        configBtn.focus();
    }
});

updateModelDisplay();
loadModels();
