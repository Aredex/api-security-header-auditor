import { AuditError } from './types';
import { LIMITS } from './limits';
import type { RawHeaders } from './types';

const STATUS_LINE_PATTERN = /^HTTP\/\d(?:\.\d)?\s+(\d{3})(?:\s+.*)?$/i;
const HEADER_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

export interface ParsedRawResponse {
  statusCode: number | undefined;
  headers: RawHeaders;
}

/**
 * Convierte el texto crudo pegado por el visitante (una respuesta HTTP
 * ficticia, con o sin línea de estado) en cabeceras estructuradas.
 *
 * Nunca ejecuta ni interpreta el contenido pegado: solo lo trocea por
 * líneas y separa `nombre: valor`. Cabeceras repetidas se combinan con
 * `, ` como indica RFC 9110 §5.3 para la mayoría de cabeceras (con la
 * excepción documentada de Set-Cookie, que se conserva como líneas
 * independientes unidas por `\n` para no romper su semántica).
 */
export function parseRawHttpResponse(rawText: string): ParsedRawResponse {
  if (rawText.length > LIMITS.MAX_RAW_TEXT_LENGTH) {
    throw new AuditError(
      'LIMIT_EXCEEDED',
      `El texto pegado supera el límite de ${LIMITS.MAX_RAW_TEXT_LENGTH} caracteres.`,
      [{ path: 'payload.raw', reason: 'max_length_exceeded' }],
    );
  }

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  if (lines.length > LIMITS.MAX_RAW_LINES) {
    throw new AuditError(
      'LIMIT_EXCEEDED',
      `El texto pegado supera el límite de ${LIMITS.MAX_RAW_LINES} líneas.`,
      [{ path: 'payload.raw', reason: 'max_lines_exceeded' }],
    );
  }

  let statusCode: number | undefined;
  const headers: RawHeaders = {};
  let headerCount = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (line.trim() === '') continue;

    if (i === 0) {
      const statusMatch = STATUS_LINE_PATTERN.exec(line.trim());
      if (statusMatch?.[1]) {
        statusCode = Number(statusMatch[1]);
        continue;
      }
    }

    const separatorIndex = line.indexOf(':');
    if (separatorIndex <= 0) {
      throw new AuditError(
        'INPUT_INVALID',
        `La línea ${i + 1} no tiene el formato "Nombre-Cabecera: valor".`,
        [{ path: `payload.raw.line[${i + 1}]`, reason: 'missing_colon_separator' }],
      );
    }

    const name = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();

    if (!HEADER_NAME_PATTERN.test(name)) {
      throw new AuditError(
        'INPUT_INVALID',
        `La línea ${i + 1} tiene un nombre de cabecera inválido.`,
        [{ path: `payload.raw.line[${i + 1}]`, reason: 'invalid_header_name' }],
      );
    }

    if (name.length > LIMITS.MAX_HEADER_NAME_LENGTH) {
      throw new AuditError(
        'LIMIT_EXCEEDED',
        `El nombre de cabecera en la línea ${i + 1} supera ${LIMITS.MAX_HEADER_NAME_LENGTH} caracteres.`,
        [{ path: `payload.raw.line[${i + 1}]`, reason: 'header_name_too_long' }],
      );
    }
    if (value.length > LIMITS.MAX_HEADER_VALUE_LENGTH) {
      throw new AuditError(
        'LIMIT_EXCEEDED',
        `El valor de cabecera en la línea ${i + 1} supera ${LIMITS.MAX_HEADER_VALUE_LENGTH} caracteres.`,
        [{ path: `payload.raw.line[${i + 1}]`, reason: 'header_value_too_long' }],
      );
    }

    const existing = headers[name];
    if (existing !== undefined) {
      const joiner = name.toLowerCase() === 'set-cookie' ? '\n' : ', ';
      headers[name] = `${existing}${joiner}${value}`;
    } else {
      headerCount += 1;
      if (headerCount > LIMITS.MAX_HEADERS) {
        throw new AuditError(
          'LIMIT_EXCEEDED',
          `Se superó el máximo de ${LIMITS.MAX_HEADERS} cabeceras distintas.`,
          [{ path: 'payload.headers', reason: 'max_headers_exceeded' }],
        );
      }
      headers[name] = value;
    }
  }

  return { statusCode, headers };
}
