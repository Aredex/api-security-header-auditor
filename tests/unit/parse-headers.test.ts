import { describe, expect, it } from 'vitest';
import { parseRawHttpResponse } from '../../src/domain/parse-headers';
import { AuditError } from '../../src/domain/types';
import { LIMITS } from '../../src/domain/limits';

describe('parseRawHttpResponse', () => {
  it('extrae la línea de estado y las cabeceras (P29-R1: analizar cabeceras pegadas)', () => {
    const result = parseRawHttpResponse('HTTP/1.1 200 OK\nContent-Type: text/html\nX-Test: valor');
    expect(result.statusCode).toBe(200);
    expect(result.headers['Content-Type']).toBe('text/html');
    expect(result.headers['X-Test']).toBe('valor');
  });

  it('funciona sin línea de estado', () => {
    const result = parseRawHttpResponse('Content-Type: application/json');
    expect(result.statusCode).toBeUndefined();
    expect(result.headers['Content-Type']).toBe('application/json');
  });

  it('combina cabeceras repetidas con coma, excepto Set-Cookie', () => {
    const result = parseRawHttpResponse(
      'Vary: Accept\nVary: Origin\nSet-Cookie: a=1\nSet-Cookie: b=2',
    );
    expect(result.headers.Vary).toBe('Accept, Origin');
    expect(result.headers['Set-Cookie']).toBe('a=1\nb=2');
  });

  it('lanza INPUT_INVALID en una línea sin separador ":"', () => {
    expect(() => parseRawHttpResponse('HTTP/1.1 200 OK\nesto no es una cabecera valida')).toThrow(
      AuditError,
    );
    try {
      parseRawHttpResponse('HTTP/1.1 200 OK\nesto no es una cabecera valida');
      throw new Error('no debería llegar aquí');
    } catch (err) {
      expect(err).toBeInstanceOf(AuditError);
      expect((err as AuditError).code).toBe('INPUT_INVALID');
      expect((err as AuditError).details[0]?.path).toContain('line[2]');
    }
  });

  it('lanza LIMIT_EXCEEDED si el texto supera el máximo de caracteres', () => {
    const huge = 'X-Test: ' + 'a'.repeat(LIMITS.MAX_RAW_TEXT_LENGTH + 1);
    expect(() => parseRawHttpResponse(huge)).toThrowError(AuditError);
    try {
      parseRawHttpResponse(huge);
    } catch (err) {
      expect((err as AuditError).code).toBe('LIMIT_EXCEEDED');
    }
  });

  it('acepta un valor de cabecera exactamente en el límite (boundary)', () => {
    const value = 'a'.repeat(LIMITS.MAX_HEADER_VALUE_LENGTH);
    const result = parseRawHttpResponse(`X-Boundary: ${value}`);
    expect(result.headers['X-Boundary']).toHaveLength(LIMITS.MAX_HEADER_VALUE_LENGTH);
  });

  it('lanza LIMIT_EXCEEDED un carácter por encima del límite de valor', () => {
    const value = 'a'.repeat(LIMITS.MAX_HEADER_VALUE_LENGTH + 1);
    expect(() => parseRawHttpResponse(`X-Boundary: ${value}`)).toThrowError(AuditError);
  });

  it('lanza LIMIT_EXCEEDED al superar el máximo de cabeceras distintas', () => {
    const lines = Array.from({ length: LIMITS.MAX_HEADERS + 1 }, (_, i) => `X-Header-${i}: v`);
    expect(() => parseRawHttpResponse(lines.join('\n'))).toThrowError(AuditError);
  });

  it('no interpreta ni ejecuta contenido adversarial: lo trata como texto plano', () => {
    const result = parseRawHttpResponse("X-Note: <script>alert('xss')</script>");
    expect(result.headers['X-Note']).toBe("<script>alert('xss')</script>");
  });
});
