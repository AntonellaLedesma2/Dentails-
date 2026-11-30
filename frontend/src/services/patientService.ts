import api from './api';
import { notifyDataRefresh } from './dataRefresh';

const patientService = {
  async getAll(search = '', estado = 'activo') {
    const res = await api.get('/patients', { params: { search, estado } });
    return res.data.patients;
  },

  async getById(id) {
    const res = await api.get(`/patients/${id}`);
    return res.data.patient;
  },

  async create(data) {
    const res = await api.post('/patients', data);
    notifyDataRefresh('patients', 'appointments', 'clinicalRecords');
    return res.data;
  },

  async update(id, data) {
    const res = await api.put(`/patients/${id}`, data);
    notifyDataRefresh('patients', 'appointments', 'clinicalRecords');
    return res.data;
  },

  async deactivate(id) {
    const res = await api.delete(`/patients/${id}`);
    notifyDataRefresh('patients', 'appointments', 'clinicalRecords');
    return res.data;
  },

  async setStatus(id, estado) {
    const res = await api.patch(`/patients/${id}/estado`, { estado });
    notifyDataRefresh('patients', 'appointments', 'clinicalRecords');
    return res.data;
  },
};

export default patientService;
