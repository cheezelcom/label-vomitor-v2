/**
 * Module d'impression
 * Utilise CUPS via la commande lp sur macOS/Linux
 */

const { exec } = require('child_process');
const util = require('util');

const execAsync = util.promisify(exec);

/**
 * Liste les imprimantes disponibles
 */
async function getPrinters() {
    try {
        const { stdout } = await execAsync('lpstat -p 2>/dev/null || echo ""');
        const printers = [];
        
        const lines = stdout.split('\n').filter(line => line.trim());
        for (const line of lines) {
            const match = line.match(/printer\s+(\S+)/i);
            if (match) {
                printers.push({
                    name: match[1],
                    status: line.includes('idle') ? 'idle' : 
                            line.includes('printing') ? 'printing' : 'unknown'
                });
            }
        }
        
        return printers;
    } catch (error) {
        console.error('Error listing printers:', error);
        return [];
    }
}

/**
 * Récupère l'imprimante par défaut
 */
async function getDefaultPrinter() {
    try {
        const { stdout } = await execAsync('lpstat -d 2>/dev/null || echo ""');
        const match = stdout.match(/system default destination:\s*(\S+)/i);
        return match ? match[1] : null;
    } catch (error) {
        console.error('Error getting default printer:', error);
        return null;
    }
}

/**
 * Imprime une image
 * @param {string} imagePath - Chemin vers l'image PNG
 * @param {Object} options - Options d'impression
 */
async function printImage(imagePath, options = {}) {
    const {
        printer,
        copies = 1,
        width,
        height,
        unit = 'mm'
    } = options;
    
    // Construire la commande lp
    let cmd = 'lp';
    
    // Imprimante spécifique
    if (printer) {
        cmd += ` -d "${printer}"`;
    }
    
    // Nombre de copies
    if (copies > 1) {
        cmd += ` -n ${copies}`;
    }
    
    // Options d'impression
    const printOptions = [];
    
    // Format de page personnalisé
    if (width && height) {
        let mediaSize;
        if (unit === 'mm') {
            mediaSize = `Custom.${width}x${height}mm`;
        } else if (unit === 'in') {
            mediaSize = `Custom.${width}x${height}in`;
        }
        if (mediaSize) {
            printOptions.push(`media=${mediaSize}`);
        }
    }
    
    // Orientation
    printOptions.push('orientation-requested=3'); // Portrait
    
    // Qualité
    printOptions.push('print-quality=5'); // High
    
    // Pas de marges
    printOptions.push('fit-to-page=false');
    
    if (printOptions.length > 0) {
        cmd += ` -o "${printOptions.join(' ')}"`;
    }
    
    // Fichier à imprimer
    cmd += ` "${imagePath}"`;
    
    console.log('Print command:', cmd);
    
    try {
        const { stdout, stderr } = await execAsync(cmd);
        
        // Extraire l'ID du job
        const jobMatch = stdout.match(/request id is (\S+)/i);
        const jobId = jobMatch ? jobMatch[1] : null;
        
        return {
            success: true,
            jobId,
            command: cmd,
            stdout,
            stderr
        };
    } catch (error) {
        console.error('Print error:', error);
        throw new Error(`Erreur d'impression: ${error.message}`);
    }
}

/**
 * Annule un job d'impression
 */
async function cancelJob(jobId) {
    try {
        await execAsync(`cancel ${jobId}`);
        return { success: true };
    } catch (error) {
        throw new Error(`Erreur lors de l'annulation: ${error.message}`);
    }
}

/**
 * Vérifie le statut d'un job
 */
async function getJobStatus(jobId) {
    try {
        const { stdout } = await execAsync(`lpstat -o ${jobId} 2>/dev/null || echo ""`);
        if (!stdout.trim()) {
            return { status: 'completed' };
        }
        return { status: 'pending', info: stdout.trim() };
    } catch (error) {
        return { status: 'unknown', error: error.message };
    }
}

module.exports = {
    getPrinters,
    getDefaultPrinter,
    printImage,
    cancelJob,
    getJobStatus
};

