import api from './api';
import { notifyDataRefresh } from './dataRefresh';

const absenceService = {
  async getAll() {
    const response = await api.get('/absence-requests');
    return response.data.absences;
  },
  async create(data) {
    const response = await api.post('/absence-requests', data);
    notifyDataRefresh('absences', 'appointments');
    return response.data;
  },
  async update(id, data) {
    const response = await api.put(`/absence-requests/${id}`, data);
    notifyDataRefresh('absences', 'appointments');
    return response.data;
  },
  async review(id, data) {
    const response = await api.patch(`/absence-requests/${id}/review`, data);
    notifyDataRefresh('absences', 'appointments');
    return response.data;
  },
};

export default absenceService;
