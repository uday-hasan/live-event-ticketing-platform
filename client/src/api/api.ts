import axios from "axios";
import useAuthStore from "../store/auth";

export const api = axios.create({ baseURL: "/api" });
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().clear();
      if (!window.location.pathname.startsWith("/signin")) {
        window.location.assign(
          `/signin?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`,
        );
      }
    }
    return Promise.reject(error);
  },
);
