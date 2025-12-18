# 🏷️ Label Vomitor v2

Générateur d'étiquettes avec API REST pour imprimantes thermiques.

![Dashboard](https://img.shields.io/badge/Dashboard-React--less-orange)
![API](https://img.shields.io/badge/API-REST-green)
![Node.js](https://img.shields.io/badge/Node.js-18+-blue)

## ✨ Fonctionnalités

- **Dashboard Web** - Interface moderne pour créer et imprimer des étiquettes
- **Designer Visuel** - Éditeur WYSIWYG pour créer vos templates
- **API REST** - Intégration facile avec vos applications
- **Templates JSON** - Créez, importez, exportez vos modèles
- **Multi-formats** - QR codes, codes-barres, texte, images
- **Impression directe** - Compatible imprimantes thermiques (CUPS/lp)

## 🚀 Installation

```bash
# Cloner le repo
git clone https://github.com/VOTRE_USER/label-vomitor-v2.git
cd label-vomitor-v2

# Installer les dépendances
npm install

# Lancer le serveur
npm start
```

Ouvrir http://localhost:3000

## 📐 Formats supportés

| Format | Dimensions | Usage |
|--------|------------|-------|
| QR Code | 30×60 mm | Produits, inventaire |
| Expédition | 4"×6" | Colis, shipping |
| Personnalisé | Variable | Via le Designer |

## 🔌 API REST

### Générer une étiquette

```bash
POST /api/generate
Content-Type: application/json

{
  "templateId": "qr-standard",
  "data": {
    "content": "https://example.com",
    "title": "Mon Produit"
  }
}
```

### Imprimer directement

```bash
POST /api/print
Content-Type: application/json

{
  "templateId": "shipping-standard",
  "data": {
    "sender": { "name": "Expéditeur", "address": "...", "city": "..." },
    "recipient": { "name": "Destinataire", "address": "...", "city": "..." }
  },
  "copies": 1
}
```

### Autres endpoints

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/api/templates` | Liste des templates |
| GET | `/api/templates/:id` | Détails d'un template |
| POST | `/api/templates` | Créer un template |
| PUT | `/api/templates/:id` | Modifier un template |
| DELETE | `/api/templates/:id` | Supprimer un template |
| GET | `/api/printers` | Liste des imprimantes |
| POST | `/api/upload/image` | Uploader une image |

## 🎨 Designer Visuel

Accessible via `/designer.html` ou le bouton "Designer" dans le dashboard.

### Éléments disponibles
- 📝 Texte (fixe ou dynamique)
- ⬡ QR Code
- ║║║ Code-barres (Code128)
- ─ Lignes
- ▢ Rectangles
- 📅 Date automatique
- 🍑 Signature personnalisée
- 🖼 Images (PNG, JPG, SVG)

## 📁 Structure

```
label-vomitor-v2/
├── server.js           # Serveur Express + API
├── lib/
│   ├── generator.js    # Génération PNG (node-canvas)
│   └── printer.js      # Impression CUPS
├── templates/          # Templates JSON
├── public/
│   ├── index.html      # Dashboard
│   ├── designer.html   # Éditeur visuel
│   ├── css/
│   └── js/
└── output/             # PNG générés
```

## ⚙️ Configuration

Fichier `config.json` :

```json
{
  "defaultTemplates": {
    "qr": "qr-standard",
    "shipping": "shipping-standard"
  },
  "printerSettings": {
    "defaultPrinter": "VLabel_Printer_1",
    "allowedPrinters": ["VLabel_Printer_1"],
    "filterEnabled": true
  }
}
```

## 🖨️ Imprimantes compatibles

- Toute imprimante thermique compatible CUPS
- Testé avec : ByteCintia, VEVOR, Dymo, Zebra

## 📝 License

MIT

---

Made with 🍑 by Abricot Labs

