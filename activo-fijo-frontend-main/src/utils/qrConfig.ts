// Configuración centralizada de URLs para Códigos QR escaneables desde cualquier red (datos móviles o Wi-Fi)
export const PUBLIC_TUNNEL_URL: string = '';

let detectedTunnelUrl = '';
let detectedLocalUrl = '';
let pollingActive = false;

function pollQrConfig(attemptsLeft: number) {
  if (typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
  pollingActive = true;
  fetch('/api/qr-config/', { credentials: 'include' })
    .then(res => (res.ok ? res.json() : null))
    .then(data => {
      if (data?.local_url && typeof data.local_url === 'string') {
        detectedLocalUrl = data.local_url.replace(/\/+$/, '');
      }
      if (data?.tunnel_url && typeof data.tunnel_url === 'string') {
        detectedTunnelUrl = data.tunnel_url.replace(/\/+$/, '');
        pollingActive = false;
        return;
      }
      detectedTunnelUrl = '';
      if (attemptsLeft > 1) {
        setTimeout(() => pollQrConfig(attemptsLeft - 1), 4000);
      } else {
        pollingActive = false;
      }
    })
    .catch(() => {
      if (attemptsLeft > 1) {
        setTimeout(() => pollQrConfig(attemptsLeft - 1), 4000);
      } else {
        pollingActive = false;
      }
    });
}

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  // Reintenta durante ~2 minutos al abrir mientras levanta el túnel Cloudflare en segundo plano
  pollQrConfig(30);
}

export function getQrBaseUrl(): string {
  // 1. Variable de entorno explícita
  const envUrl = process.env.REACT_APP_QR_BASE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');

  // 2. En producción real (dominio institucional), usar siempre el dominio actual
  if (process.env.NODE_ENV === 'production' && typeof window !== 'undefined') {
    return window.location.origin;
  }

  // 3. Priorizar siempre el túnel HTTPS público activo (permite escanear con datos móviles 4G/5G desde otra red)
  if (detectedTunnelUrl) {
    return detectedTunnelUrl;
  }

  if (
    PUBLIC_TUNNEL_URL &&
    PUBLIC_TUNNEL_URL.startsWith('https://') &&
    !PUBLIC_TUNNEL_URL.includes('api.trycloudflare.com')
  ) {
    return PUBLIC_TUNNEL_URL.replace(/\/+$/, '');
  }

  // Si aún no había túnel cuando cargó, disparar una consulta silenciosa para la siguiente apertura
  if (!pollingActive && typeof window !== 'undefined') {
    pollQrConfig(3);
  }

  // 4. Si ya estamos navegando mediante HTTPS, túnel o IP distinta de localhost
  if (typeof window !== 'undefined') {
    if (
      window.location.protocol === 'https:' ||
      (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
    ) {
      return window.location.origin;
    }
  }

  // 5. Fallback a la IP Wi-Fi local de esta computadora
  if (detectedLocalUrl) {
    return detectedLocalUrl;
  }

  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:3000';
}

export function getAssetQrUrl(codActivo: string): string {
  const base = getQrBaseUrl();
  return `${base}/consulta/${encodeURIComponent(codActivo)}`;
}
