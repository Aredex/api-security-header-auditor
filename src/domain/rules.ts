/**
 * Reglas de dominio: funciones puras `(sample, headersLower) => Finding | null`.
 *
 * Cada regla declara su `confidence` (nivel de confianza) que se antepone
 * al mensaje del hallazgo, y su `priority` (peso de desempate dentro de la
 * misma severidad, ver `prioritizeFindings` en `engine.ts`).
 *
 * Ninguna regla certifica seguridad: el `suggestion` siempre incluye
 * supuestos/contexto ("en la mayoría de despliegues...", "si este recurso
 * necesita X, evalúa Y") en vez de una instrucción universal.
 */
import {
  getCacheControlMaxAge,
  getHeader,
  hasHeader,
  parseCacheControlDirectives,
  parseCsp,
  parseSetCookie,
} from './header-utils';
import type { Confidence, Finding, HttpResponseSample, SecurityRule, Severity } from './types';

function withConfidence(confidence: Confidence, message: string): string {
  return `[Confianza: ${confidence}] ${message}`;
}

function makeRule(
  id: string,
  priority: number,
  confidence: Confidence,
  evaluate: SecurityRule['evaluate'],
): SecurityRule {
  return { id, priority, confidence, evaluate };
}

function isSensitive(sample: HttpResponseSample): boolean {
  return (
    sample.resourceContext.sensitivity === 'confidential' ||
    sample.resourceContext.sensitivity === 'restricted' ||
    sample.resourceContext.resourceType === 'auth-endpoint' ||
    sample.resourceContext.resourceType === 'user-pii'
  );
}

function isRenderable(sample: HttpResponseSample): boolean {
  return sample.resourceContext.resourceType === 'html-page';
}

function finding(
  ruleId: string,
  severity: Severity,
  message: string,
  evidencePath: string | undefined,
  suggestion: string,
): Finding {
  const result: Finding = { ruleId, severity, message, suggestion };
  if (evidencePath !== undefined) result.evidencePath = evidencePath;
  return result;
}

// ---------------------------------------------------------------------------
// R2: cabeceras que dependen del tipo de recurso y su sensibilidad.
// ---------------------------------------------------------------------------

export const ruleMissingCsp = makeRule('missing-csp', 90, 'alta', (sample, h) => {
  if (!isRenderable(sample)) return null;
  if (hasHeader(h, 'content-security-policy')) return null;
  const severity: Severity = isSensitive(sample) ? 'critical' : 'warning';
  return finding(
    'missing-csp',
    severity,
    withConfidence(
      'alta',
      'No se encontró la cabecera Content-Security-Policy en un recurso declarado como página HTML.',
    ),
    'headers.content-security-policy',
    'Si este recurso renderiza HTML, añade una CSP explícita: ' +
      "Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'self'. " +
      'Ajusta script-src/style-src a lo que tu aplicación realmente necesita; no copies este ejemplo sin revisarlo.',
  );
});

export const ruleUnsafeCsp = makeRule('csp-unsafe-directives', 40, 'media', (_sample, h) => {
  const csp = getHeader(h, 'content-security-policy');
  if (!csp) return null;
  const directives = parseCsp(csp);
  const risky = ['unsafe-inline', 'unsafe-eval'];
  const offendingDirectives: string[] = [];
  for (const directiveName of ['script-src', 'default-src']) {
    const values = directives.get(directiveName);
    if (values?.some((v) => risky.includes(v))) offendingDirectives.push(directiveName);
  }
  if (offendingDirectives.length === 0) return null;
  return finding(
    'csp-unsafe-directives',
    'warning',
    withConfidence(
      'media',
      `La CSP permite 'unsafe-inline' o 'unsafe-eval' en ${offendingDirectives.join(', ')}. ` +
        'Esto puede ser una necesidad real del framework usado; no siempre es un error.',
    ),
    'headers.content-security-policy',
    'Si puedes, sustituye unsafe-inline por nonces/hashes por petición y evita unsafe-eval. ' +
      'Si tu framework lo requiere en build time, documenta por qué y limita el alcance a esa directiva.',
  );
});

export const ruleMissingXcto = makeRule(
  'missing-x-content-type-options',
  30,
  'alta',
  (_sample, h) => {
    if (hasHeader(h, 'x-content-type-options')) return null;
    return finding(
      'missing-x-content-type-options',
      'warning',
      withConfidence('alta', 'Falta la cabecera X-Content-Type-Options.'),
      'headers.x-content-type-options',
      'Añade X-Content-Type-Options: nosniff para evitar que el navegador reinterprete el tipo MIME declarado.',
    );
  },
);

export const ruleClickjacking = makeRule('missing-frame-protection', 85, 'alta', (sample, h) => {
  if (!isRenderable(sample)) return null;
  if (sample.resourceContext.requiresFraming) return null;
  const hasXfo = hasHeader(h, 'x-frame-options');
  const csp = getHeader(h, 'content-security-policy');
  const hasFrameAncestors = csp ? parseCsp(csp).has('frame-ancestors') : false;
  if (hasXfo || hasFrameAncestors) return null;
  return finding(
    'missing-frame-protection',
    'error',
    withConfidence(
      'alta',
      'No hay X-Frame-Options ni CSP frame-ancestors: la página podría incrustarse en un iframe de otro origen (clickjacking).',
    ),
    'headers.x-frame-options',
    "Añade X-Frame-Options: DENY o, preferible, Content-Security-Policy: frame-ancestors 'none'. " +
      'Si necesitas embeberla en otro sitio propio, declara los orígenes exactos en frame-ancestors.',
  );
});

export const ruleXfoCspConflict = makeRule('xfo-csp-conflict', 95, 'alta', (_sample, h) => {
  const xfo = getHeader(h, 'x-frame-options')?.trim().toUpperCase();
  const csp = getHeader(h, 'content-security-policy');
  if (!xfo || !csp) return null;
  const directives = parseCsp(csp);
  const frameAncestors = directives.get('frame-ancestors');
  if (!frameAncestors) return null;
  const cspAllowsNone = frameAncestors.length === 1 && frameAncestors[0] === "'none'";
  const cspAllowsSelf = frameAncestors.includes("'self'");
  const xfoDeny = xfo === 'DENY';
  const xfoSameorigin = xfo === 'SAMEORIGIN';
  const contradictory =
    (xfoDeny && !cspAllowsNone) || (xfoSameorigin && !cspAllowsSelf && !cspAllowsNone);
  if (!contradictory) return null;
  return finding(
    'xfo-csp-conflict',
    'critical',
    withConfidence(
      'alta',
      `X-Frame-Options (${xfo}) y CSP frame-ancestors (${frameAncestors.join(' ')}) son contradictorios. ` +
        'Los navegadores modernos priorizan frame-ancestors, así que X-Frame-Options puede no cumplirse.',
    ),
    'headers.content-security-policy',
    'Unifica el criterio en frame-ancestors (CSP) y deja X-Frame-Options solo como respaldo para navegadores muy antiguos, ' +
      'con el mismo alcance que frame-ancestors.',
  );
});

export const ruleMissingHsts = makeRule('missing-hsts', 25, 'media', (sample, h) => {
  if (hasHeader(h, 'strict-transport-security')) return null;
  if (
    sample.resourceContext.resourceType === 'static-asset' &&
    sample.resourceContext.sensitivity === 'public'
  ) {
    return null;
  }
  return finding(
    'missing-hsts',
    'warning',
    withConfidence(
      'media',
      'No hay Strict-Transport-Security. No podemos confirmar desde las cabeceras si este recurso siempre se sirve por HTTPS.',
    ),
    'headers.strict-transport-security',
    'Si este recurso se sirve exclusivamente por HTTPS, añade Strict-Transport-Security: max-age=31536000; includeSubDomains. ' +
      'No la actives si todavía sirves también por HTTP sin redirección, o bloquearás a esos visitantes.',
  );
});

// ---------------------------------------------------------------------------
// Cache de contenido sensible / contradicciones (riesgo priorizado del brief)
// ---------------------------------------------------------------------------

export const ruleCacheSensitiveContent = makeRule(
  'cache-sensitive-content',
  100,
  'alta',
  (sample, h) => {
    if (!isSensitive(sample)) return null;
    const cacheControl = getHeader(h, 'cache-control');
    if (!cacheControl) {
      return finding(
        'cache-sensitive-content',
        'critical',
        withConfidence(
          'alta',
          'Recurso declarado como sensible sin Cache-Control: intermediarios (proxies, CDN, navegador) podrían almacenarlo.',
        ),
        'headers.cache-control',
        'Añade Cache-Control: no-store para respuestas que contienen datos confidenciales o de autenticación.',
      );
    }
    const directives = parseCacheControlDirectives(cacheControl);
    if (directives.has('no-store')) return null;
    if (directives.has('public')) {
      return finding(
        'cache-sensitive-content',
        'critical',
        withConfidence(
          'alta',
          `Cache-Control declara "public" en un recurso marcado como ${sample.resourceContext.sensitivity}: se permite cachear en proxies compartidos.`,
        ),
        'headers.cache-control',
        'Sustituye por Cache-Control: no-store (o al menos private, no-cache) para contenido confidencial/restringido.',
      );
    }
    if (!directives.has('no-cache') && !directives.has('private')) {
      return finding(
        'cache-sensitive-content',
        'error',
        withConfidence(
          'media',
          'Cache-Control no incluye no-store/private/no-cache en un recurso sensible; el comportamiento de caché por defecto puede variar entre intermediarios.',
        ),
        'headers.cache-control',
        'Para máxima certeza en contenido sensible, usa Cache-Control: no-store. Úsalo con criterio: algunos flujos legítimos sí necesitan cachear con private.',
      );
    }
    return null;
  },
);

export const ruleCacheContradiction = makeRule(
  'cache-control-contradiction',
  70,
  'alta',
  (_sample, h) => {
    const cacheControl = getHeader(h, 'cache-control');
    if (!cacheControl) return null;
    const directives = parseCacheControlDirectives(cacheControl);
    if (directives.has('no-store') && directives.has('public')) {
      return finding(
        'cache-control-contradiction',
        'error',
        withConfidence(
          'alta',
          'Cache-Control combina "no-store" y "public" en el mismo valor: son directivas contradictorias y el comportamiento entre intermediarios no está garantizado.',
        ),
        'headers.cache-control',
        'Elige una intención: no-store (nunca cachear) o public con max-age (cachear en proxies compartidos), no ambas a la vez.',
      );
    }
    const maxAge = getCacheControlMaxAge(cacheControl);
    if (
      directives.has('no-cache') === false &&
      directives.has('no-store') === false &&
      maxAge === 0 &&
      directives.has('public')
    ) {
      return finding(
        'cache-control-contradiction',
        'info',
        withConfidence(
          'baja',
          'Cache-Control: public con max-age=0 es válido pero inusual; confírmalo si no fue intencional.',
        ),
        'headers.cache-control',
        'Si la intención es no cachear, usa no-store; max-age=0 con public sigue permitiendo revalidación en proxies.',
      );
    }
    return null;
  },
);

// ---------------------------------------------------------------------------
// Otras cabeceras base
// ---------------------------------------------------------------------------

export const ruleInsecureCookie = makeRule('cookie-insecure-flags', 80, 'alta', (sample, h) => {
  const setCookie = getHeader(h, 'set-cookie');
  if (!setCookie) return null;
  const cookies = parseSetCookie(setCookie);
  const missingFlags = cookies.filter((c) => {
    const hasSecure = c.attributes.has('secure');
    const hasHttpOnly = c.attributes.has('httponly');
    const hasSameSite = [...c.attributes].some((a) => a.startsWith('samesite'));
    return !hasSecure || !hasHttpOnly || !hasSameSite;
  });
  if (missingFlags.length === 0) return null;
  const names = missingFlags.map((c) => c.name || '(sin nombre)').join(', ');
  const severity: Severity =
    isSensitive(sample) || sample.resourceContext.isAuthenticated ? 'critical' : 'error';
  return finding(
    'cookie-insecure-flags',
    severity,
    withConfidence(
      'alta',
      `Set-Cookie sin Secure/HttpOnly/SameSite completos para: ${names}. Verificable directamente en el valor de la cabecera.`,
    ),
    'headers.set-cookie',
    'Añade Secure; HttpOnly; SameSite=Lax (o Strict si no necesitas navegación cruzada) a cada cookie de sesión o autenticación. ' +
      'Si es una cookie no sensible de solo lectura para JS, HttpOnly puede no aplicar; evalúa caso por caso.',
  );
});

export const ruleCorsWildcardCredentials = makeRule(
  'cors-wildcard-credentials',
  98,
  'alta',
  (_sample, h) => {
    const origin = getHeader(h, 'access-control-allow-origin');
    const credentials = getHeader(h, 'access-control-allow-credentials');
    if (origin?.trim() !== '*' || credentials?.trim().toLowerCase() !== 'true') return null;
    return finding(
      'cors-wildcard-credentials',
      'critical',
      withConfidence(
        'alta',
        'Access-Control-Allow-Origin: * combinado con Access-Control-Allow-Credentials: true. Los navegadores rechazan esta combinación, ' +
          'pero indica una configuración CORS mal entendida que suele esconder un origen reflejado sin validar.',
      ),
      'headers.access-control-allow-origin',
      'Sustituye el comodín por una lista explícita de orígenes permitidos, reflejada dinámicamente solo tras validarla contra un allowlist real.',
    );
  },
);

export const ruleMissingReferrerPolicy = makeRule(
  'missing-referrer-policy',
  15,
  'media',
  (_sample, h) => {
    if (hasHeader(h, 'referrer-policy')) return null;
    return finding(
      'missing-referrer-policy',
      'info',
      withConfidence(
        'media',
        'Falta Referrer-Policy; el comportamiento por defecto del navegador puede filtrar la URL completa a terceros enlazados.',
      ),
      'headers.referrer-policy',
      'Añade Referrer-Policy: strict-origin-when-cross-origin como valor razonable por defecto para la mayoría de sitios.',
    );
  },
);

export const ruleMissingPermissionsPolicy = makeRule(
  'missing-permissions-policy',
  10,
  'baja',
  (sample, h) => {
    if (!isRenderable(sample)) return null;
    if (hasHeader(h, 'permissions-policy')) return null;
    return finding(
      'missing-permissions-policy',
      'info',
      withConfidence(
        'baja',
        'No hay Permissions-Policy. Es una mejora defensiva, no una vulnerabilidad por sí sola; su necesidad depende de qué APIs del navegador use la página.',
      ),
      'headers.permissions-policy',
      'Si esta página no necesita cámara/micrófono/geolocalización, considera Permissions-Policy: camera=(), microphone=(), geolocation=().',
    );
  },
);

export const ruleServerDisclosure = makeRule(
  'server-info-disclosure',
  20,
  'media',
  (_sample, h) => {
    const server = getHeader(h, 'server');
    const poweredBy = getHeader(h, 'x-powered-by');
    const offenders: string[] = [];
    if (server && /[0-9]/.test(server)) offenders.push(`Server: ${server}`);
    if (poweredBy) offenders.push(`X-Powered-By: ${poweredBy}`);
    if (offenders.length === 0) return null;
    return finding(
      'server-info-disclosure',
      'warning',
      withConfidence(
        'media',
        `Cabeceras que revelan tecnología/versión de servidor: ${offenders.join('; ')}. Riesgo bajo por sí solo, pero facilita apuntar exploits conocidos.`,
      ),
      'headers.server',
      'Elimina o genera la cabecera Server/X-Powered-By sin número de versión si tu plataforma lo permite.',
    );
  },
);

/** Todas las reglas P0 del motor determinista, en el orden en que se declaran (no el de prioridad). */
export const ALL_RULES: SecurityRule[] = [
  ruleMissingCsp,
  ruleUnsafeCsp,
  ruleMissingXcto,
  ruleClickjacking,
  ruleXfoCspConflict,
  ruleMissingHsts,
  ruleCacheSensitiveContent,
  ruleCacheContradiction,
  ruleInsecureCookie,
  ruleCorsWildcardCredentials,
  ruleMissingReferrerPolicy,
  ruleMissingPermissionsPolicy,
  ruleServerDisclosure,
];

export function listRules(): SecurityRule[] {
  return ALL_RULES;
}

/** Peso de prioridad por regla, usado por `prioritizeFindings` para desempatar dentro de una severidad. */
export const RULE_PRIORITY: Record<string, number> = Object.fromEntries(
  ALL_RULES.map((rule) => [rule.id, rule.priority]),
);
