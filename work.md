## MediTrack AI – Project Work Document

### Overview
MediTrack AI is a full‑stack medication and e‑prescription tracker with three roles in the UI: patient, doctor, and pharmacy. It includes:
- **Frontend**: React + TypeScript + Vite + Tailwind CSS UI, role‑based dashboards, and calls to the API.
- **Backend**: Express + TypeScript with simple JSON‑file persistence under `server/data/db.json`.
- **Data flow**: The client calls `/api` endpoints (proxied to the server during development) to list/create prescriptions and medications, validate prescription IDs, dispense, and run a basic safety alert check.

---

### Repository Structure
- `client/`: React app (Vite, TypeScript, Tailwind)
  - `src/App.tsx`: Main application UI (role selector, dashboards, forms, API calls)
  - `src/main.tsx`: App bootstrap
  - `src/index.css`: Tailwind directives and base styles
  - `vite.config.ts`: Dev server and proxy to API (`/api -> http://localhost:4000`)
- `server/`: API server (Express, TypeScript)
  - `src/index.ts`: All routes and lightweight data layer
  - `data/db.json`: JSON storage for `medications` and `prescriptions`
- `smart-prescription-tracker.tsx`: A standalone React component (UI‑only variant) that mirrors the main app's features without network calls (useful as a design/demo component).
- `README.md`: Quick run instructions
- `.env`: Environment variables file containing MongoDB connection URI

---

### Frontend (client)
Tech stack: React 18, TypeScript, Vite, Tailwind CSS, `lucide-react` icons.

Key behaviors (see `client/src/App.tsx`):
- **Role switcher**: Patient / Doctor / Pharmacy toggles the main view.
- **Voice notifications**: Toggle button in header (Volume2/VolumeX icon) enables/disables voice alerts using Web Speech API.
- **Patient dashboard**:
  - Fetches medications from `/api/medications` on load.
  - Displays adherence, upcoming doses, next dose times, and allows marking doses as taken.
  - Deleting a medication issues `DELETE /api/medications/:id`.
  - Voice reminders are automatically scheduled when medications are added.
  - Voice confirmation when marking doses as taken.
  - **Removed**: AI Alerts card (previously showed alert count).
- **Doctor dashboard**:
  - Fetches prescriptions from `/api/prescriptions` on load.
  - Issues a new e‑prescription via a form. Before creating, calls `POST /api/alerts/check` to run a basic safety estimate; warns if near/exceeds daily max for known meds.
  - On confirm, creates a prescription (`POST /api/prescriptions`) and also adds a medication (`POST /api/medications`) based on frequency to pre‑fill time slots.
  - Voice confirmation when prescription is issued.
  - **Removed**: AI Alerts card (previously showed alert count).
- **Pharmacy dashboard**:
  - Validates a prescription by ID using `GET /api/prescriptions/:id`.
  - Dispenses via `POST /api/prescriptions/:id/dispense` and updates UI.
  - Voice confirmation when prescription is dispensed.

Build/run:
- `npm install` (root), then:
  - `cd server && npm run dev` → API on `http://localhost:4000`
  - `cd client && npm run dev` → Web on `http://localhost:5173` (proxy `/api` to server)

Notes:
- The UI uses Tailwind utility classes and `lucide-react` icons.
- The client assumes the API is reachable at `/api` (dev proxy), or the same origin in production if reverse‑proxied.

---

### Backend (server)
Tech stack: Express, TypeScript, `zod` for validation, `morgan`, `cors`, `mongodb`, `dotenv`.

Data storage:
- **Primary**: MongoDB Atlas (`MediTrackDB` database) with collections:
  - `medications` - Patient medication records
  - `prescriptions` - Doctor-issued prescriptions
- **Fallback**: JSON file at `server/data/db.json` (when MongoDB unavailable)
- **Environment**: Loads `MONGODB_URI` from `.env` file using `dotenv`

Database features:
- **Hybrid approach**: Uses MongoDB when available, falls back to JSON file storage
- **Connection management**: Automatic MongoDB connection with graceful fallback
- **Error handling**: Comprehensive error handling for database operations
- **Graceful shutdown**: Properly closes MongoDB connections on server shutdown

Validation:
- `PrescriptionSchema` (zod) validates posted prescriptions.

Endpoints (see `server/src/index.ts`):
- `GET /api/health` → `{ ok: true }`
- `POST /api/alerts/check` → Basic dosage alerting
  - Checks estimated daily dose from `dosage` (mg/g parsed) × `frequency` against a small internal table: acetaminophen/paracetamol/ibuprofen/amoxicillin.
  - Returns `{ alerts: Array<{ level: 'info'|'warn'|'error', message: string }> }`.
- Prescriptions
  - `GET /api/prescriptions` → List all
  - `POST /api/prescriptions` → Create (validated by `PrescriptionSchema`)
  - `GET /api/prescriptions/:id` → Fetch by ID (case‑insensitive)
  - `POST /api/prescriptions/:id/dispense` → Mark as `dispensed`
- Medications
  - `GET /api/medications` → List all
  - `POST /api/medications` → Create (no schema currently)
  - `DELETE /api/medications/:id` → Remove by `id`

Server config:
- Port: `process.env.PORT || 4000`
- Middleware: `cors`, `express.json()`, `morgan('dev')`

---

### Data Model (effective shapes)
- Prescription
  - `id: string`
  - `patientName: string`
  - `doctorName: string`
  - `medication: string`
  - `dosage: string` (parsed for mg/g in alerts)
  - `quantity?: string`
  - `instructions?: string`
  - `issueDate: string` (ISO date)
  - `expiryDate: string` (ISO date)
  - `status: 'active' | 'dispensed'`
  - `validated: boolean`
- Medication (created client‑side and persisted)
  - `id: string`
  - `name: string`
  - `dosage: string`
  - `frequency: string` (e.g., "once daily")
  - `timeSlots: string[]` (e.g., `['08:00','20:00']`)
  - `startDate: string`, `endDate: string`
  - `prescribedBy: string`
  - `adherenceRate: number`
  - `nextDose: string`
  - `taken: string[]`

---

### Dev Environment & Commands
- Root `README.md` summarizes common tasks.
- Client (`client/package.json`):
  - `npm run dev`: Vite dev server (5173)
  - `npm run build`: Type‑check and build
  - `npm run preview`: Preview built app
- Server (`server/package.json`):
  - `npm run dev`: Nodemon + ts‑node (watches `src/`)
  - `npm run build`: Compile to `dist/`
  - `npm start`: Run compiled server

---

### How Things Work Together
1. Client boots on `http://localhost:5173`. Vite proxy forwards `/api` requests to `http://localhost:4000`.
2. On load, the client fetches prescriptions and medications to populate dashboards.
3. Doctors issue prescriptions:
   - Client calls `/api/alerts/check` with `{ medication, dosage, frequency }`.
   - If no blocking error, client posts the new prescription to `/api/prescriptions` and also creates a medication via `/api/medications` for the patient schedule.
4. Pharmacists validate and dispense:
   - Validate with `GET /api/prescriptions/:id`.
   - Dispense with `POST /api/prescriptions/:id/dispense`.
5. Patients track adherence and mark doses taken locally; the UI updates and can display alerts.

---

---
### Voice Notifications Feature
The app includes voice notifications using the Web Speech API:

**Features:**
- **Voice toggle**: Volume button in header to enable/disable voice alerts
- **Advanced voice settings panel**: Accessible via settings button in header
- **Customizable voice options**:
  - Multiple voice selection (system voices)
  - Adjustable speech rate (0.5x - 2x)
  - Adjustable pitch (0.5 - 2)
  - Adjustable volume (0-100%)
  - Custom reminder messages
- **Medication reminders**: Automatically scheduled when medications are added
- **Device time synchronization**: Sync button to reschedule reminders based on current device time
- **Voice confirmations**: 
  - When marking doses as taken (encouraging tone)
  - When issuing prescriptions (professional tone)
  - When dispensing medications (professional tone)
  - When adding new medications (informative tone)
- **Browser notifications**: Combined with voice alerts for better accessibility
- **Persistent settings**: Voice preferences saved to localStorage

**Implementation:**
- Uses `speechSynthesis.speak()` with advanced configuration
- Requests notification permission on app load
- Schedules reminders using `setTimeout()` with proper cleanup
- Voice settings persist in localStorage across sessions
- Time synchronization reschedules all reminders based on device time
- Custom voice parameters applied per message type

**Browser Support:**
- Works in Chrome, Firefox, Safari, Edge
- Requires user interaction to enable (browser security)
- Falls back gracefully if speech synthesis not available
- Voice selection depends on system-installed voices

---
### Environment Configuration
- `.env` file contains MongoDB connection URI: `MONGODB_URI=mongodb+srv://techmonster999_db_user:Jaga@9797@cluster0.rmdkm5i.mongodb.net/?appName=Cluster0`
- **✅ ACTIVE**: MongoDB Atlas integration working successfully
- **Packages**: `dotenv` for environment variables, `mongodb` for database operations
- **Database**: `MediTrackDB` with `medications` and `prescriptions` collections
- **Status**: All API endpoints tested and working with MongoDB storage

### Production Considerations (future work)
- ✅ **COMPLETED**: MongoDB integration with fallback to JSON storage
- Add authentication/authorization for roles
- Expand medication knowledge base and integrate reputable open data sources
- Add robust validation for medications and server‑side adherence updates
- Serve the built client behind the API or via a reverse proxy (nginx) with `/api` routed to the server
- Replace `<db_password>` in `.env` with actual MongoDB password

---

### Quick Start
1. Terminal 1:
   - `cd server`
   - `npm install`
   - `npm run dev` → http://localhost:4000
2. Terminal 2:
   - `cd client`
   - `npm install`
   - `npm run dev` → http://localhost:5173
3. Open the app and switch roles to explore features.


