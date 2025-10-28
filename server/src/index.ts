import express = require('express');
import cors = require('cors');
import morgan = require('morgan');
import { z } from 'zod';
import fs = require('fs');
import path = require('path');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// JSON file storage
const dataDir = path.resolve(process.cwd(), 'data');
const dbPath = path.join(dataDir, 'db.json');

type Db = {
    medications: any[];
    prescriptions: any[];
};

function ensureDb(): Db {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(dbPath)) fs.writeFileSync(dbPath, JSON.stringify({ medications: [], prescriptions: [] }, null, 2));
    const parsed: Db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    return parsed;
}

function writeDb(db: Db) {
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
}

const PrescriptionSchema = z.object({
    id: z.string(),
    patientName: z.string(),
    doctorName: z.string(),
    medication: z.string(),
    dosage: z.string(),
    quantity: z.string().optional(),
    instructions: z.string().optional(),
    issueDate: z.string(),
    expiryDate: z.string(),
    status: z.enum(['active', 'dispensed']),
    validated: z.boolean()
});

app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
});

// Simple dosage knowledge base (placeholder for open-source data integration)
const maxDailyMgByMedication: Record<string, number> = {
    // illustrative values only
    'acetaminophen': 4000, // 4g/day typical adult max
    'paracetamol': 4000,
    'ibuprofen': 1200, // OTC max; Rx may be higher
    'amoxicillin': 1500
};

function parseMg(input: string): number | null {
    if (!input) return null;
    const match = String(input).toLowerCase().match(/([\d.]+)\s*(mg|g)/);
    if (!match) return null;
    const value = parseFloat(match[1]);
    const unit = match[2];
    if (Number.isNaN(value)) return null;
    return unit === 'g' ? value * 1000 : value;
}

function timesPerDay(freq: string): number {
    switch ((freq || '').toLowerCase()) {
        case 'once-daily': return 1;
        case 'twice-daily': return 2;
        case 'three-times-daily': return 3;
        default: return 1;
    }
}

app.post('/api/alerts/check', (req, res) => {
    const { medication, dosage, frequency } = req.body || {};
    const medKey = String(medication || '').toLowerCase().trim();
    const doseMg = parseMg(String(dosage || ''));
    const tpd = timesPerDay(String(frequency || 'once-daily'));
    const alerts: Array<{ level: 'info' | 'warn' | 'error'; message: string }> = [];
    if (!medKey || doseMg == null) {
        return res.json({ alerts });
    }
    const maxDaily = maxDailyMgByMedication[medKey];
    if (maxDaily) {
        const estDaily = doseMg * tpd;
        if (estDaily > maxDaily) {
            alerts.push({ level: 'error', message: `Estimated daily dose ${Math.round(estDaily)}mg exceeds recommended max ${maxDaily}mg for ${medication}.` });
        } else if (estDaily > maxDaily * 0.8) {
            alerts.push({ level: 'warn', message: `Estimated daily dose ${Math.round(estDaily)}mg is near the recommended max ${maxDaily}mg for ${medication}.` });
        }
    }
    res.json({ alerts });
});

app.get('/api/prescriptions', (_req, res) => {
    try {
        const db = ensureDb();
        res.json(db.prescriptions);
    } catch (error) {
        console.error('Error getting prescriptions:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/prescriptions', (req, res) => {
    try {
        const parse = PrescriptionSchema.safeParse(req.body);
        if (!parse.success) return res.status(400).json({ error: parse.error.flatten() });

        const db = ensureDb();
        db.prescriptions.unshift(parse.data);
        writeDb(db);
        res.status(201).json(parse.data);
    } catch (error) {
        console.error('Error creating prescription:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/prescriptions/:id', (req, res) => {
    try {
        const db = ensureDb();
        const found = db.prescriptions.find(p => p.id.toLowerCase() === String(req.params.id).toLowerCase());
        if (!found) return res.status(404).json({ error: 'not-found' });
        res.json(found);
    } catch (error) {
        console.error('Error getting prescription:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/prescriptions/:id/dispense', (req, res) => {
    try {
        const db = ensureDb();
        const idx = db.prescriptions.findIndex(p => p.id.toLowerCase() === String(req.params.id).toLowerCase());
        if (idx === -1) return res.status(404).json({ error: 'not-found' });
        db.prescriptions[idx].status = 'dispensed';
        writeDb(db);
        res.json(db.prescriptions[idx]);
    } catch (error) {
        console.error('Error dispensing prescription:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/medications', (_req, res) => {
    try {
        const db = ensureDb();
        res.json(db.medications);
    } catch (error) {
        console.error('Error getting medications:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/medications', (req, res) => {
    try {
        const db = ensureDb();
        db.medications.unshift(req.body);
        writeDb(db);
        res.status(201).json(req.body);
    } catch (error) {
        console.error('Error creating medication:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.delete('/api/medications/:id', (req, res) => {
    try {
        const db = ensureDb();
        const before = db.medications.length;
        db.medications = db.medications.filter((m: any) => String(m.id) !== String(req.params.id));
        if (db.medications.length === before) return res.status(404).json({ error: 'not-found' });
        writeDb(db);
        res.status(204).end();
    } catch (error) {
        console.error('Error deleting medication:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server listening on http://localhost:${PORT}`);
    console.log(`📊 Database: JSON File Storage`);
    console.log(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
});


