/**
 * ÉTIQUETEUSE - Visual Designer
 */

const API_BASE = '/api';

// Designer State
const designer = {
    // Template data
    template: {
        name: 'Nouveau Template',
        description: '',
        category: 'qr',
        size: { width: 60, height: 30, unit: 'mm' },
        fields: [
            { name: 'content', label: 'Contenu', type: 'text', required: true },
            { name: 'title', label: 'Titre', type: 'text', required: false }
        ],
        elements: []
    },
    
    // UI State
    selectedElement: null,
    zoom: 1,
    scale: 4, // Pixels per mm at zoom 1
    isDragging: false,
    isResizing: false,
    dragOffset: { x: 0, y: 0 },
    elementCounter: 0
};

// ========================================
// Initialization
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    initCanvasSize();
    initToolbox();
    initZoom();
    initModals();
    initSaveExport();
    loadFromURL();
    updateCanvas();
});

function loadFromURL() {
    const params = new URLSearchParams(window.location.search);
    const templateId = params.get('id');
    
    if (templateId) {
        loadTemplate(templateId);
    }
}

async function loadTemplate(templateId) {
    try {
        const response = await fetch(`${API_BASE}/templates/${templateId}`);
        if (response.ok) {
            const template = await response.json();
            designer.template = { ...designer.template, ...template, id: templateId };
            
            // Update UI
            document.getElementById('template-name').value = template.name;
            document.getElementById('canvas-width').value = template.size.width;
            document.getElementById('canvas-height').value = template.size.height;
            document.getElementById('canvas-unit').value = template.size.unit;
            
            updateFieldsList();
            updateCanvas();
            
            // Recreate elements
            template.elements.forEach(el => {
                createElementFromData(el);
            });
        }
    } catch (error) {
        console.error('Error loading template:', error);
    }
}

// ========================================
// Canvas Size
// ========================================

function initCanvasSize() {
    const widthInput = document.getElementById('canvas-width');
    const heightInput = document.getElementById('canvas-height');
    const unitSelect = document.getElementById('canvas-unit');
    
    [widthInput, heightInput, unitSelect].forEach(el => {
        el.addEventListener('change', updateCanvas);
    });
}

function updateCanvas() {
    const width = parseFloat(document.getElementById('canvas-width').value) || 60;
    const height = parseFloat(document.getElementById('canvas-height').value) || 30;
    const unit = document.getElementById('canvas-unit').value;
    
    designer.template.size = { width, height, unit };
    
    // Calculate pixel dimensions
    const pxWidth = mmToPx(unit === 'in' ? width * 25.4 : width);
    const pxHeight = mmToPx(unit === 'in' ? height * 25.4 : height);
    
    const wrapper = document.getElementById('canvas-wrapper');
    wrapper.style.width = `${pxWidth}px`;
    wrapper.style.height = `${pxHeight}px`;
}

function mmToPx(mm) {
    return Math.round(mm * designer.scale * designer.zoom);
}

function pxToMm(px) {
    return px / (designer.scale * designer.zoom);
}

// ========================================
// Toolbox
// ========================================

function initToolbox() {
    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const type = btn.dataset.type;
            if (type === 'image') {
                document.getElementById('image-upload').click();
            } else {
                addElement(type);
            }
        });
    });
    
    // Image upload handler
    document.getElementById('image-upload').addEventListener('change', handleImageUpload);
    
    // Add field button
    document.getElementById('btn-add-field').addEventListener('click', () => {
        openModal('field-modal');
    });
    
    document.getElementById('btn-confirm-field').addEventListener('click', addField);
    
    updateFieldsList();
}

async function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const formData = new FormData();
    formData.append('image', file);
    
    try {
        const response = await fetch(`${API_BASE}/upload/image`, {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (result.success) {
            addImageElement(result.url, file.name);
        } else {
            alert('Erreur: ' + result.error);
        }
    } catch (error) {
        console.error('Upload error:', error);
        alert('Erreur lors de l\'upload');
    }
    
    // Reset input
    e.target.value = '';
}

function addImageElement(imageUrl, filename) {
    const id = `el-${++designer.elementCounter}`;
    const wrapper = document.getElementById('canvas-wrapper');
    
    const el = document.createElement('div');
    el.className = 'design-element element-image';
    el.id = id;
    el.style.left = '20px';
    el.style.top = '20px';
    el.style.width = '60px';
    el.style.height = '60px';
    
    const img = document.createElement('img');
    img.src = imageUrl;
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'contain';
    img.draggable = false;
    el.appendChild(img);
    
    el.dataset.type = 'image';
    el.dataset.config = JSON.stringify({
        type: 'image',
        x: pxToMm(20),
        y: pxToMm(20),
        width: pxToMm(60),
        height: pxToMm(60),
        src: imageUrl,
        filename: filename
    });
    
    wrapper.appendChild(el);
    initElementDrag(el);
    selectElement(el);
}

function updateFieldsList() {
    const list = document.getElementById('fields-list');
    list.innerHTML = designer.template.fields.map(field => `
        <div class="field-item" data-field="${field.name}" draggable="true">
            <span>${field.name}</span>
            <button class="field-delete" onclick="deleteField('${field.name}')">×</button>
        </div>
    `).join('');
    
    // Make fields draggable to canvas
    list.querySelectorAll('.field-item').forEach(item => {
        item.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('field', item.dataset.field);
        });
    });
}

function addField() {
    const name = document.getElementById('new-field-name').value.trim();
    const label = document.getElementById('new-field-label').value.trim();
    const type = document.getElementById('new-field-type').value;
    const required = document.getElementById('new-field-required').checked;
    
    if (!name) {
        alert('Le nom du champ est requis');
        return;
    }
    
    designer.template.fields.push({ name, label: label || name, type, required });
    updateFieldsList();
    closeAllModals();
    
    // Reset form
    document.getElementById('new-field-name').value = '';
    document.getElementById('new-field-label').value = '';
    document.getElementById('new-field-required').checked = false;
}

function deleteField(name) {
    designer.template.fields = designer.template.fields.filter(f => f.name !== name);
    updateFieldsList();
}

// ========================================
// Elements
// ========================================

function addElement(type) {
    const id = `el-${++designer.elementCounter}`;
    const wrapper = document.getElementById('canvas-wrapper');
    
    // Default sizes based on type
    const defaults = {
        text: { width: 80, height: 20, content: 'Texte' },
        qrcode: { width: 60, height: 60 },
        barcode: { width: 100, height: 30 },
        line: { width: 80, height: 2 },
        rect: { width: 60, height: 40 },
        date: { width: 100, height: 20, content: '__date__' },
        signature: { width: 100, height: 24 }
    };
    
    const def = defaults[type] || { width: 60, height: 30 };
    
    // Create element
    const el = document.createElement('div');
    el.className = `design-element element-${type}`;
    el.id = id;
    el.style.left = '20px';
    el.style.top = '20px';
    el.style.width = `${def.width}px`;
    el.style.height = `${def.height}px`;
    
    if (type === 'text' || type === 'date') {
        el.textContent = def.content || 'Texte';
        el.style.fontSize = '14px';
        el.style.color = '#000000';
    }
    
    if (type === 'signature') {
        el.innerHTML = '<span class="sig-icon">🍑</span><span class="sig-text">abricot labs</span>';
        el.style.fontSize = '12px';
    }
    
    // Store element data
    el.dataset.type = type;
    el.dataset.config = JSON.stringify({
        type,
        x: pxToMm(20),
        y: pxToMm(20),
        width: pxToMm(def.width),
        height: pxToMm(def.height),
        ...(type === 'text' ? { value: 'Texte', fontSize: 14, color: '#000000' } : {}),
        ...(type === 'date' ? { field: '__date__', fontSize: 14 } : {})
    });
    
    wrapper.appendChild(el);
    
    // Make draggable
    initElementDrag(el);
    
    // Select it
    selectElement(el);
}

function createElementFromData(data) {
    const id = `el-${++designer.elementCounter}`;
    const wrapper = document.getElementById('canvas-wrapper');
    
    const el = document.createElement('div');
    el.className = `design-element element-${data.type}`;
    el.id = id;
    el.style.left = `${mmToPx(data.x || 0)}px`;
    el.style.top = `${mmToPx(data.y || 0)}px`;
    el.style.width = `${mmToPx(data.width || 20)}px`;
    el.style.height = `${mmToPx(data.height || 10)}px`;
    
    if (data.type === 'text') {
        el.textContent = data.value || data.field || 'Texte';
        el.style.fontSize = `${data.fontSize || 14}px`;
        el.style.color = data.color || '#000000';
        if (data.bold) el.style.fontWeight = 'bold';
    }
    
    el.dataset.type = data.type;
    el.dataset.config = JSON.stringify(data);
    
    wrapper.appendChild(el);
    initElementDrag(el);
}

function initElementDrag(el) {
    el.addEventListener('mousedown', handleElementMouseDown);
}

function handleElementMouseDown(e) {
    const el = e.currentTarget;
    
    // Ignore if clicking on child elements that aren't part of the design element
    if (e.target !== el && !el.contains(e.target)) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    selectElement(el);
    
    // Check if resizing (clicking near bottom-right corner)
    const rect = el.getBoundingClientRect();
    const isResize = e.clientX > rect.right - 15 && e.clientY > rect.bottom - 15;
    
    if (isResize) {
        designer.isResizing = true;
    } else {
        designer.isDragging = true;
        designer.dragOffset = {
            x: e.clientX - el.offsetLeft,
            y: e.clientY - el.offsetTop
        };
    }
}

// Global mouse handlers (only added once)
document.addEventListener('mousemove', (e) => {
    if (!designer.isDragging && !designer.isResizing) return;
    if (!designer.selectedElement) return;
    
    const wrapper = document.getElementById('canvas-wrapper');
    if (!wrapper) return;
    
    if (designer.isDragging) {
        let x = e.clientX - designer.dragOffset.x;
        let y = e.clientY - designer.dragOffset.y;
        
        // Constrain to canvas
        x = Math.max(0, Math.min(x, wrapper.offsetWidth - designer.selectedElement.offsetWidth));
        y = Math.max(0, Math.min(y, wrapper.offsetHeight - designer.selectedElement.offsetHeight));
        
        designer.selectedElement.style.left = `${x}px`;
        designer.selectedElement.style.top = `${y}px`;
        
        updateElementConfig();
    }
    
    if (designer.isResizing) {
        const rect = designer.selectedElement.getBoundingClientRect();
        const wrapperRect = wrapper.getBoundingClientRect();
        
        let width = e.clientX - rect.left;
        let height = e.clientY - rect.top;
        
        width = Math.max(20, Math.min(width, wrapperRect.right - rect.left));
        height = Math.max(10, Math.min(height, wrapperRect.bottom - rect.top));
        
        designer.selectedElement.style.width = `${width}px`;
        designer.selectedElement.style.height = `${height}px`;
        
        updateElementConfig();
    }
});

document.addEventListener('mouseup', () => {
    if (designer.isDragging || designer.isResizing) {
        designer.isDragging = false;
        designer.isResizing = false;
        updatePropertiesPanel();
    }
});

function selectElement(el) {
    // Deselect previous
    document.querySelectorAll('.design-element.selected').forEach(e => {
        e.classList.remove('selected');
    });
    
    el.classList.add('selected');
    designer.selectedElement = el;
    
    updatePropertiesPanel();
}

function updateElementConfig() {
    if (!designer.selectedElement) return;
    
    const el = designer.selectedElement;
    const config = JSON.parse(el.dataset.config || '{}');
    
    config.x = pxToMm(el.offsetLeft);
    config.y = pxToMm(el.offsetTop);
    config.width = pxToMm(el.offsetWidth);
    config.height = pxToMm(el.offsetHeight);
    
    el.dataset.config = JSON.stringify(config);
}

function deleteSelectedElement() {
    if (designer.selectedElement) {
        designer.selectedElement.remove();
        designer.selectedElement = null;
        updatePropertiesPanel();
    }
}

function changeImage() {
    if (designer.selectedElement && designer.selectedElement.dataset.type === 'image') {
        document.getElementById('image-upload').click();
        
        // Temporarily change handler to update existing element
        const input = document.getElementById('image-upload');
        const originalHandler = input.onchange;
        
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            const formData = new FormData();
            formData.append('image', file);
            
            try {
                const response = await fetch(`${API_BASE}/upload/image`, {
                    method: 'POST',
                    body: formData
                });
                
                const result = await response.json();
                
                if (result.success && designer.selectedElement) {
                    const img = designer.selectedElement.querySelector('img');
                    if (img) {
                        img.src = result.url;
                    }
                    
                    const config = JSON.parse(designer.selectedElement.dataset.config || '{}');
                    config.src = result.url;
                    config.filename = file.name;
                    designer.selectedElement.dataset.config = JSON.stringify(config);
                    
                    updatePropertiesPanel();
                }
            } catch (error) {
                console.error('Upload error:', error);
            }
            
            e.target.value = '';
            input.onchange = handleImageUpload;
        };
    }
}

// ========================================
// Properties Panel
// ========================================

function updatePropertiesPanel() {
    const panel = document.getElementById('properties-content');
    const noSelection = document.querySelector('.no-selection');
    
    if (!designer.selectedElement) {
        panel.style.display = 'none';
        noSelection.style.display = 'block';
        return;
    }
    
    panel.style.display = 'block';
    noSelection.style.display = 'none';
    
    const el = designer.selectedElement;
    const config = JSON.parse(el.dataset.config || '{}');
    const type = config.type;
    
    let html = `
        <div class="property-group">
            <div class="property-group-title">Position</div>
            <div class="property-row">
                <label>X</label>
                <input type="number" id="prop-x" value="${config.x?.toFixed(1) || 0}" step="0.5">
                <label>mm</label>
            </div>
            <div class="property-row">
                <label>Y</label>
                <input type="number" id="prop-y" value="${config.y?.toFixed(1) || 0}" step="0.5">
                <label>mm</label>
            </div>
        </div>
        
        <div class="property-group">
            <div class="property-group-title">Taille</div>
            <div class="property-row">
                <label>L</label>
                <input type="number" id="prop-width" value="${config.width?.toFixed(1) || 20}" step="0.5">
                <label>mm</label>
            </div>
            <div class="property-row">
                <label>H</label>
                <input type="number" id="prop-height" value="${config.height?.toFixed(1) || 10}" step="0.5">
                <label>mm</label>
            </div>
        </div>
    `;
    
    if (type === 'text' || type === 'date') {
        html += `
            <div class="property-group">
                <div class="property-group-title">Texte</div>
                <div class="property-row">
                    <label>Contenu</label>
                    <input type="text" id="prop-value" value="${config.value || config.field || ''}">
                </div>
                <div class="property-row">
                    <label>Champ</label>
                    <select id="prop-field">
                        <option value="">Texte fixe</option>
                        ${designer.template.fields.map(f => 
                            `<option value="${f.name}" ${config.field === f.name ? 'selected' : ''}>${f.name}</option>`
                        ).join('')}
                        <option value="__date__" ${config.field === '__date__' ? 'selected' : ''}>Date auto</option>
                    </select>
                </div>
                <div class="property-row">
                    <label>Taille</label>
                    <input type="number" id="prop-fontSize" value="${config.fontSize || 14}" min="6" max="72">
                    <label>px</label>
                </div>
                <div class="property-row">
                    <label>Couleur</label>
                    <input type="color" id="prop-color" value="${config.color || '#000000'}">
                </div>
                <div class="property-row">
                    <label>Gras</label>
                    <input type="checkbox" id="prop-bold" ${config.bold ? 'checked' : ''}>
                </div>
            </div>
        `;
    }
    
    if (type === 'qrcode' || type === 'barcode') {
        html += `
            <div class="property-group">
                <div class="property-group-title">Données</div>
                <div class="property-row">
                    <label>Champ</label>
                    <select id="prop-field">
                        ${designer.template.fields.map(f => 
                            `<option value="${f.name}" ${config.field === f.name ? 'selected' : ''}>${f.name}</option>`
                        ).join('')}
                    </select>
                </div>
            </div>
        `;
    }
    
    if (type === 'line' || type === 'rect') {
        html += `
            <div class="property-group">
                <div class="property-group-title">Style</div>
                <div class="property-row">
                    <label>Couleur</label>
                    <input type="color" id="prop-color" value="${config.color || '#000000'}">
                </div>
                ${type === 'line' ? `
                <div class="property-row">
                    <label>Pointillé</label>
                    <input type="checkbox" id="prop-dashed" ${config.dashed ? 'checked' : ''}>
                </div>
                ` : ''}
            </div>
        `;
    }
    
    if (type === 'signature') {
        html += `
            <div class="property-group">
                <div class="property-group-title">Style</div>
                <div class="property-row">
                    <label>Taille</label>
                    <input type="number" id="prop-fontSize" value="${config.fontSize || 12}" min="6" max="32">
                    <label>px</label>
                </div>
            </div>
        `;
    }
    
    if (type === 'image') {
        html += `
            <div class="property-group">
                <div class="property-group-title">Image</div>
                <div class="property-row">
                    <label>Source</label>
                    <input type="text" id="prop-src" value="${config.src || ''}" readonly style="font-size: 0.75rem;">
                </div>
                <div class="property-row">
                    <button class="btn btn-sm btn-outline" onclick="changeImage()">Changer l'image</button>
                </div>
            </div>
        `;
    }
    
    html += `
        <button class="btn btn-secondary btn-delete-element" onclick="deleteSelectedElement()">
            Supprimer l'élément
        </button>
    `;
    
    panel.innerHTML = html;
    
    // Add event listeners
    panel.querySelectorAll('input, select').forEach(input => {
        input.addEventListener('change', applyPropertyChange);
        input.addEventListener('input', applyPropertyChange);
    });
}

function applyPropertyChange() {
    if (!designer.selectedElement) return;
    
    const el = designer.selectedElement;
    const config = JSON.parse(el.dataset.config || '{}');
    
    // Position
    const x = parseFloat(document.getElementById('prop-x')?.value) || 0;
    const y = parseFloat(document.getElementById('prop-y')?.value) || 0;
    const width = parseFloat(document.getElementById('prop-width')?.value) || 20;
    const height = parseFloat(document.getElementById('prop-height')?.value) || 10;
    
    el.style.left = `${mmToPx(x)}px`;
    el.style.top = `${mmToPx(y)}px`;
    el.style.width = `${mmToPx(width)}px`;
    el.style.height = `${mmToPx(height)}px`;
    
    config.x = x;
    config.y = y;
    config.width = width;
    config.height = height;
    
    // Text properties
    if (config.type === 'text' || config.type === 'date') {
        const value = document.getElementById('prop-value')?.value || '';
        const field = document.getElementById('prop-field')?.value || '';
        const fontSize = parseInt(document.getElementById('prop-fontSize')?.value) || 14;
        const color = document.getElementById('prop-color')?.value || '#000000';
        const bold = document.getElementById('prop-bold')?.checked || false;
        
        config.value = field ? undefined : value;
        config.field = field || undefined;
        config.fontSize = fontSize;
        config.color = color;
        config.bold = bold;
        
        el.textContent = field || value || 'Texte';
        el.style.fontSize = `${fontSize}px`;
        el.style.color = color;
        el.style.fontWeight = bold ? 'bold' : 'normal';
    }
    
    // QR/Barcode
    if (config.type === 'qrcode' || config.type === 'barcode') {
        config.field = document.getElementById('prop-field')?.value || 'content';
    }
    
    // Line/Rect
    if (config.type === 'line' || config.type === 'rect') {
        config.color = document.getElementById('prop-color')?.value || '#000000';
        if (config.type === 'line') {
            config.dashed = document.getElementById('prop-dashed')?.checked || false;
            el.style.borderStyle = config.dashed ? 'dashed' : 'solid';
        }
        el.style.backgroundColor = config.type === 'line' ? config.color : 'transparent';
        if (config.type === 'rect') {
            el.style.borderColor = config.color;
        }
    }
    
    // Signature
    if (config.type === 'signature') {
        const fontSize = parseInt(document.getElementById('prop-fontSize')?.value) || 12;
        config.fontSize = fontSize;
        el.style.fontSize = `${fontSize}px`;
    }
    
    el.dataset.config = JSON.stringify(config);
}

// ========================================
// Zoom
// ========================================

function initZoom() {
    document.getElementById('zoom-in').addEventListener('click', () => {
        designer.zoom = Math.min(designer.zoom + 0.25, 3);
        applyZoom();
    });
    
    document.getElementById('zoom-out').addEventListener('click', () => {
        designer.zoom = Math.max(designer.zoom - 0.25, 0.5);
        applyZoom();
    });
    
    document.getElementById('zoom-fit').addEventListener('click', () => {
        designer.zoom = 1;
        applyZoom();
    });
}

function applyZoom() {
    document.getElementById('zoom-level').textContent = `${Math.round(designer.zoom * 100)}%`;
    updateCanvas();
    
    // Update all elements
    document.querySelectorAll('.design-element').forEach(el => {
        const config = JSON.parse(el.dataset.config || '{}');
        el.style.left = `${mmToPx(config.x || 0)}px`;
        el.style.top = `${mmToPx(config.y || 0)}px`;
        el.style.width = `${mmToPx(config.width || 20)}px`;
        el.style.height = `${mmToPx(config.height || 10)}px`;
    });
}

// ========================================
// Modals
// ========================================

function initModals() {
    document.querySelectorAll('.modal-close, .modal-backdrop').forEach(el => {
        el.addEventListener('click', closeAllModals);
    });
    
    document.getElementById('btn-preview').addEventListener('click', showPreview);
}

function openModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeAllModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
}

async function showPreview() {
    const template = getTemplateData();
    
    // Test data
    const testData = {};
    designer.template.fields.forEach(f => {
        testData[f.name] = f.name === 'content' ? 'https://example.com' : `Test ${f.label}`;
    });
    
    try {
        const response = await fetch(`${API_BASE}/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ template, data: testData })
        });
        
        const result = await response.json();
        
        if (result.success) {
            document.getElementById('preview-image').innerHTML = 
                `<img src="${result.url}?t=${Date.now()}" alt="Aperçu">`;
            openModal('preview-modal');
        }
    } catch (error) {
        console.error('Preview error:', error);
        alert('Erreur lors de la génération de l\'aperçu');
    }
}

// ========================================
// Save & Export
// ========================================

function initSaveExport() {
    document.getElementById('btn-save').addEventListener('click', saveTemplate);
    document.getElementById('btn-export').addEventListener('click', exportTemplate);
    document.getElementById('template-name').addEventListener('change', (e) => {
        designer.template.name = e.target.value;
    });
}

function getTemplateData() {
    const elements = [];
    
    document.querySelectorAll('.design-element').forEach(el => {
        const config = JSON.parse(el.dataset.config || '{}');
        elements.push(config);
    });
    
    return {
        ...designer.template,
        name: document.getElementById('template-name').value,
        elements
    };
}

async function saveTemplate() {
    const template = getTemplateData();
    const id = designer.template.id || template.name.toLowerCase().replace(/\s+/g, '-');
    
    try {
        const method = designer.template.id ? 'PUT' : 'POST';
        const url = designer.template.id ? 
            `${API_BASE}/templates/${id}` : 
            `${API_BASE}/templates`;
        
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...template, id })
        });
        
        if (response.ok) {
            designer.template.id = id;
            alert('Template sauvegardé !');
        }
    } catch (error) {
        console.error('Save error:', error);
        alert('Erreur lors de la sauvegarde');
    }
}

function exportTemplate() {
    const template = getTemplateData();
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `${template.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (designer.selectedElement && document.activeElement.tagName !== 'INPUT') {
            deleteSelectedElement();
        }
    }
    
    if (e.key === 'Escape') {
        closeAllModals();
        if (designer.selectedElement) {
            designer.selectedElement.classList.remove('selected');
            designer.selectedElement = null;
            updatePropertiesPanel();
        }
    }
});

// Click outside to deselect (only on canvas background)
document.getElementById('canvas-wrapper').addEventListener('click', (e) => {
    // Only deselect if clicking directly on the wrapper background, not on elements
    if (e.target.id === 'canvas-wrapper') {
        if (designer.selectedElement) {
            designer.selectedElement.classList.remove('selected');
            designer.selectedElement = null;
            updatePropertiesPanel();
        }
    }
});

// Prevent any interference from the properties panel
const propertiesPanel = document.getElementById('properties-panel');
if (propertiesPanel) {
    ['mousedown', 'click', 'focus'].forEach(eventType => {
        propertiesPanel.addEventListener(eventType, (e) => {
            e.stopPropagation();
        }, true);
    });
}

// Prevent deselection when interacting with inputs
document.addEventListener('mousedown', (e) => {
    // If clicking on an input, select, or button in the properties panel, don't deselect
    if (e.target.closest('#properties-panel') || 
        e.target.closest('.toolbox') ||
        e.target.closest('.designer-header')) {
        return;
    }
}, true);

