const configuredOrigin = import.meta.env?.VITE_API_ORIGIN;

export const API_ORIGIN = (
    configuredOrigin || 'https://voltpu.ru'
).replace(/\/+$/, '');

export function getUploadUrl(path) {
    if (!path) return '';

    const value = String(path);

    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) {
        return value;
    }

    return `${API_ORIGIN}/${value.replace(/^\/+/, '')}`;
}

export const AUTH_API = `${API_ORIGIN}/api/auth`;
export const EVENTS_API = `${API_ORIGIN}/api/events`;
