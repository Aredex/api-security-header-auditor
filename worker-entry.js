/**
 * Worker de entrada para Cloudflare Workers + assets estáticos.
 *
 * Este proyecto no expone ningún endpoint mutable ni de servidor propio
 * (ver 05-arquitectura-tecnica.md: aplicación 100% estática). El único rol
 * de este `fetch` es servir los assets construidos (`dist/`) e inyectar las
 * cabeceras de seguridad base en cada respuesta, ya que la convención
 * `_headers` de Cloudflare Pages no se aplica a un despliegue de Worker.
 *
 * No hay rate limit ni body limit aquí porque no hay ninguna acción
 * mutable ni de escritura expuesta: todo el análisis ocurre en el
 * navegador del visitante. El adaptador remoto opcional descrito en
 * `src/adapter/optional-adapter.ts` permanece desactivado por defecto
 * (kill switch) y este Worker no lo invoca.
 */

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
