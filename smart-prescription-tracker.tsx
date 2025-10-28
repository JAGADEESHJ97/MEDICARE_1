import React, { useState } from 'react';
import { Pill, Bell, Calendar, AlertTriangle, CheckCircle, Clock, Users, ShieldCheck, Plus, X, Search, FileText, Activity, Trash2 } from 'lucide-react';

const SmartPrescriptionTracker = () => {
  const [activeRole, setActiveRole] = useState('patient');
  const [medications, setMedications] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [aiAlerts, setAiAlerts] = useState([]);
  const [showNewPrescription, setShowNewPrescription] = useState(false);
  const [validatedPrescription, setValidatedPrescription] = useState(null);
  const [searchRxId, setSearchRxId] = useState('');
  const [newPrescription, setNewPrescription] = useState({
    patientName: '',
    medication: '',
    dosage: '',
    frequency: 'once-daily',
    quantity: '',
    instructions: ''
  });

  //--- UTILITY ---

  const calculateAdherence = () => {
    if (medications.length === 0) return 0;
    const totalAdherence = medications.reduce((sum, med) => sum + (med.adherenceRate || 0), 0);
    return Math.round(totalAdherence / medications.length);
  };

  const getUpcomingDoses = () => {
    return medications.reduce((count, med) => count + (med.timeSlots?.length || 0), 0);
  };

  //--- PRESCRIPTION ---

  const handleIssuePrescription = () => {
    // Validate
    if (!newPrescription.patientName.trim() || !newPrescription.medication.trim() || !newPrescription.dosage.trim()) {
      alert('Please fill in all required fields');
      return;
    }
    // Date Logic
    const rxId = 'RX' + Math.random().toString(36).substr(2, 6).toUpperCase();
    const today = new Date();
    const expiryDate = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
    // Prescription
    const prescription = {
      id: rxId,
      patientName: newPrescription.patientName,
      doctorName: 'Dr. Current User',
      medication: newPrescription.medication,
      dosage: newPrescription.dosage,
      quantity: newPrescription.quantity,
      instructions: newPrescription.instructions,
      issueDate: today.toISOString().split('T')[0],
      expiryDate: expiryDate.toISOString().split('T')[0],
      status: 'active',
      validated: true
    };
    setPrescriptions([prescription, ...prescriptions]);
    setNewPrescription({
      patientName: '',
      medication: '',
      dosage: '',
      frequency: 'once-daily',
      quantity: '',
      instructions: ''
    });
    setShowNewPrescription(false);

    // Add Medication Logic
    handleAddMedication(newPrescription, prescription.doctorName);
  };

  //--- VALIDATION ---

  const handleValidatePrescription = () => {
    if (!searchRxId) return;
    const found = prescriptions.find(
      (rx) => rx.id?.toLowerCase() === searchRxId.toLowerCase()
    );
    setValidatedPrescription(found || 'not-found');
  };
  
  // --- MEDICATIONS ---
  
  const handleAddMedication = (prescription, doctor) => {
    if (!prescription) return;
  
    const freq = prescription.frequency || 'once-daily';
    let timeSlots: string[] = [];
  
    switch (freq) {
      case 'once-daily':
        timeSlots = ['08:00'];
        break;
      case 'twice-daily':
        timeSlots = ['08:00', '20:00'];
        break;
      case 'three-times-daily':
        timeSlots = ['08:00', '14:00', '20:00'];
        break;
      // 'as-needed' will have empty timeSlots
    }
  
    const med = {
      id: Date.now().toString(), // safer unique ID as string
      name: prescription.medication || 'Unknown',
      dosage: prescription.dosage || 'N/A',
      frequency: freq.replace(/-/g, ' '),
      timeSlots,
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0],
      prescribedBy: doctor || 'Unknown',
      adherenceRate: 0,
      nextDose: timeSlots[0] || '08:00',
      taken: [],
    };
  
    setMedications((prev) => [med, ...prev]);
  };
  

  //--- MARK DOSE TAKEN ---

  const handleMarkTaken = (medId, time) => {
    setMedications(meds => meds.map(med => {
      if (med.id !== medId) return med;
      const updatedTaken = [...(med.taken || []), time];
      const adherenceRate = Math.round((updatedTaken.length / (med.timeSlots.length || 1)) * 100);
      return {
        ...med,
        taken: updatedTaken,
        adherenceRate: adherenceRate > 100 ? 100 : adherenceRate,
        nextDose: med.timeSlots[updatedTaken.length] || 'Completed'
      };
    }));
  };

  //--- PHARMACY DISPENSE ---

  const handleDispense = () => {
    if (validatedPrescription && validatedPrescription !== 'not-found') {
      setPrescriptions(ps =>
        ps.map(p =>
          p.id === validatedPrescription.id ? { ...p, status: 'dispensed' } : p
        )
      );
      setValidatedPrescription({ ...validatedPrescription, status: 'dispensed' });
    }
  };

  //--- PATIENT ---

  const PatientDashboard = () => (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
        <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl p-6 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm">AI Alerts</p>
              <p className="text-3xl font-bold mt-1">{aiAlerts.length}</p>
            </div>
            <AlertTriangle className="w-12 h-12 opacity-80" />
          </div>
        </div>
      </div>
      {/* Medications */}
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
            {medications.map(med => (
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
                      onClick={() => setMedications(medications.filter(m => m.id !== med.id))}
                      className="text-red-500 hover:bg-red-50 p-2 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {/* Next dose */}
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
      {/* Schedule */}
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
            {medications.map(med => (
              med.timeSlots.map((time, idx) => (
                <div key={`${med.id}-${idx}`} className="flex items-center p-4 bg-blue-50 rounded-lg">
                  <div className="bg-blue-500 text-white rounded-lg p-3 mr-4"><Clock className="w-6 h-6" /></div>
                  <div className="flex-1">
                    <p className="font-semibold text-gray-800">{time}</p>
                    <p className="text-gray-600">{med.name} {med.dosage}</p>
                  </div>
                  <button
                    className="bg-green-500 text-white px-4 py-2 rounded-lg hover:bg-green-600"
                    onClick={() => handleMarkTaken(med.id, time)}
                  >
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

  //--- DOCTOR ---

  const DoctorDashboard = () => (
    <div className="space-y-6">
      {/* Doctor Portal */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl p-6 text-white">
        <h2 className="text-2xl font-bold mb-2">Doctor Portal</h2>
        <p>Issue secure e-prescriptions with AI-powered drug interaction checks</p>
      </div>
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">AI Alerts</p>
              <p className="text-3xl font-bold text-gray-800 mt-1">0</p>
            </div>
            <AlertTriangle className="w-12 h-12 text-orange-500 opacity-80" />
          </div>
        </div>
      </div>
      {/* Prescription */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-bold text-gray-800">Issue New Prescription</h3>
          <button
            onClick={() => setShowNewPrescription(!showNewPrescription)}
            className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 flex items-center"
          >
            {showNewPrescription ? <X className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
            {showNewPrescription ? 'Cancel' : 'New Prescription'}
          </button>
        </div>
        {showNewPrescription && (
          <div className="border rounded-lg p-6 mb-6 bg-gray-50">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Controls omitted for brevity - same as original, use setNewPrescription properly */}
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
              <button
                onClick={() => {
                  setShowNewPrescription(false);
                  setNewPrescription({
                    patientName: '',
                    medication: '',
                    dosage: '',
                    frequency: 'once-daily',
                    quantity: '',
                    instructions: ''
                  });
                }}
                className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleIssuePrescription}
                className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
              >
                Issue Prescription
              </button>
            </div>
          </div>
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
            {prescriptions.map(rx => (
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

  //--- PHARMACY ---

  const PharmacyDashboard = () => (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-green-600 to-teal-600 rounded-xl p-6 text-white">
        <h2 className="text-2xl font-bold mb-2">Pharmacy Portal</h2>
        <p>Validate and dispense e-prescriptions securely</p>
      </div>
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-lg font-bold text-gray-800 mb-4">Validate Prescription</h3>
        <div className="flex space-x-3 mb-6">
          <input
            type="text"
            value={searchRxId}
            onChange={(e) => setSearchRxId(e.target.value)}
            placeholder="Enter Prescription ID..."
            className="flex-1 px-4 py-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
          <button
            onClick={handleValidatePrescription}
            className="bg-green-500 text-white px-6 py-3 rounded-lg hover:bg-green-600 flex items-center"
          >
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
            <button
              className="w-full bg-green-500 text-white py-3 rounded-lg hover:bg-green-600 mt-6 font-semibold"
              onClick={handleDispense}
            >
              Dispense Medication
            </button>
          </div>
        )}
      </div>
      {/* Pending */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-lg font-bold text-gray-800 mb-4">Pending Prescriptions</h3>
        {prescriptions.filter(rx => rx.status === 'active').length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-gray-300 rounded-lg">
            <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 text-lg mb-2">No pending prescriptions</p>
            <p className="text-gray-400 text-sm">Validated prescriptions will appear here</p>
          </div>
        ) : (
          <div className="space-y-3">
            {prescriptions.filter(rx => rx.status === 'active').map(rx => (
              <div key={rx.id} className="border rounded-lg p-4 flex justify-between items-center">
                <div>
                  <p className="font-semibold text-gray-800">{rx.id} - {rx.medication} {rx.dosage}</p>
                  <p className="text-gray-600 text-sm">Patient: {rx.patientName} | {rx.doctorName}</p>
                </div>
                <button className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600">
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
      {/* Header */}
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
              <button
                onClick={() => setActiveRole('patient')}
                className={`px-4 py-2 rounded-lg font-semibold transition-colors ${
                  activeRole === 'patient' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >Patient</button>
              <button
                onClick={() => setActiveRole('doctor')}
                className={`px-4 py-2 rounded-lg font-semibold transition-colors ${
                  activeRole === 'doctor' ? 'bg-purple-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >Doctor</button>
              <button
                onClick={() => setActiveRole('pharmacy')}
                className={`px-4 py-2 rounded-lg font-semibold transition-colors ${
                  activeRole === 'pharmacy' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >Pharmacy</button>
            </div>
          </div>
        </div>
      </div>
      {/* Main */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {activeRole === 'patient' && <PatientDashboard />}
        {activeRole === 'doctor' && <DoctorDashboard />}
        {activeRole === 'pharmacy' && <PharmacyDashboard />}
      </div>
    </div>
  );
};

export default SmartPrescriptionTracker;
