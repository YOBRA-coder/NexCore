const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
// Uploaded images are served by the API, whatever host they were first saved with.
export const img = (url?: string) => url?.replace(/^(https?:\/\/[^/]+)?\/img\//, API + '/img/') || '';
