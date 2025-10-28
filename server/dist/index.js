"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Load environment variables from .env file
require('dotenv').config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const zod_1 = require("zod");
const fs = require("fs");
const path = require("path");
const mongodb_1 = require("mongodb");
const app = express();
const PORT = process.env.PORT || 4000;
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
// MongoDB connection setup
const MONGODB_URI = process.env.MONGODB_URI;
let mongoClient = null;
let mongoDb = null;
// Initialize MongoDB connection
async function connectToMongoDB() {
    if (!MONGODB_URI) {
        console.log('⚠️  MONGODB_URI not found in environment variables. Using JSON file storage.');
        return;
    }
    try {
        mongoClient = new mongodb_1.MongoClient(MONGODB_URI);
        await mongoClient.connect();
        mongoDb = mongoClient.db('MediTrackDB');
        console.log('✅ Connected to MongoDB successfully');
    }
    catch (error) {
        console.error('❌ Failed to connect to MongoDB:', error);
        console.log('📁 Falling back to JSON file storage');
    }
}
// Fallback JSON file storage (existing implementation)
const dataDir = path.resolve(process.cwd(), 'data');
const dbPath = path.join(dataDir, 'db.json');
function ensureDb() {
    if (!fs.existsSync(dataDir))
        fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(dbPath))
        fs.writeFileSync(dbPath, JSON.stringify({ medications: [], prescriptions: [] }, null, 2));
    const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    return parsed;
}
function writeDb(db) {
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
}
// MongoDB helper functions
async function getMongoCollection(collectionName) {
    if (!mongoDb) {
        throw new Error('MongoDB not connected');
    }
    return mongoDb.collection(collectionName);
}
async function getAllFromMongo(collectionName) {
    try {
        const collection = await getMongoCollection(collectionName);
        return await collection.find({}).toArray();
    }
    catch (error) {
        console.error(`Error getting all from MongoDB ${collectionName}:`, error);
        return [];
    }
}
async function insertToMongo(collectionName, data) {
    try {
        const collection = await getMongoCollection(collectionName);
        const result = await collection.insertOne(data);
        return { ...data, _id: result.insertedId };
    }
    catch (error) {
        console.error(`Error inserting to MongoDB ${collectionName}:`, error);
        throw error;
    }
}
async function updateInMongo(collectionName, filter, update) {
    try {
        const collection = await getMongoCollection(collectionName);
        return await collection.updateOne(filter, update);
    }
    catch (error) {
        console.error(`Error updating MongoDB ${collectionName}:`, error);
        throw error;
    }
}
async function deleteFromMongo(collectionName, filter) {
    try {
        const collection = await getMongoCollection(collectionName);
        return await collection.deleteOne(filter);
    }
    catch (error) {
        console.error(`Error deleting from MongoDB ${collectionName}:`, error);
        throw error;
    }
}
const PrescriptionSchema = zod_1.z.object({
    id: zod_1.z.string(),
    patientName: zod_1.z.string(),
    doctorName: zod_1.z.string(),
    medication: zod_1.z.string(),
    dosage: zod_1.z.string(),
    quantity: zod_1.z.string().optional(),
    instructions: zod_1.z.string().optional(),
    issueDate: zod_1.z.string(),
    expiryDate: zod_1.z.string(),
    status: zod_1.z.enum(['active', 'dispensed']),
    validated: zod_1.z.boolean()
});
app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
});
// Simple dosage knowledge base (placeholder for open-source data integration)
const maxDailyMgByMedication = {
    // illustrative values only
    'acetaminophen': 4000, // 4g/day typical adult max
    'paracetamol': 4000,
    'ibuprofen': 1200, // OTC max; Rx may be higher
    'amoxicillin': 1500
};
function parseMg(input) {
    if (!input)
        return null;
    const match = String(input).toLowerCase().match(/([\d.]+)\s*(mg|g)/);
    if (!match)
        return null;
    const value = parseFloat(match[1]);
    const unit = match[2];
    if (Number.isNaN(value))
        return null;
    return unit === 'g' ? value * 1000 : value;
}
function timesPerDay(freq) {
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
    const alerts = [];
    if (!medKey || doseMg == null) {
        return res.json({ alerts });
    }
    const maxDaily = maxDailyMgByMedication[medKey];
    if (maxDaily) {
        const estDaily = doseMg * tpd;
        if (estDaily > maxDaily) {
            alerts.push({ level: 'error', message: `Estimated daily dose ${Math.round(estDaily)}mg exceeds recommended max ${maxDaily}mg for ${medication}.` });
        }
        else if (estDaily > maxDaily * 0.8) {
            alerts.push({ level: 'warn', message: `Estimated daily dose ${Math.round(estDaily)}mg is near the recommended max ${maxDaily}mg for ${medication}.` });
        }
    }
    res.json({ alerts });
});
app.get('/api/prescriptions', async (_req, res) => {
    try {
        if (mongoDb) {
            const prescriptions = await getAllFromMongo('prescriptions');
            return res.json(prescriptions);
        }
        else {
            const db = ensureDb();
            return res.json(db.prescriptions);
        }
    }
    catch (error) {
        console.error('Error getting prescriptions:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/prescriptions', async (req, res) => {
    try {
        const parse = PrescriptionSchema.safeParse(req.body);
        if (!parse.success)
            return res.status(400).json({ error: parse.error.flatten() });
        if (mongoDb) {
            const result = await insertToMongo('prescriptions', parse.data);
            return res.status(201).json(result);
        }
        else {
            const db = ensureDb();
            db.prescriptions.unshift(parse.data);
            writeDb(db);
            return res.status(201).json(parse.data);
        }
    }
    catch (error) {
        console.error('Error creating prescription:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.get('/api/prescriptions/:id', async (req, res) => {
    try {
        if (mongoDb) {
            const collection = await getMongoCollection('prescriptions');
            const found = await collection.findOne({ id: { $regex: new RegExp(`^${req.params.id}$`, 'i') } });
            if (!found)
                return res.status(404).json({ error: 'not-found' });
            return res.json(found);
        }
        else {
            const db = ensureDb();
            const found = db.prescriptions.find(p => p.id.toLowerCase() === String(req.params.id).toLowerCase());
            if (!found)
                return res.status(404).json({ error: 'not-found' });
            return res.json(found);
        }
    }
    catch (error) {
        console.error('Error getting prescription:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/prescriptions/:id/dispense', async (req, res) => {
    try {
        if (mongoDb) {
            const collection = await getMongoCollection('prescriptions');
            const result = await collection.findOneAndUpdate({ id: { $regex: new RegExp(`^${req.params.id}$`, 'i') } }, { $set: { status: 'dispensed' } }, { returnDocument: 'after' });
            if (!result)
                return res.status(404).json({ error: 'not-found' });
            return res.json(result);
        }
        else {
            const db = ensureDb();
            const idx = db.prescriptions.findIndex(p => p.id.toLowerCase() === String(req.params.id).toLowerCase());
            if (idx === -1)
                return res.status(404).json({ error: 'not-found' });
            db.prescriptions[idx].status = 'dispensed';
            writeDb(db);
            return res.json(db.prescriptions[idx]);
        }
    }
    catch (error) {
        console.error('Error dispensing prescription:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.get('/api/medications', async (_req, res) => {
    try {
        if (mongoDb) {
            const medications = await getAllFromMongo('medications');
            return res.json(medications);
        }
        else {
            const db = ensureDb();
            return res.json(db.medications);
        }
    }
    catch (error) {
        console.error('Error getting medications:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/medications', async (req, res) => {
    try {
        if (mongoDb) {
            const result = await insertToMongo('medications', req.body);
            return res.status(201).json(result);
        }
        else {
            const db = ensureDb();
            db.medications.unshift(req.body);
            writeDb(db);
            return res.status(201).json(req.body);
        }
    }
    catch (error) {
        console.error('Error creating medication:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.delete('/api/medications/:id', async (req, res) => {
    try {
        if (mongoDb) {
            const result = await deleteFromMongo('medications', { id: req.params.id });
            if (result.deletedCount === 0)
                return res.status(404).json({ error: 'not-found' });
            return res.status(204).end();
        }
        else {
            const db = ensureDb();
            const before = db.medications.length;
            db.medications = db.medications.filter((m) => String(m.id) !== String(req.params.id));
            if (db.medications.length === before)
                return res.status(404).json({ error: 'not-found' });
            writeDb(db);
            return res.status(204).end();
        }
    }
    catch (error) {
        console.error('Error deleting medication:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
// Start server with MongoDB connection
async function startServer() {
    // Initialize MongoDB connection
    await connectToMongoDB();
    // Start the server
    app.listen(PORT, () => {
        console.log(`🚀 Server listening on http://localhost:${PORT}`);
        console.log(`📊 Database: ${mongoDb ? 'MongoDB (MediTrackDB)' : 'JSON File Storage'}`);
        console.log(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
    });
}
// Handle graceful shutdown
process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down server...');
    if (mongoClient) {
        await mongoClient.close();
        console.log('📦 MongoDB connection closed');
    }
    process.exit(0);
});
startServer().catch(console.error);
