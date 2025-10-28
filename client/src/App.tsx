import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Pill, Bell, Calendar, AlertTriangle, CheckCircle, Clock, Users, ShieldCheck, Plus, X, Search, FileText, Activity, Trash2, Volume2, VolumeX, Settings, Mic, MessageCircle, Send } from 'lucide-react';

type Medication = any;
type Prescription = any;
type ChatMessage = {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
};

export default function App() {
    const [activeRole, setActiveRole] = useState<'patient' | 'doctor' | 'pharmacy'>('patient');
    const [medications, setMedications] = useState<Medication[]>([]);
    const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
    const [showNewPrescription, setShowNewPrescription] = useState(false);
    const [validatedPrescription, setValidatedPrescription] = useState<Prescription | 'not-found' | null>(null);
    const [searchRxId, setSearchRxId] = useState('');
    const [voiceEnabled, setVoiceEnabled] = useState(true);
    const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
    const [showVoiceSettings, setShowVoiceSettings] = useState(false);
    const [voiceSettings, setVoiceSettings] = useState({
        voice: 'default',
        rate: 0.8,
        pitch: 1,
        volume: 1,
        customMessage: 'Time to take your medication'
    });
    const [scheduledReminders, setScheduledReminders] = useState<Map<string, number>>(new Map());
    const [chatOpen, setChatOpen] = useState(false);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
        {
            id: '1',
            role: 'assistant',
            content: 'Hello! I\'m your medical AI assistant. I can help answer questions about your medications, symptoms, general health advice, and more. How can I assist you today?',
            timestamp: new Date()
        }
    ]);
    const [chatInput, setChatInput] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const chatEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        fetch('/api/prescriptions').then(r => r.json()).then(setPrescriptions).catch(() => { });
        fetch('/api/medications').then(r => r.json()).then(setMedications).catch(() => { });

        // Load voice settings from localStorage
        const savedSettings = localStorage.getItem('voiceSettings');
        if (savedSettings) {
            setVoiceSettings(JSON.parse(savedSettings));
        }

        // Request notification permission
        if ('Notification' in window) {
            setNotificationPermission(Notification.permission);
            if (Notification.permission === 'default') {
                Notification.requestPermission().then(permission => {
                    setNotificationPermission(permission);
                });
            }
        }
    }, []);

    // Sync with device time when medications are loaded
    useEffect(() => {
        if (medications.length > 0) {
            syncWithDeviceTime();
        }
    }, [medications]);

    // Save voice settings to localStorage whenever they change
    useEffect(() => {
        localStorage.setItem('voiceSettings', JSON.stringify(voiceSettings));
    }, [voiceSettings]);

    // Auto-scroll chat to bottom
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chatMessages]);

    // Advanced voice notification functions
    const speak = (text: string, customSettings?: Partial<typeof voiceSettings>) => {
        if (voiceEnabled && 'speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(text);
            const settings = { ...voiceSettings, ...customSettings };

            utterance.rate = settings.rate;
            utterance.pitch = settings.pitch;
            utterance.volume = settings.volume;

            // Set voice if available
            if (settings.voice !== 'default') {
                const voices = speechSynthesis.getVoices();
                const selectedVoice = voices.find(voice =>
                    voice.name.toLowerCase().includes(settings.voice.toLowerCase()) ||
                    voice.lang.toLowerCase().includes(settings.voice.toLowerCase())
                );
                if (selectedVoice) {
                    utterance.voice = selectedVoice;
                }
            }

            speechSynthesis.speak(utterance);
        }
    };

    const getAvailableVoices = () => {
        if ('speechSynthesis' in window) {
            return speechSynthesis.getVoices();
        }
        return [];
    };

    const syncWithDeviceTime = () => {
        // Clear existing scheduled reminders
        scheduledReminders.forEach(timeoutId => clearTimeout(timeoutId));
        setScheduledReminders(new Map());

        // Reschedule all medication reminders based on current device time
        medications.forEach(medication => {
            medication.timeSlots?.forEach((timeSlot: string) => {
                scheduleMedicationReminder(medication, timeSlot);
            });
        });
    };

    const showNotification = (title: string, body: string) => {
        if (notificationPermission === 'granted') {
            new Notification(title, {
                body,
                icon: '/favicon.ico'
            });
        }
    };

    const scheduleMedicationReminder = (medication: any, timeSlot: string) => {
        const now = new Date();
        const [hours, minutes] = timeSlot.split(':').map(Number);
        const reminderTime = new Date();
        reminderTime.setHours(hours, minutes, 0, 0);

        // If time has passed today, schedule for tomorrow
        if (reminderTime <= now) {
            reminderTime.setDate(reminderTime.getDate() + 1);
        }

        const delay = reminderTime.getTime() - now.getTime();
        const reminderKey = `${medication.id}-${timeSlot}`;

        // Clear existing reminder for this medication/time if it exists
        if (scheduledReminders.has(reminderKey)) {
            clearTimeout(scheduledReminders.get(reminderKey)!);
        }

        const timeoutId = setTimeout(() => {
            const customMessage = voiceSettings.customMessage || 'Time to take your medication';
            const message = `${customMessage}: ${medication.name}. Dosage: ${medication.dosage}`;
            showNotification('Medication Reminder', message);
            speak(message);

            // Remove from scheduled reminders
            setScheduledReminders(prev => {
                const newMap = new Map(prev);
                newMap.delete(reminderKey);
                return newMap;
            });
        }, delay);

        // Store timeout ID for potential cancellation
        setScheduledReminders(prev => new Map(prev).set(reminderKey, timeoutId));
    };

    const calculateAdherence = () => {
        if (medications.length === 0) return 0;
        const totalAdherence = medications.reduce((sum: number, med: any) => sum + (med.adherenceRate || 0), 0);
        return Math.round(totalAdherence / medications.length);
    };

    const getUpcomingDoses = () => {
        return medications.reduce((count: number, med: any) => count + (med.timeSlots?.length || 0), 0);
    };

    const handleIssuePrescription = async (form: { patientName: string; medication: string; dosage: string; frequency: string; quantity: string; instructions: string; }) => {
        try {
            const check = await fetch('/api/alerts/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ medication: form.medication, dosage: form.dosage, frequency: form.frequency }) }).then(r => r.json());
            if (check?.alerts?.length) {
                const highest = check.alerts.find((a: any) => a.level === 'error') || check.alerts[0];
                if (highest) {
                    if (!confirm(`${highest.message}\n\nProceed anyway?`)) return;
                }
            }
        } catch { }
        if (!form.patientName.trim() || !form.medication.trim() || !form.dosage.trim()) {
            alert('Please fill in all required fields');
            return;
        }
        const rxId = 'RX' + Math.random().toString(36).substr(2, 6).toUpperCase();
        const today = new Date();
        const expiryDate = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
        const prescription = {
            id: rxId,
            patientName: form.patientName,
            doctorName: 'Dr. Current User',
            medication: form.medication,
            dosage: form.dosage,
            quantity: form.quantity,
            instructions: form.instructions,
            issueDate: today.toISOString().split('T')[0],
            expiryDate: expiryDate.toISOString().split('T')[0],
            status: 'active',
            validated: true
        };
        const created = await fetch('/api/prescriptions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prescription) }).then(r => r.json());
        setPrescriptions((prev) => [created, ...prev]);
        setShowNewPrescription(false);
        handleAddMedication({ medication: form.medication, dosage: form.dosage, frequency: form.frequency }, prescription.doctorName);
    };

    const handleValidatePrescription = async () => {
        if (!searchRxId) return;
        const res = await fetch(`/api/prescriptions/${encodeURIComponent(searchRxId)}`);
        if (res.ok) setValidatedPrescription(await res.json());
        else setValidatedPrescription('not-found');
    };

    const handleAddMedication = async (prescription: any, doctor: string) => {
        if (!prescription) return;
        const freq = prescription.frequency || 'once-daily';
        let timeSlots: string[] = [];
        switch (freq) {
            case 'once-daily': timeSlots = ['08:00']; break;
            case 'twice-daily': timeSlots = ['08:00', '20:00']; break;
            case 'three-times-daily': timeSlots = ['08:00', '14:00', '20:00']; break;
        }
        const med = {
            id: Date.now().toString(),
            name: prescription.medication || 'Unknown',
            dosage: prescription.dosage || 'N/A',
            frequency: (freq as string).replace(/-/g, ' '),
            timeSlots,
            startDate: new Date().toISOString().split('T')[0],
            endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            prescribedBy: doctor || 'Unknown',
            adherenceRate: 0,
            nextDose: timeSlots[0] || '08:00',
            taken: [] as string[],
        };
        const created = await fetch('/api/medications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(med) }).then(r => r.json());
        setMedications((prev) => [created, ...prev]);

        // Schedule voice reminders for each time slot
        timeSlots.forEach(timeSlot => {
            scheduleMedicationReminder(med, timeSlot);
        });

        // Voice confirmation with custom settings
        speak(`New medication added: ${med.name}. Reminders scheduled for ${timeSlots.join(', ')}`, { rate: 0.9 });
    };

    const handleMarkTaken = (medId: string, time: string) => {
        const medication = medications.find((m: any) => m.id === medId);
        setMedications(meds => meds.map((med: any) => {
            if (med.id !== medId) return med;
            const updatedTaken = [...(med.taken || []), time];
            const adherenceRate = Math.round((updatedTaken.length / (med.timeSlots.length || 1)) * 100);
            return {
                ...med,
                taken: updatedTaken,
                adherenceRate: Math.min(adherenceRate, 100),
                nextDose: med.timeSlots[updatedTaken.length] || 'Completed'
            };
        }));

        // Voice confirmation with encouraging tone
        speak(`Great! You've taken your ${medication?.name} at ${time}. Keep up the good work!`, { pitch: 1.1, rate: 0.9 });

        try {
            const check = { medication: medication?.name, dosage: medication?.dosage, frequency: medication?.frequency?.replace(/\s/g, '-') };
            fetch('/api/alerts/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check) })
                .then(r => r.json())
                .then(res => {
                    const err = res?.alerts?.find((a: any) => a.level === 'error');
                    if (err) {
                        alert(`Alert: ${err.message}`);
                        speak(`Alert: ${err.message}`);
                    }
                })
                .catch(() => { });
        } catch { }
    };

    const handleDispense = async () => {
        if (validatedPrescription && validatedPrescription !== 'not-found') {
            const updated = await fetch(`/api/prescriptions/${encodeURIComponent(validatedPrescription.id)}/dispense`, { method: 'POST' }).then(r => r.json());
            setPrescriptions(ps => ps.map((p: any) => p.id === updated.id ? updated : p));
            setValidatedPrescription(updated);

            // Voice confirmation with professional tone
            speak(`Prescription ${validatedPrescription.id} has been dispensed successfully for ${validatedPrescription.patientName}`, { rate: 0.8 });
        }
    };

    const getMedicalAIResponse = async (userMessage: string): Promise<string> => {
        // Simulate AI response - In production, this would call an actual medical AI API
        await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1500));

        const lowerMessage = userMessage.toLowerCase();

        // Medication-related queries
        if (lowerMessage.includes('medication') || lowerMessage.includes('medicine') || lowerMessage.includes('drug')) {
            if (lowerMessage.includes('how') && (lowerMessage.includes('take') || lowerMessage.includes('use'))) {
                return 'When taking medication, it\'s important to follow your doctor\'s instructions carefully. Generally:\n\n• Take at the prescribed times\n• With or without food as directed\n• With a full glass of water\n• Never skip doses\n• Complete the full course\n\nIf you have specific questions about your prescribed medications, I can help you understand them better. Which medication would you like to know about?';
            }
            if (lowerMessage.includes('side effect')) {
                return 'Common medication side effects can include:\n\n• Nausea or upset stomach\n• Dizziness or drowsiness\n• Headache\n• Dry mouth\n• Constipation or diarrhea\n\nIf you experience severe side effects, difficulty breathing, rash, or swelling, seek immediate medical attention. For specific side effects of your medications, please consult your doctor or pharmacist.';
            }
            if (lowerMessage.includes('interact')) {
                return 'Drug interactions can occur when medications interact with:\n\n• Other medications\n• Certain foods or drinks\n• Vitamins or supplements\n• Alcohol\n\nAlways inform your doctor and pharmacist about all medications you\'re taking. Our system checks for basic interactions, but for comprehensive advice, consult your healthcare provider.';
            }
            return `I can help you with medication-related questions. I see you currently have ${medications.length} active medication(s). Would you like information about:

• How to take your medications
• Possible side effects
• Drug interactions
• Adherence tips

What would you like to know?`;
        }

        // Symptom-related queries
        if (lowerMessage.includes('symptom') || lowerMessage.includes('pain') || lowerMessage.includes('fever') || lowerMessage.includes('headache') || lowerMessage.includes('cough')) {
            if (lowerMessage.includes('fever')) {
                return 'For fever management:\n\n• Rest and stay hydrated\n• Take acetaminophen or ibuprofen as directed\n• Seek medical attention if fever exceeds 103°F (39.4°C)\n• For children, consult a pediatrician\n• If fever persists more than 3 days, see a doctor\n\n⚠️ This is general advice. If you have concerning symptoms, please consult a healthcare provider immediately.';
            }
            if (lowerMessage.includes('headache')) {
                return 'For headache relief:\n\n• Rest in a quiet, dark room\n• Stay hydrated\n• Apply cold or warm compress\n• Over-the-counter pain relievers (as directed)\n• Avoid triggers (stress, certain foods, bright lights)\n\nSeek immediate care if you experience:\n• Sudden severe headache\n• Headache with fever, stiff neck, or confusion\n• Headache after head injury\n\n⚠️ Consult your doctor for persistent or severe headaches.';
            }
            return 'I can provide general symptom guidance, but I\'m not a substitute for professional medical advice. If you\'re experiencing concerning symptoms:\n\n• Severe pain\n• Difficulty breathing\n• Chest pain\n• Sudden weakness or numbness\n• High fever\n\nPlease seek immediate medical attention. For non-emergency symptoms, I can offer general wellness advice. What symptoms are you experiencing?';
        }

        // Prescription-related queries
        if (lowerMessage.includes('prescription') || lowerMessage.includes('refill')) {
            return `You have ${prescriptions.length} prescription(s) on file. To refill a prescription:

• Contact your pharmacy directly
• Use your prescription ID
• Ensure prescription hasn\'t expired
• Consult your doctor if refills are unavailable

Would you like me to help you find specific prescription information?`;
        }

        // Adherence and reminders
        if (lowerMessage.includes('adhere') || lowerMessage.includes('remember') || lowerMessage.includes('remind') || lowerMessage.includes('forget')) {
            return `Your current medication adherence rate is ${calculateAdherence()}%. Here are tips to improve adherence:

• Set up medication reminders (already enabled in this app!)
• Use a pill organizer
• Take medications at the same time daily
• Keep medications visible
• Link taking meds to daily routines (meals, brushing teeth)

Our voice notification system can help remind you. Make sure it\'s enabled in settings!`;
        }

        // General health queries
        if (lowerMessage.includes('health') || lowerMessage.includes('wellness') || lowerMessage.includes('exercise') || lowerMessage.includes('diet')) {
            return 'General wellness tips:\n\n🏃 **Exercise**: 30 minutes daily, 5 days/week\n🥗 **Nutrition**: Balanced diet with fruits, vegetables, whole grains\n💧 **Hydration**: 8 glasses of water daily\n😴 **Sleep**: 7-9 hours per night\n🧘 **Stress**: Practice relaxation techniques\n\nFor personalized health advice, consult your healthcare provider. Is there a specific health topic you\'d like to discuss?';
        }

        // Emergency keywords
        if (lowerMessage.includes('emergency') || lowerMessage.includes('urgent') || lowerMessage.includes('chest pain') || lowerMessage.includes('can\'t breathe')) {
            return '🚨 **EMERGENCY WARNING** 🚨\n\nIf you\'re experiencing a medical emergency:\n\n• Call emergency services (911 in US) immediately\n• Do not wait for online advice\n• Get to the nearest emergency room\n\nEmergency signs:\n• Chest pain or pressure\n• Difficulty breathing\n• Severe bleeding\n• Loss of consciousness\n• Stroke symptoms (FAST: Face drooping, Arm weakness, Speech difficulty, Time to call 911)\n\n**Please seek immediate medical attention!**';
        }

        // Default response
        return `I\'m here to help with:\n\n💊 **Medication Information**: Side effects, interactions, how to take\n🏥 **General Health Advice**: Wellness tips, symptom guidance\n📋 **Prescription Management**: Refills, tracking\n⏰ **Adherence Support**: Reminder tips, scheduling\n\n⚠️ **Important**: I provide general information only. For medical diagnosis or treatment, always consult a licensed healthcare provider.\n\nWhat would you like to know more about?`;
    };

    const handleSendMessage = async () => {
        if (!chatInput.trim()) return;

        const userMessage: ChatMessage = {
            id: Date.now().toString(),
            role: 'user',
            content: chatInput,
            timestamp: new Date()
        };

        setChatMessages(prev => [...prev, userMessage]);
        setChatInput('');
        setIsTyping(true);

        try {
            const response = await getMedicalAIResponse(chatInput);
            const assistantMessage: ChatMessage = {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                content: response,
                timestamp: new Date()
            };
            setChatMessages(prev => [...prev, assistantMessage]);
        } catch (error) {
            const errorMessage: ChatMessage = {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                content: 'I apologize, but I\'m having trouble processing your request right now. Please try again.',
                timestamp: new Date()
            };
            setChatMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsTyping(false);
        }
    };

    const PatientDashboard = () => (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-6 text-white">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-blue-100 text-sm">Active Medications</p>
                            <p className="text-3xl font-bold mt-1">{medications.length}</p>
                        </div>
                        <Pill className="w-12 h-12 opacity-80" />
                    </div>
                </div>
                <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-6 text-white">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-green-100 text-sm">Adherence Rate</p>
                            <p className="text-3xl font-bold mt-1">{calculateAdherence()}%</p>
                        </div>
                        <CheckCircle className="w-12 h-12 opacity-80" />
                    </div>
                </div>
                <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl p-6 text-white">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-orange-100 text-sm">Upcoming Doses</p>
                            <p className="text-3xl font-bold mt-1">{getUpcomingDoses()}</p>
                        </div>
                        <Clock className="w-12 h-12 opacity-80" />
                    </div>
                </div>
            </div>
            <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center">
                    <Pill className="w-5 h-5 mr-2 text-blue-500" />Current Medications
                </h3>
                {medications.length === 0 ? (
                    <div className="text-center py-12">
                        <Pill className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                        <p className="text-gray-500 text-lg mb-2">No medications added yet</p>
                        <p className="text-gray-400 text-sm">Your prescribed medications will appear here</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {medications.map((med: any) => (
                            <div key={med.id} className="border rounded-lg p-5 hover:shadow-md transition-shadow">
                                <div className="flex justify-between items-start mb-3">
                                    <div>
                                        <h4 className="text-lg font-bold text-gray-800">{med.name}</h4>
                                        <p className="text-gray-600">{med.dosage} - {med.frequency}</p>
                                        <p className="text-sm text-gray-500 mt-1">Prescribed by {med.prescribedBy}</p>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <div className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-semibold">
                                            {med.adherenceRate}% Adherence
                                        </div>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                try {
                                                    await fetch(`/api/medications/${encodeURIComponent(med.id)}`, { method: 'DELETE' });
                                                } catch { }
                                                setMedications(medications.filter((m: any) => m.id !== med.id));
                                            }}
                                            className="text-red-500 hover:bg-red-50 p-2 rounded"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between text-sm mt-4">
                                    <div className="flex items-center text-blue-600">
                                        <Bell className="w-4 h-4 mr-1" />
                                        Next dose: {med.nextDose}
                                    </div>
                                    <div className="text-gray-500">Ends: {new Date(med.endDate).toLocaleDateString()}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center">
                    <Calendar className="w-5 h-5 mr-2 text-purple-500" />Today's Schedule
                </h3>
                {medications.length === 0 ? (
                    <div className="text-center py-8">
                        <Clock className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                        <p className="text-gray-500">No scheduled doses for today</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {medications.map((med: any) => (
                            med.timeSlots.map((time: string, idx: number) => (
                                <div key={`${med.id}-${idx}`} className="flex items-center p-4 bg-blue-50 rounded-lg">
                                    <div className="bg-blue-500 text-white rounded-lg p-3 mr-4"><Clock className="w-6 h-6" /></div>
                                    <div className="flex-1">
                                        <p className="font-semibold text-gray-800">{time}</p>
                                        <p className="text-gray-600">{med.name} {med.dosage}</p>
                                    </div>
                                    <button type="button" className="bg-green-500 text-white px-4 py-2 rounded-lg hover:bg-green-600" onClick={() => handleMarkTaken(med.id, time)}>
                                        Mark Taken
                                    </button>
                                </div>
                            ))
                        ))}
                    </div>
                )}
            </div>
        </div>
    );

    const DoctorDashboard = () => (
        <div className="space-y-6">
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl p-6 text-white">
                <h2 className="text-2xl font-bold mb-2">Doctor Portal</h2>
                <p>Issue secure e-prescriptions with AI-powered drug interaction checks</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl shadow-lg p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-gray-600 text-sm">Today's Patients</p>
                            <p className="text-3xl font-bold text-gray-800 mt-1">0</p>
                        </div>
                        <Users className="w-12 h-12 text-blue-500 opacity-80" />
                    </div>
                </div>
                <div className="bg-white rounded-xl shadow-lg p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-gray-600 text-sm">Prescriptions Issued</p>
                            <p className="text-3xl font-bold text-gray-800 mt-1">{prescriptions.length}</p>
                        </div>
                        <FileText className="w-12 h-12 text-green-500 opacity-80" />
                    </div>
                </div>
            </div>
            <div className="bg-white rounded-xl shadow-lg p-6">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-bold text-gray-800">Issue New Prescription</h3>
                    <button type="button" onClick={() => setShowNewPrescription(!showNewPrescription)} className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 flex items-center">
                        {showNewPrescription ? <X className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                        {showNewPrescription ? 'Cancel' : 'New Prescription'}
                    </button>
                </div>
                {showNewPrescription && (
                    <DoctorForm onCancel={() => setShowNewPrescription(false)} onSubmit={handleIssuePrescription} />
                )}
                <h4 className="font-semibold text-gray-800 mb-4">Recent Prescriptions</h4>
                {prescriptions.length === 0 ? (
                    <div className="text-center py-12 border-2 border-dashed border-gray-300 rounded-lg">
                        <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                        <p className="text-gray-500 text-lg mb-2">No prescriptions issued yet</p>
                        <p className="text-gray-400 text-sm">Click "New Prescription" to issue your first prescription</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {prescriptions.map((rx: any) => (
                            <div key={rx.id} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="font-semibold text-gray-800">{rx.medication} - {rx.dosage}</p>
                                        <p className="text-gray-600 text-sm">Patient: {rx.patientName}</p>
                                        <p className="text-gray-500 text-sm">Rx ID: {rx.id} | Issued: {rx.issueDate}</p>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <span className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-xs font-semibold flex items-center">
                                            <ShieldCheck className="w-3 h-3 mr-1" />{rx.status === 'active' ? 'Active' : 'Dispensed'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );

    function DoctorForm({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (form: { patientName: string; medication: string; dosage: string; frequency: string; quantity: string; instructions: string; }) => void; }) {
        const [patientName, setPatientName] = useState('');
        const [medication, setMedication] = useState('');
        const [dosage, setDosage] = useState('');
        const [frequency, setFrequency] = useState('once-daily');
        const [quantity, setQuantity] = useState('');
        const [instructions, setInstructions] = useState('');

        return (
            <div className="border rounded-lg p-6 mb-6 bg-gray-50">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input className="px-4 py-2 border rounded" placeholder="Patient name" value={patientName} onChange={(e) => setPatientName(e.target.value)} />
                    <input className="px-4 py-2 border rounded" placeholder="Medication" value={medication} onChange={(e) => setMedication(e.target.value)} />
                    <input className="px-4 py-2 border rounded" placeholder="Dosage" value={dosage} onChange={(e) => setDosage(e.target.value)} />
                    <select className="px-4 py-2 border rounded" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
                        <option value="once-daily">once-daily</option>
                        <option value="twice-daily">twice-daily</option>
                        <option value="three-times-daily">three-times-daily</option>
                        <option value="as-needed">as-needed</option>
                    </select>
                    <input className="px-4 py-2 border rounded" placeholder="Quantity" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                    <input className="px-4 py-2 border rounded" placeholder="Instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
                </div>
                <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-start">
                        <CheckCircle className="w-5 h-5 text-green-600 mr-2 mt-0.5" />
                        <div>
                            <p className="font-semibold text-green-800">AI Safety Check Ready</p>
                            <p className="text-green-700 text-sm mt-1">System will check for drug interactions before issuing</p>
                        </div>
                    </div>
                </div>
                <div className="flex justify-end space-x-3 mt-6">
                    <button type="button" onClick={onCancel} className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                    <button type="button" onClick={() => onSubmit({ patientName, medication, dosage, frequency, quantity, instructions })} className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600">Issue Prescription</button>
                </div>
            </div>
        );
    }

    const PharmacyDashboard = () => (
        <div className="space-y-6">
            <div className="bg-gradient-to-r from-green-600 to-teal-600 rounded-xl p-6 text-white">
                <h2 className="text-2xl font-bold mb-2">Pharmacy Portal</h2>
                <p>Validate and dispense e-prescriptions securely</p>
            </div>
            <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Validate Prescription</h3>
                <div className="flex space-x-3 mb-6">
                    <input type="text" value={searchRxId} onChange={(e) => setSearchRxId(e.target.value)} placeholder="Enter Prescription ID..." className="flex-1 px-4 py-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent" />
                    <button type="button" onClick={handleValidatePrescription} className="bg-green-500 text-white px-6 py-3 rounded-lg hover:bg-green-600 flex items-center">
                        <Search className="w-5 h-5 mr-2" />
                        Validate
                    </button>
                </div>
                {validatedPrescription === null && (
                    <div className="text-center py-12 border-2 border-dashed border-gray-300 rounded-lg">
                        <ShieldCheck className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                        <p className="text-gray-500 text-lg mb-2">Enter Prescription ID to Validate</p>
                        <p className="text-gray-400 text-sm">Secure verification of e-prescriptions</p>
                    </div>
                )}
                {validatedPrescription === 'not-found' && (
                    <div className="border-2 border-red-500 rounded-lg p-6 bg-red-50">
                        <div className="flex items-center mb-4">
                            <X className="w-8 h-8 text-red-600 mr-3" />
                            <div>
                                <p className="font-bold text-gray-800 text-lg">Prescription Not Found</p>
                                <p className="text-gray-600 text-sm">Invalid prescription ID or prescription has expired</p>
                            </div>
                        </div>
                    </div>
                )}
                {validatedPrescription && validatedPrescription !== 'not-found' && (
                    <div className="border-2 border-green-500 rounded-lg p-6 bg-green-50">
                        <div className="flex items-center mb-4">
                            <ShieldCheck className="w-8 h-8 text-green-600 mr-3" />
                            <div>
                                <p className="font-bold text-gray-800 text-lg">Prescription Verified</p>
                                <p className="text-gray-600 text-sm">ID: {validatedPrescription.id} - Valid until {validatedPrescription.expiryDate}</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4 mt-4">
                            <div>
                                <p className="text-sm text-gray-600">Patient</p>
                                <p className="font-semibold text-gray-800">{validatedPrescription.patientName}</p>
                            </div>
                            <div>
                                <p className="text-sm text-gray-600">Prescribed By</p>
                                <p className="font-semibold text-gray-800">{validatedPrescription.doctorName}</p>
                            </div>
                            <div>
                                <p className="text-sm text-gray-600">Medication</p>
                                <p className="font-semibold text-gray-800">{validatedPrescription.medication} {validatedPrescription.dosage}</p>
                            </div>
                            <div>
                                <p className="text-sm text-gray-600">Quantity</p>
                                <p className="font-semibold text-gray-800">{validatedPrescription.quantity} tablets</p>
                            </div>
                        </div>
                        {validatedPrescription.instructions && (
                            <div className="mt-4 p-3 bg-white rounded border">
                                <p className="text-sm text-gray-600">Instructions</p>
                                <p className="text-gray-800 font-medium">{validatedPrescription.instructions}</p>
                            </div>
                        )}
                        <button type="button" className="w-full bg-green-500 text-white py-3 rounded-lg hover:bg-green-600 mt-6 font-semibold" onClick={handleDispense}>
                            Dispense Medication
                        </button>
                    </div>
                )}
            </div>
            <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Pending Prescriptions</h3>
                {prescriptions.filter((rx: any) => rx.status === 'active').length === 0 ? (
                    <div className="text-center py-12 border-2 border-dashed border-gray-300 rounded-lg">
                        <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                        <p className="text-gray-500 text-lg mb-2">No pending prescriptions</p>
                        <p className="text-gray-400 text-sm">Validated prescriptions will appear here</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {prescriptions.filter((rx: any) => rx.status === 'active').map((rx: any) => (
                            <div key={rx.id} className="border rounded-lg p-4 flex justify-between items-center">
                                <div>
                                    <p className="font-semibold text-gray-800">{rx.id} - {rx.medication} {rx.dosage}</p>
                                    <p className="text-gray-600 text-sm">Patient: {rx.patientName} | {rx.doctorName}</p>
                                </div>
                                <button type="button" className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600" onClick={() => { setSearchRxId(rx.id); setValidatedPrescription(rx); }}>
                                    Process
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
            <div className="bg-white shadow-lg border-b">
                <div className="max-w-7xl mx-auto px-6 py-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                            <div className="bg-gradient-to-br from-blue-500 to-purple-600 p-3 rounded-xl">
                                <Activity className="w-8 h-8 text-white" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-gray-800">MediTrack AI</h1>
                                <p className="text-sm text-gray-600">Smart Prescription & Medication Management</p>
                            </div>
                        </div>
                        <div className="flex items-center space-x-2">
                            <button type="button" onClick={() => setActiveRole('patient')} className={`px-4 py-2 rounded-lg font-semibold transition-colors ${activeRole === 'patient' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>Patient</button>
                            <button type="button" onClick={() => setActiveRole('doctor')} className={`px-4 py-2 rounded-lg font-semibold transition-colors ${activeRole === 'doctor' ? 'bg-purple-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>Doctor</button>
                            <button type="button" onClick={() => setActiveRole('pharmacy')} className={`px-4 py-2 rounded-lg font-semibold transition-colors ${activeRole === 'pharmacy' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>Pharmacy</button>
                            <button
                                type="button"
                                onClick={() => {
                                    setVoiceEnabled(!voiceEnabled);
                                    if (!voiceEnabled) {
                                        // Test voice when enabling
                                        setTimeout(() => speak("Voice notifications enabled", { rate: 0.9 }), 100);
                                    }
                                }}
                                className={`px-3 py-2 rounded-lg transition-colors ${voiceEnabled ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                                title={voiceEnabled ? 'Voice notifications enabled' : 'Voice notifications disabled'}
                            >
                                {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowVoiceSettings(!showVoiceSettings)}
                                className="px-3 py-2 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
                                title="Voice settings"
                            >
                                <Settings className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Voice Settings Panel */}
            {showVoiceSettings && (
                <div className="bg-white shadow-lg border-b">
                    <div className="max-w-7xl mx-auto px-6 py-4">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center">
                                <Mic className="w-5 h-5 mr-2 text-blue-500" />
                                Voice Settings
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowVoiceSettings(false)}
                                className="text-gray-500 hover:text-gray-700"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            {/* Voice Selection */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Voice</label>
                                <select
                                    value={voiceSettings.voice}
                                    onChange={(e) => setVoiceSettings(prev => ({ ...prev, voice: e.target.value }))}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                >
                                    <option value="default">Default System Voice</option>
                                    {getAvailableVoices().map((voice, index) => (
                                        <option key={index} value={voice.name}>
                                            {voice.name} ({voice.lang})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Speech Rate */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Speech Rate: {voiceSettings.rate}x
                                </label>
                                <input
                                    type="range"
                                    min="0.5"
                                    max="2"
                                    step="0.1"
                                    value={voiceSettings.rate}
                                    onChange={(e) => setVoiceSettings(prev => ({ ...prev, rate: parseFloat(e.target.value) }))}
                                    className="w-full"
                                />
                            </div>

                            {/* Pitch */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Pitch: {voiceSettings.pitch}
                                </label>
                                <input
                                    type="range"
                                    min="0.5"
                                    max="2"
                                    step="0.1"
                                    value={voiceSettings.pitch}
                                    onChange={(e) => setVoiceSettings(prev => ({ ...prev, pitch: parseFloat(e.target.value) }))}
                                    className="w-full"
                                />
                            </div>

                            {/* Volume */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Volume: {Math.round(voiceSettings.volume * 100)}%
                                </label>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.1"
                                    value={voiceSettings.volume}
                                    onChange={(e) => setVoiceSettings(prev => ({ ...prev, volume: parseFloat(e.target.value) }))}
                                    className="w-full"
                                />
                            </div>
                        </div>

                        {/* Custom Message */}
                        <div className="mt-4">
                            <label className="block text-sm font-medium text-gray-700 mb-2">Custom Reminder Message</label>
                            <input
                                type="text"
                                value={voiceSettings.customMessage}
                                onChange={(e) => setVoiceSettings(prev => ({ ...prev, customMessage: e.target.value }))}
                                placeholder="Enter custom message for medication reminders..."
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>

                        {/* Test Voice Button */}
                        <div className="mt-4 flex items-center space-x-3">
                            <button
                                type="button"
                                onClick={() => speak("This is a test of your voice settings. How does this sound?", { rate: voiceSettings.rate, pitch: voiceSettings.pitch, volume: voiceSettings.volume })}
                                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 flex items-center"
                            >
                                <Mic className="w-4 h-4 mr-2" />
                                Test Voice
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const testMessage = voiceSettings.customMessage || 'Time to take your medication';
                                    speak(`${testMessage}: Test Medication. Dosage: 100mg`);
                                }}
                                className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 flex items-center"
                            >
                                <Bell className="w-4 h-4 mr-2" />
                                Test Reminder
                            </button>
                            <button
                                type="button"
                                onClick={syncWithDeviceTime}
                                className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 flex items-center"
                            >
                                <Clock className="w-4 h-4 mr-2" />
                                Sync with Device Time
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="max-w-7xl mx-auto px-6 py-8">
                {activeRole === 'patient' && <PatientDashboard />}
                {activeRole === 'doctor' && <DoctorDashboard />}
                {activeRole === 'pharmacy' && <PharmacyDashboard />}
            </div>

            {/* Medical AI Chatbot */}
            {activeRole === 'patient' && (
                <div className="fixed bottom-6 right-6 z-50">
                    {/* Chat Window */}
                    {chatOpen && (
                        <div className="mb-4 w-96 h-[500px] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-gray-200">
                            {/* Chat Header */}
                            <div className="bg-gradient-to-r from-blue-500 to-purple-600 px-4 py-3 flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                    <div className="bg-white p-1.5 rounded-full">
                                        <Activity className="w-4 h-4 text-blue-500" />
                                    </div>
                                    <div>
                                        <h3 className="text-white font-semibold text-sm">Medical AI Assistant</h3>
                                        <p className="text-blue-100 text-xs">Always here to help</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setChatOpen(false)}
                                    className="text-white hover:bg-white/20 p-1 rounded transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Chat Messages */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
                                {chatMessages.map((message) => (
                                    <div
                                        key={message.id}
                                        className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                    >
                                        <div
                                            className={`max-w-[80%] rounded-2xl px-4 py-2 ${message.role === 'user'
                                                    ? 'bg-blue-500 text-white'
                                                    : 'bg-white text-gray-800 shadow-sm border border-gray-200'
                                                }`}
                                        >
                                            <p className="text-sm whitespace-pre-line">{message.content}</p>
                                            <p
                                                className={`text-xs mt-1 ${message.role === 'user' ? 'text-blue-100' : 'text-gray-500'
                                                    }`}
                                            >
                                                {message.timestamp.toLocaleTimeString([], {
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                })}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                                {isTyping && (
                                    <div className="flex justify-start">
                                        <div className="bg-white text-gray-800 rounded-2xl px-4 py-3 shadow-sm border border-gray-200">
                                            <div className="flex space-x-2">
                                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                <div ref={chatEndRef} />
                            </div>

                            {/* Chat Input */}
                            <div className="border-t border-gray-200 p-4 bg-white">
                                <div className="flex space-x-2">
                                    <input
                                        type="text"
                                        value={chatInput}
                                        onChange={(e) => setChatInput(e.target.value)}
                                        onKeyPress={(e) => {
                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                e.preventDefault();
                                                handleSendMessage();
                                            }
                                        }}
                                        placeholder="Ask me anything about your health..."
                                        className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                                        disabled={isTyping}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleSendMessage}
                                        disabled={!chatInput.trim() || isTyping}
                                        className="bg-blue-500 text-white p-2 rounded-full hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        <Send className="w-5 h-5" />
                                    </button>
                                </div>
                                <p className="text-xs text-gray-500 mt-2 text-center">
                                    ⚠️ AI advice is general. Consult a doctor for medical decisions.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Chat Toggle Button */}
                    <button
                        type="button"
                        onClick={() => setChatOpen(!chatOpen)}
                        className="bg-gradient-to-r from-blue-500 to-purple-600 text-white p-4 rounded-full shadow-2xl hover:scale-110 transition-transform flex items-center justify-center relative"
                    >
                        {chatOpen ? (
                            <X className="w-6 h-6" />
                        ) : (
                            <>
                                <MessageCircle className="w-6 h-6" />
                                {/* Notification Badge */}
                                <div className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">
                                    AI
                                </div>
                            </>
                        )}
                    </button>
                </div>
            )}
        </div>
    );
}


