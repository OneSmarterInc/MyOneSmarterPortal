import axios from 'axios';

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/',
});
API.interceptors.response.use(response => response, error => {
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
        const active = JSON.parse(localStorage.getItem('user') || 'null');
        if (active && error.config.headers.Authorization === 'Bearer ' + active.letter_token) {
            localStorage.removeItem('user');
            window.dispatchEvent(new Event('userUpdated'));
        }
    }
    return Promise.reject(error);
});
export const getProfile = (userId) => API.get(`profile/${userId}/`, letterConfig());
export const completeName = data => API.post('profile/complete-name/', data, letterConfig());
export const updateProfile = (userId, formData) => API.put(`profile/${userId}/`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
});
// Add this export at the bottom of the file
export const updateAttendance = (id, data) => API.patch(`attendance/${id}/`, data, letterConfig());
export const registerUser = (data) => API.post('register/', data);
export const loginUser = (data) => API.post('login/', data);
export const managerCreateUser = (data) => API.post('manager/create-user/', data, letterConfig());
export const getAttendance = () => API.get('attendance/?include_rejected=1');
export const markAttendance = (data) => API.post('attendance/', data);
export const getSMTPSettings = () => API.get('smtp-settings/');
export const saveSMTPSettings = (data) => API.post('smtp-settings/', data);
// Add this line to your existing exports
export const changePassword = (data) => API.post('change-password/', data);
// Add these exports at the bottom of the file
export const getUsers = (params) => API.get('users/', { ...letterConfig(), params });
export const updateUser = (id, data) => API.put(`users/${id}/`, data, letterConfig());
export const deleteUser = (id) => API.delete(`users/${id}/`, letterConfig());
// Append these to your api.js exports
export const getSchedules = () => API.get('schedules/');
export const saveSchedule = (data) => API.post('schedules/save/', data, letterConfig());
export const deleteSchedule = (dateStr) => API.delete(`schedules/${dateStr}/`, letterConfig());
export const getLeaveRequests = () => API.get('leaves/', letterConfig());
export const createLeaveRequest = (data) => API.post('leaves/', data, letterConfig());
export const updateLeaveRequest = (id, data) => API.patch(`leaves/${id}/`, data, letterConfig());
export const getLeaveAllocations = () => API.get('leave-allocations/', letterConfig());
export const createLeaveAllocation = (data) => API.post('leave-allocations/', data, letterConfig());
export const deleteLeaveAllocation = (id) => API.delete(`leave-allocations/${id}/`, letterConfig());
export const deleteLeaveRequest = (id) => API.delete(`leaves/${id}/`, letterConfig());



export default API;
export const getCalendarAnnouncements = () => API.get('calendar-announcements/', letterConfig());

const letterConfig = () => {
    let token = '';
    try { token = JSON.parse(localStorage.getItem('user') || '{}').letter_token || ''; } catch {}
    return { headers: { Authorization: `Bearer ${token}` } };
};
export const getRecommendations = () => API.get('recommendations/', letterConfig());
export const getNotifications = () => API.get('notifications/', letterConfig());
export const readAllNotifications = () => API.post('notifications/', { all: true }, letterConfig());
export const readNotifications = ids => API.post('notifications/', { ids }, letterConfig());
export const requestRecommendation = data => API.post('recommendations/', data, letterConfig());
export const saveRecommendation = (id, data) => API.post(`recommendations/${id}/draft/`, data, letterConfig());
export const getRecommendationPDF = id => API.get(`recommendations/${id}/pdf/`, { ...letterConfig(), responseType: 'blob' });
export const sendRecommendation = (id, revision) => API.post(`recommendations/${id}/send/`, { revision }, letterConfig());
export const rejectRecommendation = (id, reason) => API.post(`recommendations/${id}/reject/`, { reason }, letterConfig());


export const getUpcomingCalendar = () => API.get('upcoming-calendar/', letterConfig());

export const getWFHAllowances = () => API.get('wfh-allowances/', letterConfig());
export const addWFHAllowance = data => API.post('wfh-allowances/', data, letterConfig());

export const getLeaveTypes = () => API.get('leave-types/', letterConfig());
export const createLeaveType = data => API.post('leave-types/', data, letterConfig());
export const editLeaveType = (id, data) => API.patch(`leave-types/${id}/`, data, letterConfig());
export const deleteLeaveType = id => API.delete(`leave-types/${id}/`, letterConfig());
export const allocateLeaveType = (id, user_ids) => API.post(`leave-types/${id}/allocate/`, { user_ids }, letterConfig());

export const setUserAccess = (id, is_active) => API.patch(`users/${id}/access/`, { is_active }, letterConfig());

export const notificationRecipients = () => API.get('notifications/compose/', letterConfig());
export const sendNotification = (recipients, message) => API.post('notifications/compose/', { recipients, message }, letterConfig());
export const sentNotifications = page => API.get(`notifications/history/?page=${page}`, letterConfig());
export const recallNotification = id => API.post(`notifications/history/${id}/recall/`, {}, letterConfig());
