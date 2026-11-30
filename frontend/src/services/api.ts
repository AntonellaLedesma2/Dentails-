import axios, { create as createAxios } from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import secureStorage from './secureStorage';

// Cambiá esta IP por la de tu máquina en la red local cuando pruebes en dispositivo físico
// Para emulador Android: 10.0.2.2  |  Para dispositivo físico: IP de tu PC
// Emulador Android: http://10.0.2.2:3000/api
// Dispositivo físico: usar la IP de tu PC en la red local
const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
const webApiUrl = process.env.EXPO_PUBLIC_API_URL_WEB;
const nativeApiUrl = process.env.EXPO_PUBLIC_API_URL_NATIVE;
const emulatorApiUrl = 'http://10.0.2.2:3000/api';
const defaultApiUrl = Platform.OS === 'web' ? 'http://localhost:3000/api' : emulatorApiUrl;
const expoHost = Constants.expoConfig?.hostUri?.split(':')[0];
const developmentDeviceApiUrl = __DEV__ && Platform.OS !== 'web' && expoHost && expoHost !== 'localhost'
  ? `http://${expoHost}:3000/api`
  : undefined;
// EXPO_PUBLIC_API_URL_NATIVE should point at the computer's LAN IP when using
// a physical phone. 10.0.2.2 is only reachable from the Android emulator.
const BASE_URL = Platform.OS === 'web'
  ? webApiUrl || (configuredApiUrl?.includes('10.0.2.2') ? configuredApiUrl.replace('10.0.2.2', 'localhost') : configuredApiUrl) || defaultApiUrl
  : developmentDeviceApiUrl || nativeApiUrl || configuredApiUrl || defaultApiUrl;
// Render's free instances can take over 50 seconds to wake after inactivity.
const isRenderApi = /^https:\/\/[^/]+\.onrender\.com(?:\/|$)/i.test(BASE_URL);

// Mantener una copia en memoria evita que una petición hecha justo después del
// login dependa de que SecureStore termine de leer el valor en ese momento.
let accessTokenInMemory: string | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAccessToken(token: string | null | undefined) {
  accessTokenInMemory = token || null;
}

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

const api = createAxios({
  baseURL: BASE_URL,
  timeout: isRenderApi ? 120000 : 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ─── Interceptor: adjunta el access token a cada request ──────────────────────
api.interceptors.request.use(
  async (config) => {
    const token = accessTokenInMemory || await secureStorage.getItemAsync('accessToken');
    if (token) {
      if (typeof config.headers?.set === 'function') {
        config.headers.set('Authorization', `Bearer ${token}`);
      } else if (config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ─── Interceptor: maneja token expirado y refresca automáticamente ─────────────
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config || {};
    const authError = error.response?.status === 401;
    const isLoginRequest = /\/auth\/(login|oauth|verify-2fa|refresh)/.test(original.url || '');
    const missingToken = error.response?.data?.message === 'Token de acceso requerido';

    if (
      authError &&
      !isLoginRequest &&
      (error.response?.data?.code === 'TOKEN_EXPIRED' || missingToken) &&
      !original._retry
    ) {
      original._retry = true;

      try {
        const refreshToken = await secureStorage.getItemAsync('refreshToken');
        const res = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken });

        await secureStorage.setItemAsync('accessToken', res.data.accessToken);
        await secureStorage.setItemAsync('refreshToken', res.data.refreshToken);
        setAccessToken(res.data.accessToken);

        original.headers.Authorization = `Bearer ${res.data.accessToken}`;
        return api(original);
      } catch {
        // Si el refresh falla, limpiar sesión y volver a autenticación.
        setAccessToken(null);
        await secureStorage.deleteItemAsync('accessToken');
        await secureStorage.deleteItemAsync('refreshToken');
        await secureStorage.deleteItemAsync('user');
        onSessionExpired?.();
      }
    } else if (authError && !isLoginRequest && !original._retry) {
      setAccessToken(null);
      await secureStorage.deleteItemAsync('accessToken');
      await secureStorage.deleteItemAsync('refreshToken');
      await secureStorage.deleteItemAsync('user');
      onSessionExpired?.();
    }

    return Promise.reject(error);
  }
);

export default api;
