/**
 * ÉTIQUETEUSE - Dashboard Application
 */

const API_BASE = '/api';

// State
const state = {
    templates: [],
    defaults: {},
    selectedTemplate: null,
    selectedCategory: 'qr',
    printers: [],
    defaultPrinter: null,
    currentView: 'print'
};

// ========================================
// Initialization
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initTemplateTabs();
    initForms();
    initModals();
    loadData();
});

async function loadData() {
    await Promise.all([
        loadTemplates(),
        loadPrinters(),
        loadConfig()
    ]);
    
    // Auto-select default template
    selectDefaultTemplate();
}

// ========================================
// Navigation
// ========================================

function initNavigation() {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const view = item.dataset.view;
            switchView(view);
        });
    });
}

function switchView(view) {
    state.currentView = view;
    
    // Update nav
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.view === view);
    });
    
    // Update views
    document.querySelectorAll('.view').forEach(v => {
        v.classList.toggle('active', v.id === `view-${view}`);
    });
    
    // Refresh view-specific data
    if (view === 'templates') {
        renderTemplatesList();
    } else if (view === 'settings') {
        renderSettings();
    }
}

// ========================================
// Templates
// ========================================

async function loadTemplates() {
    try {
        const response = await fetch(`${API_BASE}/templates`);
        const data = await response.json();
        state.templates = data.templates;
        state.defaults = data.defaults || {};
        renderTemplateGrid();
    } catch (error) {
        console.error('Error loading templates:', error);
    }
}

function initTemplateTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const category = btn.dataset.category;
            state.selectedCategory = category;
            
            document.querySelectorAll('.tab-btn').forEach(b => {
                b.classList.toggle('active', b.dataset.category === category);
            });
            
            renderTemplateGrid();
            selectDefaultTemplate();
        });
    });
}

function renderTemplateGrid() {
    const grid = document.getElementById('template-grid');
    const filtered = state.templates.filter(t => t.category === state.selectedCategory);
    
    grid.innerHTML = filtered.map(template => `
        <div class="template-card ${state.selectedTemplate?.id === template.id ? 'selected' : ''}" 
             data-id="${template.id}">
            <div class="template-card-name">
                ${template.name}
                ${state.defaults[template.category] === template.id ? 
                    '<span class="template-card-default">Par défaut</span>' : ''}
            </div>
            <div class="template-card-size">
                ${template.size.width}${template.size.unit === 'in' ? '"' : template.size.unit} × 
                ${template.size.height}${template.size.unit === 'in' ? '"' : template.size.unit}
            </div>
        </div>
    `).join('');
    
    // Add click handlers
    grid.querySelectorAll('.template-card').forEach(card => {
        card.addEventListener('click', () => {
            const templateId = card.dataset.id;
            selectTemplate(templateId);
        });
    });
}

function selectTemplate(templateId) {
    const template = state.templates.find(t => t.id === templateId);
    if (!template) return;
    
    state.selectedTemplate = template;
    
    // Update UI
    document.querySelectorAll('.template-card').forEach(card => {
        card.classList.toggle('selected', card.dataset.id === templateId);
    });
    
    renderFormFields(template);
    updatePreviewSize(template);
}

function selectDefaultTemplate() {
    const defaultId = state.defaults[state.selectedCategory];
    if (defaultId) {
        selectTemplate(defaultId);
    } else {
        const first = state.templates.find(t => t.category === state.selectedCategory);
        if (first) {
            selectTemplate(first.id);
        }
    }
}

function renderFormFields(template) {
    const container = document.getElementById('form-fields');
    
    if (!template.fields || template.fields.length === 0) {
        container.innerHTML = '<p class="form-placeholder">Ce template n\'a pas de champs configurables</p>';
        return;
    }
    
    // Group fields
    const groups = {};
    template.fields.forEach(field => {
        const group = field.group || 'default';
        if (!groups[group]) groups[group] = [];
        groups[group].push(field);
    });
    
    let html = '';
    
    for (const [groupName, fields] of Object.entries(groups)) {
        if (groupName !== 'default') {
            const groupLabel = groupName === 'sender' ? 'Expéditeur' : 
                              groupName === 'recipient' ? 'Destinataire' : groupName;
            html += `<div class="field-group-title">${groupLabel}</div>`;
        }
        
        for (const field of fields) {
            let inputHtml = '';
            
            if (field.type === 'textarea') {
                inputHtml = `<textarea id="field-${field.name}" name="${field.name}" 
                               placeholder="${field.placeholder || ''}"
                               ${field.required ? 'required' : ''}></textarea>`;
            } else if (field.type === 'range') {
                const defaultVal = field.default || field.min || 10;
                inputHtml = `
                    <div class="range-input">
                        <input type="range" id="field-${field.name}" name="${field.name}"
                               min="${field.min || 8}" max="${field.max || 32}" 
                               value="${defaultVal}">
                        <span class="range-value" id="value-${field.name}">${defaultVal}</span>
                    </div>`;
            } else if (field.type === 'checkbox') {
                inputHtml = `
                    <label class="checkbox-label">
                        <input type="checkbox" id="field-${field.name}" name="${field.name}"
                               ${field.default ? 'checked' : ''}>
                        <span class="checkbox-text">${field.label}</span>
                    </label>`;
            } else {
                inputHtml = `<input type="${field.type || 'text'}" 
                            id="field-${field.name}" name="${field.name}"
                            placeholder="${field.placeholder || ''}"
                            ${field.required ? 'required' : ''}>`;
            }
            
            // Pour checkbox, on n'affiche pas le label séparément
            if (field.type === 'checkbox') {
                html += `<div class="form-group form-group-checkbox">${inputHtml}</div>`;
            } else {
                html += `
                    <div class="form-group">
                        <label for="field-${field.name}">
                            ${field.label}
                            ${!field.required ? '<span style="color: var(--text-muted)">(optionnel)</span>' : ''}
                        </label>
                        ${inputHtml}
                    </div>
                `;
            }
        }
    }
    
    container.innerHTML = html;
    
    // Load saved sender data
    loadSavedSender();
    
    // Add input listeners for live preview
    container.querySelectorAll('input, textarea').forEach(input => {
        input.addEventListener('input', debounce(updatePreview, 300));
        
        // Update range value display
        if (input.type === 'range') {
            const valueDisplay = document.getElementById(`value-${input.name}`);
            if (valueDisplay) {
                input.addEventListener('input', () => {
                    valueDisplay.textContent = input.value;
                });
            }
        }
    });
}

function updatePreviewSize(template) {
    const sizeEl = document.getElementById('preview-size');
    const unit = template.size.unit === 'in' ? '"' : template.size.unit;
    sizeEl.textContent = `${template.size.width}${unit} × ${template.size.height}${unit}`;
}

// ========================================
// Form Handling
// ========================================

function initForms() {
    // Print form
    const printForm = document.getElementById('print-form');
    printForm.addEventListener('submit', handlePrint);
    
    // Preview button
    document.getElementById('btn-preview').addEventListener('click', updatePreview);
}

function getFormData() {
    const formData = {};
    const form = document.getElementById('print-form');
    const inputs = form.querySelectorAll('input, textarea');
    
    inputs.forEach(input => {
        const name = input.name;
        let value;
        
        // Gérer les différents types d'input
        if (input.type === 'checkbox') {
            value = input.checked;
        } else {
            value = input.value;
        }
        
        // Handle nested fields (e.g., sender.name)
        if (name.includes('.')) {
            const [parent, child] = name.split('.');
            if (!formData[parent]) formData[parent] = {};
            formData[parent][child] = value;
        } else {
            formData[name] = value;
        }
    });
    
    return formData;
}

async function updatePreview() {
    if (!state.selectedTemplate) {
        console.log('No template selected');
        return;
    }
    
    const data = getFormData();
    console.log('Generating preview for:', state.selectedTemplate.id, data);
    
    try {
        const response = await fetch(`${API_BASE}/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                templateId: state.selectedTemplate.id,
                data
            })
        });
        
        const result = await response.json();
        console.log('Generate result:', result);
        
        if (result.success && result.url) {
            const previewContent = document.getElementById('preview-content');
            // Ajouter timestamp pour éviter le cache
            const imageUrl = `${result.url}?t=${Date.now()}`;
            previewContent.innerHTML = `<img src="${imageUrl}" alt="Aperçu" onerror="this.onerror=null; this.src='${result.url}';">`;
            
            // Update download link - utiliser base64 pour téléchargement fiable
            const downloadBtn = document.getElementById('btn-download');
            if (result.base64) {
                downloadBtn.href = `data:image/png;base64,${result.base64}`;
                downloadBtn.download = `etiquette-${Date.now()}.png`;
            } else {
                downloadBtn.href = result.url;
            }
            downloadBtn.style.display = 'inline-flex';
        } else {
            console.error('Generate failed:', result);
            showNotification('Erreur de génération', 'error');
        }
    } catch (error) {
        console.error('Preview error:', error);
        showNotification('Erreur de connexion', 'error');
    }
}

async function handlePrint(e) {
    e.preventDefault();
    
    if (!state.selectedTemplate) {
        alert('Veuillez sélectionner un template');
        return;
    }
    
    const data = getFormData();
    const printer = document.getElementById('printer-select').value;
    
    try {
        const response = await fetch(`${API_BASE}/print`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                templateId: state.selectedTemplate.id,
                data,
                printer: printer || undefined
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            showNotification('Impression envoyée !', 'success');
            
            // Save sender data
            saveSenderData(data);
        } else {
            throw new Error(result.error);
        }
    } catch (error) {
        console.error('Print error:', error);
        showNotification(`Erreur: ${error.message}`, 'error');
    }
}

// ========================================
// Printers
// ========================================

async function loadPrinters() {
    try {
        const response = await fetch(`${API_BASE}/printers`);
        const data = await response.json();
        state.printers = data.printers;
        state.defaultPrinter = data.default;
        renderPrinterSelects();
    } catch (error) {
        console.error('Error loading printers:', error);
    }
}

function renderPrinterSelects() {
    const selects = ['printer-select', 'default-printer'];
    
    selects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (!select) return;
        
        // Keep first option
        const firstOption = select.options[0];
        select.innerHTML = '';
        select.appendChild(firstOption);
        
        state.printers.forEach(printer => {
            const option = document.createElement('option');
            option.value = printer.name;
            option.textContent = `${printer.name} ${printer.name === state.defaultPrinter ? '(défaut)' : ''}`;
            select.appendChild(option);
        });
    });
}

// ========================================
// Config
// ========================================

async function loadConfig() {
    try {
        const response = await fetch(`${API_BASE}/config`);
        const config = await response.json();
        state.defaults = config.defaultTemplates || {};
    } catch (error) {
        console.error('Error loading config:', error);
    }
}

function renderSettings() {
    // Render template selects for defaults
    ['qr', 'shipping'].forEach(category => {
        const selectId = `default-${category}-template`;
        const select = document.getElementById(selectId);
        if (!select) return;
        
        const templates = state.templates.filter(t => t.category === category);
        
        // Keep first option
        select.innerHTML = '<option value="">Aucun</option>';
        
        templates.forEach(template => {
            const option = document.createElement('option');
            option.value = template.id;
            option.textContent = template.name;
            option.selected = state.defaults[category] === template.id;
            select.appendChild(option);
        });
        
        // Add change handler
        select.addEventListener('change', async () => {
            await setDefaultTemplate(category, select.value);
        });
    });
    
    // Update API URL
    document.getElementById('api-base-url').textContent = 
        `${window.location.origin}${API_BASE}`;
}

async function setDefaultTemplate(category, templateId) {
    try {
        await fetch(`${API_BASE}/templates/${templateId}/default`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ category })
        });
        
        state.defaults[category] = templateId;
        renderTemplateGrid();
        showNotification('Template par défaut mis à jour', 'success');
    } catch (error) {
        console.error('Error setting default:', error);
    }
}

// ========================================
// Templates Management
// ========================================

function renderTemplatesList() {
    const list = document.getElementById('templates-list');
    
    list.innerHTML = state.templates.map(template => `
        <div class="template-item" data-id="${template.id}">
            <div class="template-item-header">
                <span class="template-item-name">${template.name}</span>
                <span class="template-item-category">${template.category}</span>
            </div>
            <p class="template-item-desc">${template.description || 'Pas de description'}</p>
            <div class="template-item-meta">
                <span>${template.size.width}${template.size.unit === 'in' ? '"' : template.size.unit} × ${template.size.height}${template.size.unit === 'in' ? '"' : template.size.unit}</span>
                <span>${template.fields?.length || 0} champs</span>
            </div>
            <div class="template-item-actions">
                <a href="/designer.html?id=${template.id}" class="btn btn-sm btn-primary">
                    ✎ Designer
                </a>
                <button class="btn btn-sm btn-outline" onclick="exportTemplate('${template.id}')">
                    Exporter
                </button>
                <button class="btn btn-sm btn-outline" onclick="deleteTemplate('${template.id}')">
                    Supprimer
                </button>
            </div>
        </div>
    `).join('');
}

// ========================================
// Modals
// ========================================

function initModals() {
    // New template button (if exists - may be replaced by designer link)
    const newTemplateBtn = document.getElementById('btn-new-template');
    if (newTemplateBtn) {
        newTemplateBtn.addEventListener('click', () => {
            openTemplateModal();
        });
    }
    
    // Import button
    const importBtn = document.getElementById('btn-import');
    if (importBtn) {
        importBtn.addEventListener('click', () => {
            openModal('modal-import');
        });
    }
    
    // Close modals
    document.querySelectorAll('.modal-close, .modal-backdrop').forEach(el => {
        el.addEventListener('click', closeAllModals);
    });
    
    document.getElementById('modal-cancel').addEventListener('click', closeAllModals);
    document.getElementById('modal-save').addEventListener('click', saveTemplate);
    
    // File input
    const fileInput = document.getElementById('file-input');
    fileInput.addEventListener('change', handleFileImport);
    
    // Drop zone
    const dropZone = document.getElementById('drop-zone');
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    });
    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('drag-over');
    });
    dropZone.addEventListener('drop', handleFileDrop);
}

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeAllModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
}

function openTemplateModal(templateId = null) {
    const modal = document.getElementById('modal-template');
    const title = document.getElementById('modal-template-title');
    const form = document.getElementById('template-form');
    
    form.reset();
    
    if (templateId) {
        const template = state.templates.find(t => t.id === templateId);
        if (template) {
            title.textContent = 'Modifier le Template';
            form.dataset.templateId = templateId;
            
            // Fill form
            form.querySelector('[name="name"]').value = template.name;
            form.querySelector('[name="category"]').value = template.category;
            form.querySelector('[name="description"]').value = template.description || '';
            form.querySelector('[name="width"]').value = template.size.width;
            form.querySelector('[name="height"]').value = template.size.height;
            form.querySelector('[name="unit"]').value = template.size.unit;
            
            // JSON
            document.getElementById('template-json').value = JSON.stringify({
                fields: template.fields,
                elements: template.elements
            }, null, 2);
        }
    } else {
        title.textContent = 'Nouveau Template';
        delete form.dataset.templateId;
        
        // Default JSON
        document.getElementById('template-json').value = JSON.stringify({
            fields: [
                { name: "content", label: "Contenu", type: "text", required: true }
            ],
            elements: [
                { type: "text", field: "content", x: 5, y: 10, fontSize: 14 }
            ]
        }, null, 2);
    }
    
    openModal('modal-template');
}

async function saveTemplate() {
    const form = document.getElementById('template-form');
    const templateId = form.dataset.templateId;
    
    try {
        const jsonStr = document.getElementById('template-json').value;
        const jsonData = JSON.parse(jsonStr);
        
        const template = {
            name: form.querySelector('[name="name"]').value,
            description: form.querySelector('[name="description"]').value,
            category: form.querySelector('[name="category"]').value,
            size: {
                width: parseFloat(form.querySelector('[name="width"]').value),
                height: parseFloat(form.querySelector('[name="height"]').value),
                unit: form.querySelector('[name="unit"]').value
            },
            fields: jsonData.fields || [],
            elements: jsonData.elements || []
        };
        
        const url = templateId ? 
            `${API_BASE}/templates/${templateId}` : 
            `${API_BASE}/templates`;
        
        const method = templateId ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(template)
        });
        
        if (response.ok) {
            closeAllModals();
            await loadTemplates();
            renderTemplatesList();
            showNotification('Template enregistré', 'success');
        }
    } catch (error) {
        console.error('Save error:', error);
        showNotification(`Erreur: ${error.message}`, 'error');
    }
}

function editTemplate(templateId) {
    openTemplateModal(templateId);
}

async function deleteTemplate(templateId) {
    if (!confirm('Supprimer ce template ?')) return;
    
    try {
        await fetch(`${API_BASE}/templates/${templateId}`, { method: 'DELETE' });
        await loadTemplates();
        renderTemplatesList();
        showNotification('Template supprimé', 'success');
    } catch (error) {
        console.error('Delete error:', error);
    }
}

function exportTemplate(templateId) {
    const template = state.templates.find(t => t.id === templateId);
    if (!template) return;
    
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `${template.id}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
}

async function handleFileImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    await importFile(file);
    e.target.value = '';
}

async function handleFileDrop(e) {
    e.preventDefault();
    document.getElementById('drop-zone').classList.remove('drag-over');
    
    const file = e.dataTransfer.files[0];
    if (file) {
        await importFile(file);
    }
}

async function importFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    
    try {
        const response = await fetch(`${API_BASE}/templates/import`, {
            method: 'POST',
            body: formData
        });
        
        if (response.ok) {
            closeAllModals();
            await loadTemplates();
            renderTemplatesList();
            showNotification('Template importé', 'success');
        }
    } catch (error) {
        console.error('Import error:', error);
        showNotification(`Erreur: ${error.message}`, 'error');
    }
}

// ========================================
// Sender Data Persistence
// ========================================

function saveSenderData(data) {
    if (data.sender) {
        localStorage.setItem('etiqueteuse-sender', JSON.stringify(data.sender));
    }
}

function loadSavedSender() {
    const saved = localStorage.getItem('etiqueteuse-sender');
    if (!saved) return;
    
    try {
        const sender = JSON.parse(saved);
        Object.entries(sender).forEach(([key, value]) => {
            const input = document.querySelector(`[name="sender.${key}"]`);
            if (input) input.value = value;
        });
    } catch (e) {
        console.error('Error loading sender:', e);
    }
}

// ========================================
// Utilities
// ========================================

function debounce(fn, delay) {
    let timeout;
    return (...args) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => fn(...args), delay);
    };
}

function showNotification(message, type = 'info') {
    // Simple notification (could be improved with a toast library)
    const colors = {
        success: '#4ade80',
        error: '#f87171',
        info: '#60a5fa'
    };
    
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        padding: 12px 20px;
        background: ${colors[type]};
        color: white;
        border-radius: 8px;
        font-weight: 500;
        z-index: 2000;
        animation: slideIn 0.3s ease;
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Add animation styles
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100px); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100px); opacity: 0; }
    }
`;
document.head.appendChild(style);

