/**
 * ÉTIQUETEUSE - Serveur API
 * Génération et impression d'étiquettes
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs').promises;
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

const { generateLabel } = require('./lib/generator');
const { printImage, getPrinters, getDefaultPrinter } = require('./lib/printer');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.use('/output', express.static('output'));
app.use('/uploads', express.static('public/uploads'));

// Multer pour upload de fichiers
const upload = multer({ 
    dest: 'uploads/',
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB max
});

// ========================================
// TEMPLATES API
// ========================================

const TEMPLATES_DIR = path.join(__dirname, 'templates');
const CONFIG_FILE = path.join(__dirname, 'config.json');

// Charger la config
async function loadConfig() {
    try {
        const data = await fs.readFile(CONFIG_FILE, 'utf-8');
        return JSON.parse(data);
    } catch {
        return { defaultTemplates: {}, printerSettings: {} };
    }
}

// Sauvegarder la config
async function saveConfig(config) {
    await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2));
}

// GET /api/templates - Liste tous les templates
app.get('/api/templates', async (req, res) => {
    try {
        const files = await fs.readdir(TEMPLATES_DIR);
        const templates = [];
        
        for (const file of files) {
            if (file.endsWith('.json')) {
                const content = await fs.readFile(path.join(TEMPLATES_DIR, file), 'utf-8');
                const template = JSON.parse(content);
                templates.push({
                    id: file.replace('.json', ''),
                    ...template
                });
            }
        }
        
        const config = await loadConfig();
        res.json({ templates, defaults: config.defaultTemplates || {} });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/templates/:id - Récupère un template
app.get('/api/templates/:id', async (req, res) => {
    try {
        const filePath = path.join(TEMPLATES_DIR, `${req.params.id}.json`);
        const content = await fs.readFile(filePath, 'utf-8');
        res.json(JSON.parse(content));
    } catch (error) {
        res.status(404).json({ error: 'Template non trouvé' });
    }
});

// POST /api/templates - Crée un nouveau template
app.post('/api/templates', async (req, res) => {
    try {
        const template = req.body;
        const id = template.id || uuidv4();
        delete template.id;
        
        await fs.writeFile(
            path.join(TEMPLATES_DIR, `${id}.json`),
            JSON.stringify(template, null, 2)
        );
        
        res.json({ id, ...template });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// PUT /api/templates/:id - Met à jour un template
app.put('/api/templates/:id', async (req, res) => {
    try {
        const template = req.body;
        await fs.writeFile(
            path.join(TEMPLATES_DIR, `${req.params.id}.json`),
            JSON.stringify(template, null, 2)
        );
        res.json({ id: req.params.id, ...template });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE /api/templates/:id - Supprime un template
app.delete('/api/templates/:id', async (req, res) => {
    try {
        await fs.unlink(path.join(TEMPLATES_DIR, `${req.params.id}.json`));
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/upload/image - Upload une image
app.post('/api/upload/image', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Image requise' });
        }
        
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (!['.png', '.jpg', '.jpeg', '.svg'].includes(ext)) {
            await fs.unlink(req.file.path);
            return res.status(400).json({ error: 'Format non supporté. Utilisez PNG, JPG ou SVG.' });
        }
        
        const filename = `img-${Date.now()}${ext}`;
        const destPath = path.join(__dirname, 'public/uploads', filename);
        
        await fs.rename(req.file.path, destPath);
        
        res.json({ 
            success: true, 
            filename,
            url: `/uploads/${filename}`
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST /api/templates/import - Importe un template
app.post('/api/templates/import', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Fichier requis' });
        }
        
        const content = await fs.readFile(req.file.path, 'utf-8');
        const template = JSON.parse(content);
        const id = template.id || uuidv4();
        delete template.id;
        
        await fs.writeFile(
            path.join(TEMPLATES_DIR, `${id}.json`),
            JSON.stringify(template, null, 2)
        );
        
        // Cleanup uploaded file
        await fs.unlink(req.file.path);
        
        res.json({ id, ...template });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/templates/:id/default - Définit un template par défaut
app.post('/api/templates/:id/default', async (req, res) => {
    try {
        const { category } = req.body; // 'qr' ou 'shipping'
        const config = await loadConfig();
        
        if (!config.defaultTemplates) config.defaultTemplates = {};
        config.defaultTemplates[category] = req.params.id;
        
        await saveConfig(config);
        res.json({ success: true, defaults: config.defaultTemplates });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========================================
// GÉNÉRATION & IMPRESSION API
// ========================================

// POST /api/generate - Génère une étiquette (retourne PNG)
app.post('/api/generate', async (req, res) => {
    try {
        const { templateId, data } = req.body;
        console.log('Generate request:', { templateId, data });
        
        // Charger le template
        let template;
        if (templateId) {
            const templatePath = path.join(TEMPLATES_DIR, `${templateId}.json`);
            console.log('Loading template from:', templatePath);
            const content = await fs.readFile(templatePath, 'utf-8');
            template = JSON.parse(content);
        } else {
            template = req.body.template;
        }
        
        if (!template) {
            return res.status(400).json({ error: 'Template requis' });
        }
        
        // Générer l'image
        console.log('Generating label...');
        const buffer = await generateLabel(template, data);
        console.log('Generated buffer size:', buffer.length);
        
        // Sauvegarder temporairement
        const filename = `label-${Date.now()}.png`;
        const filepath = path.join(__dirname, 'output', filename);
        await fs.writeFile(filepath, buffer);
        console.log('Saved to:', filepath);
        
        res.json({ 
            success: true, 
            filename,
            url: `/output/${filename}`,
            base64: buffer.toString('base64')
        });
    } catch (error) {
        console.error('Generate error:', error);
        res.status(500).json({ error: error.message, stack: error.stack });
    }
});

// POST /api/print - Génère et imprime une étiquette
app.post('/api/print', async (req, res) => {
    try {
        const { templateId, data, printer, copies = 1 } = req.body;
        
        // Charger le template
        let template;
        if (templateId) {
            const content = await fs.readFile(path.join(TEMPLATES_DIR, `${templateId}.json`), 'utf-8');
            template = JSON.parse(content);
        } else {
            template = req.body.template;
        }
        
        if (!template) {
            return res.status(400).json({ error: 'Template requis' });
        }
        
        // Générer l'image
        const buffer = await generateLabel(template, data);
        
        // Sauvegarder
        const filename = `print-${Date.now()}.png`;
        const filepath = path.join(__dirname, 'output', filename);
        await fs.writeFile(filepath, buffer);
        
        // Imprimer
        const result = await printImage(filepath, { 
            printer, 
            copies,
            width: template.size.width,
            height: template.size.height,
            unit: template.size.unit
        });
        
        res.json({ 
            success: true, 
            printed: true,
            filename,
            ...result
        });
    } catch (error) {
        console.error('Print error:', error);
        res.status(500).json({ error: error.message });
    }
});

// GET /api/printers - Liste les imprimantes (filtrées selon config)
app.get('/api/printers', async (req, res) => {
    try {
        let printers = await getPrinters();
        const config = await loadConfig();
        const printerSettings = config.printerSettings || {};
        
        // Filtrer les imprimantes si configuré
        if (printerSettings.filterEnabled && printerSettings.allowedPrinters?.length > 0) {
            printers = printers.filter(p => 
                printerSettings.allowedPrinters.includes(p.name)
            );
        }
        
        // Utiliser l'imprimante par défaut de la config si définie
        const defaultPrinter = printerSettings.defaultPrinter || await getDefaultPrinter();
        
        res.json({ printers, default: defaultPrinter });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========================================
// CONFIG API
// ========================================

// GET /api/config - Récupère la config
app.get('/api/config', async (req, res) => {
    try {
        const config = await loadConfig();
        res.json(config);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// PUT /api/config - Met à jour la config
app.put('/api/config', async (req, res) => {
    try {
        const config = req.body;
        await saveConfig(config);
        res.json(config);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========================================
// DÉMARRAGE
// ========================================

app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════╗
║         🏷️  ÉTIQUETEUSE v1.0.0            ║
╠═══════════════════════════════════════════╣
║  Dashboard:  http://localhost:${PORT}          ║
║  API:        http://localhost:${PORT}/api      ║
╚═══════════════════════════════════════════╝
    `);
});

