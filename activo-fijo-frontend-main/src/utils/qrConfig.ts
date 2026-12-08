// Configuración centralizada de URLs para Códigos QR escaneables desde dispositivos móviles
export const PUBLIC_TUNNEL_URL: string = '';

let detectedRecommendedUrl = '';

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  fetch('/api/qr-config/', { credentials: 'include' })
    .then(res => (res.ok ? res.json() : null))
    .then(data => {
      if (data?.recommended_url && typeof data.recommended_url === 'string') {
        detectedRecommendedUrl = data.recommended_url.replace(/\/+$/, '');
      }
    })
    .catch(() => {
      // Ignorar si aún no responde el backend al iniciar
    });
}

export function getQrBaseUrl(): string {
  // 1. Variable de entorno explícita
  const envUrl = process.env.REACT_APP_QR_BASE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');

  // 2. En producción, usar siempre el dominio real de despliegue
  if (process.env.NODE_ENV === 'production' && typeof window !== 'undefined') {
    return window.location.origin;
  }

  // 3. Si PUBLIC_TUNNEL_URL fue inyectado por el túnel local activo
  if (
    PUBLIC_TUNNEL_URL &&
    PUBLIC_TUNNEL_URL.startsWith('https://') &&
    !PUBLIC_TUNNEL_URL.includes('api.trycloudflare.com')
  ) {
    return PUBLIC_TUNNEL_URL.replace(/\/+$/, '');
  }

  // 4. Si ya estamos navegando mediante HTTPS, túnel o IP de red local
  if (typeof window !== 'undefined') {
    if (
      window.location.protocol === 'https:' ||
      (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
    ) {
      return window.location.origin;
    }
  }

  // 5. URL detectada dinámicamente por el backend (/api/qr-config/: túnel activo o IP Wi-Fi de esta PC)
  if (detectedRecommendedUrl) {
    return detectedRecommendedUrl;
  }

  // 6. Fallback limpio al origen actual
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

export function getAssetQrUrl(codActivo: string): string {
  const base = getQrBaseUrl();
  return `${base}/consulta/${encodeURIComponent(codActivo)}`;
}
