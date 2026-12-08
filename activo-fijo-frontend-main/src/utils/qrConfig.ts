// Configuración centralizada de URLs para Códigos QR escaneables públicamente
export const PUBLIC_TUNNEL_URL = 'https://resume-convenience-greetings-ports.trycloudflare.com';

export function getQrBaseUrl(): string {
  // 1. Variable de entorno opcional
  const envUrl = process.env.REACT_APP_QR_BASE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');

  // 2. En producción, usar siempre el dominio real de despliegue (sin túneles temporales)
  if (process.env.NODE_ENV === 'production' && typeof window !== 'undefined') {
    return window.location.origin;
  }

  // 2. Si PUBLIC_TUNNEL_URL está configurado con un túnel HTTPS público activo, priorizarlo para que los celulares y lectores externos puedan entrar desde cualquier red
  if (
    PUBLIC_TUNNEL_URL &&
    PUBLIC_TUNNEL_URL.startsWith('https://') &&
    !PUBLIC_TUNNEL_URL.includes('api.trycloudflare.com')
  ) {
    return PUBLIC_TUNNEL_URL.replace(/\/+$/, '');
  }

  // 3. Si ya estamos navegando en el navegador mediante HTTPS o túnel
  if (typeof window !== 'undefined') {
    if (
      window.location.protocol === 'https:' ||
      window.location.hostname.includes('trycloudflare.com') ||
      window.location.hostname.includes('loca.lt')
    ) {
      return window.location.origin;
    }
  }

  // 4. Si estamos navegando directamente con la IP de red local o un dominio distinto a localhost
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    const port = window.location.port ? `:${window.location.port}` : '';
    return `${window.location.protocol}//${window.location.hostname}${port}`;
  }

  // 5. Fallback a la IP de red local actual detectada
  return 'http://192.168.0.105:3000';
}

export function getAssetQrUrl(codActivo: string): string {
  const base = getQrBaseUrl();
  return `${base}/consulta/${encodeURIComponent(codActivo)}`;
}
