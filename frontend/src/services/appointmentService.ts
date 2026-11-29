import api from './api';
import { notifyDataRefresh } from './dataRefresh';

const appointmentService = {
  async getAll(params = {}) {
    const res = await api.get('/appointments', { params });
    return res.data.appointments;
  },

  async getRequests() {
    const res = await api.get('/appointments/requests');
    return res.data.appointments;
  },

  async getById(id) {
    const res = await api.get(`/appointments/${id}`);
    return res.data.appointment;
  },

  async create(data) {
    const res = await api.post('/appointments', data);
    notifyDataRefresh('appointments');
    return res.data;
  },

  async update(id, data) {
    const res = await api.put(`/appointments/${id}`, data);
    notifyDataRefresh('appointments');
    return res.data;
  },

  async changeEstado(id, estado) {
    const res = await api.patch(`/appointments/${id}/estado`, { estado });
    notifyDataRefresh('appointments');
    return res.data;
  },

  async cancel(id) {
    const res = await api.delete(`/appointments/${id}`);
    notifyDataRefresh('appointments');
    return res.data;
  },
};

export default appointmentService;
