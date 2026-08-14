import type { RawHeaders } from './types';

/** Normaliza las claves de un mapa de cabeceras a minúsculas (RFC 9110: nombres case-insensitive). */
export function toLowerKeyedHeaders(headers: RawHeaders): RawHeaders {
  const result: RawHeaders = {};
  for (const [name, value] of Object.entries(headers)) {
    result[name.toLowerCase()] = value;
  }
  return result;
}

export function getHeader(headersLower: RawHeaders, name: string): string | undefined {
  return headersLower[name.toLowerCase()];
}

export function hasHeader(headersLower: RawHeaders, name: string): boolean {
  return Object.hasOwn(headersLower, name.toLowerCase());
}

export function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/** Devuelve el conjunto de directivas de Cache-Control en minúsculas (sin argumentos). */
export function parseCacheControlDirectives(value: string): Set<string> {
  const directives = new Set<string>();
  for (const raw of value.split(',')) {
    const directive = raw.trim().split('=')[0]?.toLowerCase();
    if (directive) directives.add(directive);
  }
  return directives;
}

export function getCacheControlMaxAge(value: string): number | undefined {
  for (const raw of value.split(',')) {
    const [key, val] = raw.trim().split('=');
    if (key?.toLowerCase() === 'max-age' && val !== undefined) {
      const parsed = Number(val.replace(/"/g, ''));
      if (!Number.isNaN(parsed)) return parsed;
    }
  }
  return undefined;
}

/** Analiza una CSP en un mapa directiva -> lista de valores (todo en minúsculas para la clave). */
export function parseCsp(value: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const rawDirective of value.split(';')) {
    const trimmed = rawDirective.trim();
    if (!trimmed) continue;
    const [name, ...values] = trimmed.split(/\s+/);
    if (!name) continue;
    directives.set(name.toLowerCase(), values);
  }
  return directives;
}

export interface ParsedCookie {
  name: string;
  attributes: Set<string>;
}

/** Analiza uno o varios Set-Cookie (unidos por `\n` por el parser de cabeceras). */
export function parseSetCookie(value: string): ParsedCookie[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const parts = line.split(';').map((p) => p.trim());
      const nameValue = parts[0] ?? '';
      const name = nameValue.split('=')[0]?.trim() ?? '';
      const attributes = new Set(
        parts.slice(1).map((attr) => attr.split('=')[0]?.trim().toLowerCase() ?? ''),
      );
      return { name, attributes };
    });
}
