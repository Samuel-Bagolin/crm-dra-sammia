
import React, { useState, useEffect, useMemo } from 'react';
import { Patient, SessionRecord, FinancialRecord, PaymentStatus } from './types';
import { Icons, COLORS } from './constants';
import { calculateAge, formatCurrency, formatDate, getFromStorage, saveToStorage } from './utils';
import { exportSessionToDoc } from './services/docGenerator';
import { db } from './firebase';
import { ref, onValue, set, remove } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

const App: React.FC = () => {
  // --- State ---
  const [patients, setPatients] = useState<Patient[]>(() => getFromStorage('patients', []));
  const [sessions, setSessions] = useState<SessionRecord[]>(() => getFromStorage('sessions', []));
  const [financials, setFinancials] = useState<FinancialRecord[]>(() => getFromStorage('financials', []));
  
  const [searchTerm, setSearchTerm] = useState('');
  const [view, setView] = useState<'dashboard' | 'patient_form' | 'patient_edit' | 'patient_detail'>('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'info' | 'sessions' | 'financial'>('info');
  const [showSessionForm, setShowSessionForm] = useState(false);
  const [viewingReceipt, setViewingReceipt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // --- Firebase Synchronization ---
  useEffect(() => {
    const patientsRef = ref(db, 'patients');
    const sessionsRef = ref(db, 'sessions');
    const financialsRef = ref(db, 'financials');

    const unsubPatients = onValue(patientsRef, (snapshot) => {
      const data = snapshot.val();
      const list = data ? Object.values(data) as Patient[] : [];
      setPatients(list);
      saveToStorage('patients', list);
      setIsLoading(false);
    });

    const unsubSessions = onValue(sessionsRef, (snapshot) => {
      const data = snapshot.val();
      const list = data ? Object.values(data) as SessionRecord[] : [];
      setSessions(list);
      saveToStorage('sessions', list);
    });

    const unsubFinancials = onValue(financialsRef, (snapshot) => {
      const data = snapshot.val();
      const list = data ? Object.values(data) as FinancialRecord[] : [];
      setFinancials(list);
      saveToStorage('financials', list);
    });

    return () => {
      unsubPatients();
      unsubSessions();
      unsubFinancials();
    };
  }, []);

  // --- Handlers (Writing to Firebase) ---
  const filteredPatients = useMemo(() => {
    return patients.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [patients, searchTerm]);

  const selectedPatient = useMemo(() => {
    return patients.find(p => p.id === selectedPatientId);
  }, [patients, selectedPatientId]);

  const patientSessions = useMemo(() => {
    if (!selectedPatientId) return [];
    return sessions
      .filter(s => s.patientId === selectedPatientId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [sessions, selectedPatientId]);

  const patientFinancials = useMemo(() => {
    if (!selectedPatientId) return [];
    return financials
      .filter(f => f.patientId === selectedPatientId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [financials, selectedPatientId]);

  const financialStats = useMemo(() => {
    const list = financials.filter(f => f.patientId === selectedPatientId);
    return {
      total: list.reduce((acc, curr) => acc + curr.amount, 0),
      paid: list.filter(f => f.status === 'PAGO').reduce((acc, curr) => acc + curr.amount, 0),
      open: list.filter(f => f.status === 'EM ABERTO' || f.status === 'PENDENTE').reduce((acc, curr) => acc + curr.amount, 0),
    };
  }, [financials, selectedPatientId]);

  const handleAddPatient = async (patient: Patient) => {
    await set(ref(db, `patients/${patient.id}`), patient);
    setView('dashboard');
  };

  const handleUpdatePatient = async (updatedPatient: Patient) => {
    await set(ref(db, `patients/${updatedPatient.id}`), updatedPatient);
    setView('patient_detail');
  };

  const handleDeletePatient = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este paciente e todo o seu histórico?')) {
      // Deletar paciente
      await remove(ref(db, `patients/${id}`));
      
      // Deletar sessões vinculadas
      const patientSessionsIds = sessions.filter(s => s.patientId === id).map(s => s.id);
      for (const sId of patientSessionsIds) {
        await remove(ref(db, `sessions/${sId}`));
      }

      // Deletar financeiros vinculados
      const patientFinancialIds = financials.filter(f => f.patientId === id).map(f => f.id);
      for (const fId of patientFinancialIds) {
        await remove(ref(db, `financials/${fId}`));
      }

      setView('dashboard');
    }
  };

  const handleAddSession = async (session: SessionRecord) => {
    await set(ref(db, `sessions/${session.id}`), session);
    
    // Auto Financial Entry
    const newFinancialId = crypto.randomUUID();
    const newFinancial: FinancialRecord = {
      id: newFinancialId,
      patientId: session.patientId,
      sessionId: session.id,
      date: session.date,
      amount: selectedPatient?.sessionValue || 0,
      status: 'EM ABERTO'
    };
    await set(ref(db, `financials/${newFinancialId}`), newFinancial);
    setShowSessionForm(false);
  };

  const toggleFinancialStatus = async (id: string, nextStatus: PaymentStatus) => {
    const entry = financials.find(f => f.id === id);
    if (entry) {
      await set(ref(db, `financials/${id}`), { ...entry, status: nextStatus });
    }
  };

  const deleteFinancial = async (id: string) => {
    if (confirm('Excluir lançamento financeiro?')) {
      await remove(ref(db, `financials/${id}`));
    }
  };

  const updateReceipt = async (id: string, image: string) => {
    const entry = financials.find(f => f.id === id);
    if (entry) {
      await set(ref(db, `financials/${id}`), { ...entry, receiptImage: image });
    }
  };

  // --- Components ---

  const PatientForm: React.FC<{ initialData?: Patient }> = ({ initialData }) => {
    const isEditing = !!initialData;
    const [formData, setFormData] = useState<Partial<Patient>>(initialData || {
      id: crypto.randomUUID(),
      name: '',
      dob: '',
      motherName: '',
      fatherName: '',
      sessionValue: 150,
      notes: '',
      motherPhone: '',
      fatherPhone: '',
      address: '',
      diagnosis: '',
      school: '',
      createdAt: new Date().toISOString()
    });

    const [imagePreview, setImagePreview] = useState<string | null>(initialData?.photo || null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64String = reader.result as string;
          setImagePreview(base64String);
          setFormData(prev => ({ ...prev, photo: base64String }));
        };
        reader.readAsDataURL(file);
      }
    };

    return (
      <div className="max-w-4xl mx-auto p-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <button onClick={() => setView(isEditing ? 'patient_detail' : 'dashboard')} className="p-2 hover:bg-slate-200 rounded-full transition-colors text-brand-navy">
              <Icons.Back />
            </button>
            <h2 className="text-2xl font-bold text-slate-800">{isEditing ? 'Editar Paciente' : 'Novo Paciente'}</h2>
          </div>
          <button onClick={() => setView('dashboard')} className="flex items-center gap-2 px-4 py-2 text-brand-navy hover:text-brand-gold font-bold transition-all">
            <Icons.Home /> Início
          </button>
        </div>

        <form className="glass-card p-8 rounded-3xl shadow-xl space-y-6" onSubmit={(e) => {
          e.preventDefault();
          if (isEditing) {
            handleUpdatePatient(formData as Patient);
          } else {
            handleAddPatient(formData as Patient);
          }
        }}>
          <div className="flex flex-col md:flex-row gap-8">
            <div className="flex-shrink-0 flex flex-col items-center gap-4">
              <div className="w-40 h-40 bg-slate-100 rounded-2xl overflow-hidden border-2 border-dashed border-slate-300 flex items-center justify-center group relative cursor-pointer">
                {imagePreview ? (
                  <img src={imagePreview} className="w-full h-full object-cover" />
                ) : (
                  <div className="text-slate-400 flex flex-col items-center">
                    <Icons.User />
                    <span className="text-xs mt-2">Adicionar Foto</span>
                  </div>
                )}
                <input type="file" className="absolute inset-0 opacity-0 cursor-pointer" onChange={handleFileChange} />
              </div>
            </div>

            <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">Nome Completo *</label>
                <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Data de Nascimento *</label>
                <input required type="date" value={formData.dob} onChange={e => setFormData({...formData, dob: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
                {formData.dob && <span className="text-xs text-brand-gold mt-1 inline-block font-bold">Idade: {calculateAge(formData.dob)}</span>}
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Valor da Sessão (R$) *</label>
                <input required type="number" value={formData.sessionValue} onChange={e => setFormData({...formData, sessionValue: Number(e.target.value)})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Nome da Mãe *</label>
                <input required type="text" value={formData.motherName} onChange={e => setFormData({...formData, motherName: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Telefone da Mãe *</label>
                <input required type="tel" value={formData.motherPhone} onChange={e => setFormData({...formData, motherPhone: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Nome do Pai *</label>
                <input required type="text" value={formData.fatherName} onChange={e => setFormData({...formData, fatherName: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Telefone do Pai *</label>
                <input required type="tel" value={formData.fatherPhone} onChange={e => setFormData({...formData, fatherPhone: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Diagnóstico (Opcional)</label>
                <input type="text" value={formData.diagnosis} onChange={e => setFormData({...formData, diagnosis: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Escola (Opcional)</label>
                <input type="text" value={formData.school} onChange={e => setFormData({...formData, school: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">Endereço Completo</label>
                <input type="text" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all" />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">Observações Gerais</label>
                <textarea rows={4} value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-navy outline-none transition-all resize-none" />
              </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => setView(isEditing ? 'patient_detail' : 'dashboard')} className="px-6 py-3 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold transition-all">Cancelar</button>
            <button type="submit" className="px-8 py-3 rounded-xl bg-brand-navy text-white font-semibold shadow-lg hover:bg-slate-800 transform transition-all active:scale-95">
              {isEditing ? 'Salvar Alterações' : 'Salvar Paciente'}
            </button>
          </div>
        </form>
      </div>
    );
  };

  const SessionForm: React.FC<{ patient: Patient }> = ({ patient }) => {
    const [formData, setFormData] = useState<Partial<SessionRecord>>({
      id: crypto.randomUUID(),
      patientId: patient.id,
      date: new Date().toISOString().split('T')[0],
      time: new Date().toTimeString().slice(0, 5),
      description: '',
      evolution: '',
      difficulties: '',
      orientations: '',
      nextSteps: ''
    });

    return (
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
        <form className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl p-8 max-h-[90vh] overflow-y-auto space-y-6" onSubmit={(e) => {
          e.preventDefault();
          handleAddSession(formData as SessionRecord);
        }}>
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-bold text-slate-800">Nova Sessão - {patient.name}</h3>
            <button type="button" onClick={() => setShowSessionForm(false)} className="p-2 hover:bg-slate-100 rounded-full">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Data da Sessão</label>
              <input required type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Horário</label>
              <input required type="time" value={formData.time} onChange={e => setFormData({...formData, time: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200" />
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Descrição do Atendimento</label>
              <textarea required rows={3} value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 resize-none" placeholder="O que foi trabalhado hoje?" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Evolução Observada</label>
              <textarea rows={2} value={formData.evolution} onChange={e => setFormData({...formData, evolution: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 resize-none" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Dificuldades Apresentadas</label>
              <textarea rows={2} value={formData.difficulties} onChange={e => setFormData({...formData, difficulties: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 resize-none" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Orientações passadas aos Pais</label>
              <textarea rows={2} value={formData.orientations} onChange={e => setFormData({...formData, orientations: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 resize-none" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Próximos Passos</label>
              <textarea rows={2} value={formData.nextSteps} onChange={e => setFormData({...formData, nextSteps: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 resize-none" />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setShowSessionForm(false)} className="px-6 py-3 text-slate-500 font-semibold">Cancelar</button>
            <button type="submit" className="px-8 py-3 bg-brand-navy text-white rounded-xl font-bold shadow-lg hover:bg-slate-800 transition-all">Registrar e Gerar Cobrança</button>
          </div>
        </form>
      </div>
    );
  };

  const PatientDetails: React.FC<{ patient: Patient }> = ({ patient }) => {
    return (
      <div className="max-w-6xl mx-auto p-4 md:p-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
        {/* Profile Header */}
        <div className="flex flex-col md:flex-row items-center gap-6 mb-8 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm relative overflow-hidden border-t-4 border-brand-gold">
          <div className="absolute top-0 right-0 w-32 h-32 bg-brand-gold/5 rounded-bl-full pointer-events-none"></div>
          <div className="flex flex-col gap-3">
            <button onClick={() => setView('dashboard')} className="flex items-center gap-2 px-3 py-2 bg-slate-100 text-brand-navy hover:text-brand-gold font-bold transition-all rounded-xl text-sm shadow-sm">
              <Icons.Back /> Voltar
            </button>
            <button onClick={() => setView('dashboard')} className="flex items-center gap-2 px-3 py-2 text-brand-navy hover:text-brand-gold font-bold transition-all text-sm">
              <Icons.Home /> Dashboard
            </button>
          </div>
          
          <div className="w-24 h-24 rounded-2xl bg-slate-100 overflow-hidden flex-shrink-0 shadow-inner ring-2 ring-brand-gold/20">
            {patient.photo ? (
              <img src={patient.photo} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-300">
                <Icons.User />
              </div>
            )}
          </div>
          <div className="flex-grow text-center md:text-left">
            <h2 className="text-3xl font-bold text-brand-navy">{patient.name}</h2>
            <div className="flex flex-wrap justify-center md:justify-start gap-4 mt-2 text-slate-500 text-sm">
              <span className="flex items-center gap-1 font-semibold text-slate-700"><Icons.Calendar /> {formatDate(patient.dob)} ({calculateAge(patient.dob)})</span>
              <span className="flex items-center gap-1 font-bold text-brand-gold"><Icons.Dollar /> Sessão: {formatCurrency(patient.sessionValue)}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setShowSessionForm(true)} className="px-6 py-3 bg-brand-navy text-white rounded-xl font-bold flex items-center gap-2 hover:shadow-lg transition-all active:scale-95 shadow-brand-navy/20">
              <Icons.Plus /> Nova Sessão
            </button>
            <div className="flex flex-col gap-2">
              <button onClick={() => setView('patient_edit')} className="p-3 text-brand-gold hover:bg-brand-gold/10 rounded-xl transition-colors bg-brand-gold/5" title="Editar Paciente">
                <Icons.Edit />
              </button>
              <button onClick={() => handleDeletePatient(patient.id)} className="p-3 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors" title="Excluir Paciente">
                <Icons.Trash />
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-200 mb-6 overflow-x-auto no-scrollbar bg-white/50 p-2 rounded-t-2xl">
          <button onClick={() => setActiveTab('info')} className={`px-6 py-3 font-black transition-all border-b-4 whitespace-nowrap rounded-t-lg ${activeTab === 'info' ? 'border-brand-gold text-brand-gold bg-white' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>FICHA CADASTRAL</button>
          <button onClick={() => setActiveTab('sessions')} className={`px-6 py-3 font-black transition-all border-b-4 whitespace-nowrap rounded-t-lg ${activeTab === 'sessions' ? 'border-brand-gold text-brand-gold bg-white' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>EVOLUÇÃO CLÍNICA</button>
          <button onClick={() => setActiveTab('financial')} className={`px-6 py-3 font-black transition-all border-b-4 whitespace-nowrap rounded-t-lg ${activeTab === 'financial' ? 'border-brand-gold text-brand-gold bg-white' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>CONTROLE FINANCEIRO</button>
        </div>

        {/* Tab Content */}
        <div className="min-h-[400px]">
          {activeTab === 'info' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-300">
              <div className="glass-card p-6 rounded-3xl space-y-4 border-l-4 border-l-brand-gold">
                <h3 className="text-lg font-bold text-brand-navy flex items-center gap-2"><Icons.User /> Dados Familiares</h3>
                <div className="grid grid-cols-1 gap-4">
                  <div className="bg-slate-50 p-3 rounded-xl">
                    <span className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Mãe</span>
                    <p className="text-slate-800 font-bold">{patient.motherName}</p>
                    <p className="text-brand-navy text-sm font-medium">{patient.motherPhone}</p>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl">
                    <span className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Pai</span>
                    <p className="text-slate-800 font-bold">{patient.fatherName}</p>
                    <p className="text-brand-navy text-sm font-medium">{patient.fatherPhone}</p>
                  </div>
                </div>
              </div>

              <div className="glass-card p-6 rounded-3xl space-y-4 border-l-4 border-l-brand-navy">
                <h3 className="text-lg font-bold text-brand-navy flex items-center gap-2"><Icons.FileText /> Dados Clínicos</h3>
                <div className="space-y-4">
                  <div>
                    <span className="text-xs text-slate-400 uppercase font-bold tracking-wider">Diagnóstico</span>
                    <p className="text-slate-700 font-medium">{patient.diagnosis || 'Não informado'}</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 uppercase font-bold tracking-wider">Escola</span>
                    <p className="text-slate-700 font-medium">{patient.school || 'Não informada'}</p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 uppercase font-bold tracking-wider">Endereço</span>
                    <p className="text-slate-700 font-medium">{patient.address || 'Não informado'}</p>
                  </div>
                </div>
              </div>

              <div className="glass-card p-6 rounded-3xl space-y-4 md:col-span-2">
                <h3 className="text-lg font-bold text-brand-navy">Observações Gerais</h3>
                <p className="text-slate-600 whitespace-pre-wrap leading-relaxed italic">{patient.notes || 'Nenhuma observação registrada.'}</p>
              </div>
            </div>
          )}

          {activeTab === 'sessions' && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {patientSessions.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200">
                  <p className="text-slate-400 mb-4 font-bold">Nenhuma sessão registrada ainda.</p>
                  <button onClick={() => setShowSessionForm(true)} className="text-brand-gold font-black hover:underline underline-offset-4">REGISTRAR PRIMEIRA SESSÃO</button>
                </div>
              ) : (
                patientSessions.map((session) => (
                  <div key={session.id} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4 group border-l-8 border-l-brand-navy">
                    <div className="flex justify-between items-start border-b border-slate-50 pb-4">
                      <div>
                        <p className="text-xl font-bold text-brand-navy">{formatDate(session.date)}</p>
                        <p className="text-sm text-slate-400 font-bold">{session.time}</p>
                      </div>
                      <button 
                        onClick={() => exportSessionToDoc(patient, session)}
                        className="flex items-center gap-2 px-4 py-2 bg-brand-gold text-white rounded-xl font-bold transition-all text-sm hover:bg-brand-gold/90 shadow-md shadow-brand-gold/20"
                      >
                        <Icons.Download /> Exportar Word
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                      <div className="bg-brand-navy/5 p-4 rounded-2xl">
                        <span className="text-[10px] text-brand-navy uppercase font-black">Descrição</span>
                        <p className="text-slate-700 text-sm mt-1 whitespace-pre-wrap">{session.description}</p>
                      </div>
                      <div className="bg-brand-gold/5 p-4 rounded-2xl">
                        <span className="text-[10px] text-brand-gold uppercase font-black">Evolução</span>
                        <p className="text-brand-gold text-sm mt-1 font-bold italic">"{session.evolution}"</p>
                      </div>
                      <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl">
                        <div>
                          <span className="text-[10px] text-rose-500 uppercase font-black">Dificuldades</span>
                          <p className="text-slate-600 text-sm mt-1">{session.difficulties}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-amber-600 uppercase font-black">Orientações</span>
                          <p className="text-slate-600 text-sm mt-1">{session.orientations}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-brand-navy uppercase font-black">Próximos Passos</span>
                          <p className="text-slate-600 text-sm mt-1">{session.nextSteps}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'financial' && (
            <div className="space-y-8 animate-in fade-in duration-300">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-3xl border-2 border-rose-100 shadow-sm text-center">
                  <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Aberto / Pendente</p>
                  <p className="text-3xl font-black text-rose-500">{formatCurrency(financialStats.open)}</p>
                </div>
                <div className="bg-white p-6 rounded-3xl border-2 border-emerald-500/10 shadow-sm text-center">
                  <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Total Recebido</p>
                  <p className="text-3xl font-black text-emerald-500">{formatCurrency(financialStats.paid)}</p>
                </div>
                <div className="bg-brand-navy p-6 rounded-3xl shadow-lg text-center text-white relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-12 h-12 bg-brand-gold/20 rounded-bl-full"></div>
                  <p className="text-xs font-black opacity-80 uppercase tracking-widest mb-1">Expectativa Mensal</p>
                  <p className="text-3xl font-black text-brand-gold">{formatCurrency(financialStats.total)}</p>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden overflow-x-auto no-scrollbar border-t-4 border-t-brand-gold">
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Data</th>
                      <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase">Valor</th>
                      <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase text-center">Status</th>
                      <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase text-center">Recibo / Comprovante</th>
                      <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase text-right">Controles</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {patientFinancials.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 font-bold text-slate-700">{formatDate(entry.date)}</td>
                        <td className="px-6 py-4 font-black text-brand-navy">{formatCurrency(entry.amount)}</td>
                        <td className="px-6 py-4">
                          <div className="flex justify-center">
                            <span className={`px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                              entry.status === 'PAGO' ? 'bg-emerald-100 text-emerald-600' : 
                              entry.status === 'PENDENTE' ? 'bg-amber-100 text-amber-600' : 'bg-rose-100 text-rose-600'
                            }`}>
                              {entry.status}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-center">
                            {entry.receiptImage ? (
                               <div className="flex items-center gap-2">
                                 <button 
                                  onClick={() => setViewingReceipt(entry.receiptImage!)}
                                  className="w-12 h-12 rounded-lg overflow-hidden border-2 border-brand-gold hover:scale-110 transition-all shadow-sm"
                                 >
                                   <img src={entry.receiptImage} className="w-full h-full object-cover" />
                                 </button>
                                 <div className="relative">
                                    <button className="text-[10px] font-bold text-slate-400 hover:text-brand-navy">Alterar</button>
                                    <input 
                                      type="file" 
                                      className="absolute inset-0 opacity-0 cursor-pointer" 
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          const reader = new FileReader();
                                          reader.onloadend = () => updateReceipt(entry.id, reader.result as string);
                                          reader.readAsDataURL(file);
                                        }
                                      }}
                                    />
                                 </div>
                               </div>
                            ) : (
                              <div className="relative group">
                                <button className="flex flex-col items-center gap-1 text-slate-300 hover:text-brand-gold transition-colors">
                                  <Icons.Image />
                                  <span className="text-[9px] font-black uppercase tracking-tighter">Anexar</span>
                                </button>
                                <input 
                                  type="file" 
                                  className="absolute inset-0 opacity-0 cursor-pointer" 
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      const reader = new FileReader();
                                      reader.onloadend = () => updateReceipt(entry.id, reader.result as string);
                                      reader.readAsDataURL(file);
                                    }
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end gap-2">
                            {entry.status !== 'PAGO' && (
                              <button onClick={() => toggleFinancialStatus(entry.id, 'PAGO')} className="p-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white rounded-lg transition-all shadow-sm" title="Marcar como Pago">
                                <Icons.Check />
                              </button>
                            )}
                            {entry.status === 'EM ABERTO' && (
                              <button onClick={() => toggleFinancialStatus(entry.id, 'PENDENTE')} className="p-2 bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white rounded-lg transition-all shadow-sm" title="Marcar como Pendente">
                                <Icons.Dollar />
                              </button>
                            )}
                            <button onClick={() => deleteFinancial(entry.id)} className="p-2 bg-rose-50 text-rose-400 hover:bg-rose-500 hover:text-white rounded-lg transition-all shadow-sm" title="Excluir Lançamento">
                              <Icons.Trash />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {patientFinancials.length === 0 && (
                  <div className="text-center py-12 text-slate-400 font-bold italic">Nenhum lançamento financeiro para este paciente.</div>
                )}
              </div>
            </div>
          )}
        </div>
        {showSessionForm && <SessionForm patient={patient} />}
      </div>
    );
  };

  const Dashboard: React.FC = () => {
    return (
      <div className="max-w-6xl mx-auto p-4 md:p-6 animate-in fade-in duration-700 pb-20">
        <header className="flex flex-col md:flex-row justify-between items-center gap-6 mb-12 bg-white p-6 rounded-3xl border border-slate-200/50 shadow-xl border-t-8 border-t-brand-navy">
          <div className="text-center md:text-left">
            <h1 className="text-4xl font-black text-brand-navy tracking-tighter">Dra. Sammia Klann</h1>
            <p className="text-brand-gold font-black tracking-[0.2em] uppercase text-[10px] mt-1">Fonoaudiologia Clínica Especializada</p>
          </div>
          <div className="flex flex-col md:flex-row gap-4 w-full md:w-auto">
            <div className="relative group flex-grow">
              <div className="absolute inset-y-0 left-3 flex items-center text-slate-400 group-focus-within:text-brand-gold transition-colors">
                <Icons.Search />
              </div>
              <input 
                type="text" 
                placeholder="Pesquisar por nome do paciente..." 
                className="pl-10 pr-4 py-3 rounded-2xl bg-white border border-slate-200 outline-none w-full md:w-80 focus:ring-4 focus:ring-brand-gold/10 transition-all shadow-sm font-medium"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            <button 
              onClick={() => setView('patient_form')}
              className="px-8 py-3 bg-brand-navy text-white rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-2 hover:bg-slate-800 transition-all transform active:scale-95 shadow-xl shadow-brand-navy/30 border-b-4 border-b-black/20"
            >
              <Icons.Plus /> Novo Paciente
            </button>
          </div>
        </header>

        {isLoading ? (
          <div className="text-center py-24 text-brand-navy font-bold animate-pulse">
            Carregando dados da clínica...
          </div>
        ) : patients.length === 0 ? (
          <div className="text-center py-24 bg-white/80 rounded-3xl border-2 border-dashed border-slate-200 flex flex-col items-center">
            <div className="mb-6 inline-block p-6 bg-slate-50 rounded-full text-brand-gold ring-8 ring-slate-50">
              <Icons.User />
            </div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Sua Clínica está pronta!</h2>
            <p className="text-slate-500 mt-2 font-medium">Cadastre seu primeiro paciente para gerenciar sessões e financeiro.</p>
            <button 
              onClick={() => setView('patient_form')}
              className="mt-8 text-brand-gold font-black hover:underline underline-offset-8 decoration-2"
            >
              COMEÇAR AGORA
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredPatients.map(patient => (
              <div 
                key={patient.id} 
                className="glass-card p-6 rounded-[2rem] border border-slate-100 hover:border-brand-gold hover:shadow-2xl transition-all duration-500 group cursor-pointer flex flex-col items-center text-center relative overflow-hidden bg-white"
                onClick={() => {
                  setSelectedPatientId(patient.id);
                  setView('patient_detail');
                  setActiveTab('info');
                }}
              >
                <div className="absolute top-0 right-0 w-20 h-20 bg-brand-navy/5 rounded-bl-full group-hover:bg-brand-gold/20 transition-all duration-500"></div>
                
                <div className="w-28 h-28 bg-slate-50 rounded-3xl mb-4 overflow-hidden shadow-inner ring-4 ring-slate-50 group-hover:ring-brand-gold/30 transition-all duration-500">
                  {patient.photo ? (
                    <img src={patient.photo} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300">
                      <Icons.User />
                    </div>
                  )}
                </div>

                <h3 className="text-2xl font-black text-brand-navy group-hover:text-brand-gold transition-colors duration-500 tracking-tight">{patient.name}</h3>
                <p className="text-slate-500 text-xs mt-1 mb-6 flex items-center gap-2 font-black tracking-widest uppercase">
                  <Icons.Calendar /> {calculateAge(patient.dob)}
                </p>
                
                <div className="w-full pt-6 border-t border-slate-100 flex flex-col gap-3">
                   <button className="w-full py-4 bg-slate-50 group-hover:bg-brand-navy group-hover:text-white rounded-2xl text-brand-navy font-black uppercase text-[10px] tracking-widest transition-all transform active:scale-95 shadow-sm border border-slate-100 group-hover:border-transparent">
                    ACESSAR PRONTUÁRIO
                  </button>
                  {patient.diagnosis ? (
                    <span className="text-[10px] text-brand-gold font-black uppercase tracking-tighter truncate px-2 py-1 bg-brand-gold/5 rounded-lg border border-brand-gold/10">
                      Diag: {patient.diagnosis}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-300 font-black uppercase tracking-widest">Sem Diagnóstico Definido</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f8fafb] selection:bg-brand-gold selection:text-white">
      {view === 'dashboard' && <Dashboard />}
      {view === 'patient_form' && <PatientForm />}
      {view === 'patient_edit' && selectedPatient && <PatientForm initialData={selectedPatient} />}
      {view === 'patient_detail' && selectedPatient && <PatientDetails patient={selectedPatient} />}
      
      {/* Receipt Viewer Modal */}
      {viewingReceipt && (
        <div className="fixed inset-0 bg-brand-navy/95 backdrop-blur-md z-[100] flex items-center justify-center p-4 md:p-10" onClick={() => setViewingReceipt(null)}>
          <div className="max-w-5xl w-full h-full flex flex-col items-center justify-center relative" onClick={e => e.stopPropagation()}>
             <button 
              onClick={() => setViewingReceipt(null)} 
              className="absolute top-0 right-0 text-white font-black flex items-center gap-2 hover:text-brand-gold transition-all bg-white/10 px-6 py-3 rounded-2xl hover:bg-white/20"
             >
               FECHAR VISUALIZAÇÃO [X]
             </button>
             <div className="bg-white p-2 rounded-3xl shadow-2xl mt-12 max-h-[85vh] overflow-hidden">
                <img src={viewingReceipt} className="max-w-full max-h-full object-contain rounded-2xl" />
             </div>
             <p className="text-white/60 mt-4 font-bold text-sm">Comprovante de Pagamento - Dra. Sammia Klann</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
