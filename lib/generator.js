/**
 * Générateur d'étiquettes PNG
 * Utilise node-canvas pour le rendu
 */

const { createCanvas, registerFont, loadImage } = require('canvas');
const QRCode = require('qrcode');
const bwipjs = require('bwip-js');
const path = require('path');

// DPI pour impression thermique
const DPI = 203;

// Conversion mm vers pixels
function mmToPx(mm) {
    return Math.round((mm / 25.4) * DPI);
}

// Conversion pouces vers pixels
function inToPx(inches) {
    return Math.round(inches * DPI);
}

// Conversion selon l'unité
function toPx(value, unit) {
    switch (unit) {
        case 'mm': return mmToPx(value);
        case 'in': return inToPx(value);
        case 'px': return value;
        default: return mmToPx(value);
    }
}

/**
 * Génère une étiquette PNG
 * @param {Object} template - Définition du template
 * @param {Object} data - Données à insérer
 * @returns {Buffer} - Image PNG
 */
async function generateLabel(template, data) {
    const unit = template.size.unit || 'mm';
    const width = toPx(template.size.width, unit);
    const height = toPx(template.size.height, unit);
    
    // Créer le canvas avec fond blanc explicite
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d', { alpha: false });
    
    // FORCER le fond blanc - pixel par pixel si nécessaire
    const bgColor = template.background || '#ffffff';
    
    // Méthode 1: fillRect classique
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    
    // Méthode 2: ImageData pour garantir le fond blanc
    const imageData = ctx.getImageData(0, 0, width, height);
    const pixels = imageData.data;
    
    // Convertir couleur hex en RGB
    const r = parseInt(bgColor.slice(1, 3), 16) || 255;
    const g = parseInt(bgColor.slice(3, 5), 16) || 255;
    const b = parseInt(bgColor.slice(5, 7), 16) || 255;
    
    for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = r;       // R
        pixels[i + 1] = g;   // G
        pixels[i + 2] = b;   // B
        pixels[i + 3] = 255; // A (opaque)
    }
    ctx.putImageData(imageData, 0, 0);
    
    // Dessiner chaque élément
    for (const element of template.elements || []) {
        await drawElement(ctx, element, data, unit, width, height);
    }
    
    return canvas.toBuffer('image/png');
}

/**
 * Dessine un élément sur le canvas
 */
async function drawElement(ctx, element, data, unit, canvasWidth, canvasHeight) {
    // Vérifier les conditions d'affichage
    if (element.conditionalField) {
        const conditionValue = data && data[element.conditionalField];
        if (!conditionValue || conditionValue === 'false' || conditionValue === false) {
            return; // Ne pas dessiner cet élément
        }
    }
    
    const x = toPx(element.x || 0, unit);
    const y = toPx(element.y || 0, unit);
    const w = element.width ? toPx(element.width, unit) : null;
    const h = element.height ? toPx(element.height, unit) : null;
    
    // Récupérer la valeur depuis data
    let value = element.value;
    if (element.field && data) {
        value = getNestedValue(data, element.field) || element.default || '';
    }
    
    // Récupérer la taille de police dynamique si définie
    let fontSize = element.fontSize;
    if (element.fontSizeField && data && data[element.fontSizeField]) {
        fontSize = parseInt(data[element.fontSizeField]) || fontSize;
        if (element.fontSizeRatio) {
            fontSize = Math.round(fontSize * element.fontSizeRatio);
        }
    }
    
    switch (element.type) {
        case 'text':
            drawText(ctx, { ...element, x, y, width: w, height: h, value, fontSize });
            break;
            
        case 'qrcode':
            await drawQRCode(ctx, { ...element, x, y, width: w || 100, height: h || 100, value });
            break;
            
        case 'barcode':
            await drawBarcode(ctx, { ...element, x, y, width: w, height: h || 50, value });
            break;
        
        case 'signature':
            await drawSignature(ctx, { ...element, x, y, width: w, height: h });
            break;
            
        case 'line':
            drawLine(ctx, { ...element, x, y, width: w, height: h });
            break;
            
        case 'rect':
            drawRect(ctx, { ...element, x, y, width: w, height: h });
            break;
            
        case 'image':
            await drawImage(ctx, { ...element, x, y, width: w, height: h, value });
            break;
    }
}

/**
 * Récupère une valeur imbriquée (ex: "sender.name")
 * Gère aussi les champs spéciaux comme __date__
 */
function getNestedValue(obj, path) {
    // Champs spéciaux
    if (path === '__date__') {
        return formatDate(new Date());
    }
    if (path === '__datetime__') {
        return formatDateTime(new Date());
    }
    if (path === '__time__') {
        return formatTime(new Date());
    }
    
    return path.split('.').reduce((acc, part) => acc && acc[part], obj);
}

/**
 * Formate une date en français (ex: "18 décembre 2025")
 */
function formatDate(date) {
    const months = [
        'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
        'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
    ];
    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Formate une date avec heure
 */
function formatDateTime(date) {
    return `${formatDate(date)} à ${formatTime(date)}`;
}

/**
 * Formate l'heure
 */
function formatTime(date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/**
 * Dessine du texte
 */
function drawText(ctx, element) {
    const { x, y, value, width } = element;
    
    if (!value) return;
    
    // Style
    const fontSize = element.fontSize || 12;
    const fontFamily = element.fontFamily || 'Arial';
    const fontWeight = element.bold ? 'bold' : 'normal';
    const fontStyle = element.italic ? 'italic' : 'normal';
    
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = element.color || '#000000';
    ctx.textAlign = element.align || 'left';
    ctx.textBaseline = 'top';
    
    // Transformer le texte si nécessaire
    let text = String(value);
    if (element.uppercase) text = text.toUpperCase();
    if (element.lowercase) text = text.toLowerCase();
    
    // Wrapping si largeur définie
    if (width && element.wrap) {
        const lines = wrapText(ctx, text, width);
        const lineHeight = fontSize * 1.2;
        lines.forEach((line, i) => {
            ctx.fillText(line, x, y + (i * lineHeight));
        });
    } else {
        ctx.fillText(text, x, y);
    }
}

/**
 * Wrap du texte
 */
function wrapText(ctx, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let currentLine = '';
    
    for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        const metrics = ctx.measureText(testLine);
        
        if (metrics.width > maxWidth && currentLine) {
            lines.push(currentLine);
            currentLine = word;
        } else {
            currentLine = testLine;
        }
    }
    
    if (currentLine) {
        lines.push(currentLine);
    }
    
    return lines;
}

/**
 * Dessine un QR Code
 */
async function drawQRCode(ctx, element) {
    const { x, y, width, height, value } = element;
    
    if (!value) return;
    
    try {
        const qrBuffer = await QRCode.toBuffer(value, {
            width: width,
            margin: element.margin || 1,
            color: {
                dark: element.color || '#000000',
                light: element.background || '#ffffff'
            }
        });
        
        const img = await loadImage(qrBuffer);
        ctx.drawImage(img, x, y, width, height || width);
    } catch (error) {
        console.error('QR Code error:', error);
    }
}

/**
 * Dessine un code-barres
 */
async function drawBarcode(ctx, element) {
    const { x, y, width, height, value } = element;
    
    if (!value) return;
    
    try {
        const png = await bwipjs.toBuffer({
            bcid: element.format || 'code128',
            text: value,
            scale: 3,
            height: 10,
            includetext: element.showText !== false,
            textxalign: 'center',
            textsize: 10
        });
        
        const img = await loadImage(png);
        const aspectRatio = img.width / img.height;
        const finalWidth = width || (height * aspectRatio);
        const finalHeight = height || (width / aspectRatio);
        
        ctx.drawImage(img, x, y, finalWidth, finalHeight);
    } catch (error) {
        console.error('Barcode error:', error);
    }
}

/**
 * Dessine la signature Abricot Labs
 */
async function drawSignature(ctx, element) {
    const { x, y, width, height } = element;
    
    // Dessiner "abricot labs" en texte stylisé
    const fontSize = height ? Math.round(height * 0.7 * 3.78) : 8; // Conversion approximative
    
    ctx.save();
    
    // Dessiner l'icône abricot (cercle orange)
    const iconSize = fontSize * 0.9;
    const iconX = x;
    const iconY = y + (height ? height * 3.78 / 2 : fontSize / 2);
    
    // Gradient pour l'abricot
    const gradient = ctx.createLinearGradient(iconX, iconY - iconSize/2, iconX + iconSize, iconY + iconSize/2);
    gradient.addColorStop(0, '#FF9500');
    gradient.addColorStop(1, '#FF6B00');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(iconX + iconSize/2, iconY, iconSize/2, 0, Math.PI * 2);
    ctx.fill();
    
    // Reflet sur l'abricot
    ctx.fillStyle = 'rgba(255, 179, 71, 0.5)';
    ctx.beginPath();
    ctx.ellipse(iconX + iconSize/3, iconY - iconSize/4, iconSize/4, iconSize/3, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // Texte "abricot labs"
    ctx.font = `500 ${fontSize}px monospace`;
    ctx.fillStyle = '#3a3a3a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('abricot labs', iconX + iconSize + 4, iconY);
    
    ctx.restore();
}

/**
 * Dessine une ligne
 */
function drawLine(ctx, element) {
    const { x, y, width, height } = element;
    
    ctx.strokeStyle = element.color || '#000000';
    ctx.lineWidth = element.thickness || 1;
    
    if (element.dashed) {
        ctx.setLineDash(element.dashPattern || [5, 5]);
    } else {
        ctx.setLineDash([]);
    }
    
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (width || 0), y + (height || 0));
    ctx.stroke();
}

/**
 * Dessine un rectangle
 */
function drawRect(ctx, element) {
    const { x, y, width, height } = element;
    
    if (element.fill) {
        ctx.fillStyle = element.fill;
        ctx.fillRect(x, y, width, height);
    }
    
    if (element.stroke) {
        ctx.strokeStyle = element.stroke;
        ctx.lineWidth = element.thickness || 1;
        ctx.strokeRect(x, y, width, height);
    }
}

/**
 * Dessine une image
 */
async function drawImage(ctx, element) {
    const { x, y, width, height } = element;
    const src = element.src || element.value;
    
    if (!src) return;
    
    try {
        // Si c'est un chemin relatif, le convertir en chemin absolu
        let imagePath = src;
        if (src.startsWith('/uploads/')) {
            imagePath = path.join(__dirname, '..', 'public', src);
        } else if (src.startsWith('/')) {
            imagePath = path.join(__dirname, '..', 'public', src);
        }
        
        const img = await loadImage(imagePath);
        const w = width || img.width;
        const h = height || img.height;
        ctx.drawImage(img, x, y, w, h);
    } catch (error) {
        console.error('Image error:', error, 'src:', src);
    }
}

module.exports = { generateLabel, mmToPx, inToPx, toPx };

