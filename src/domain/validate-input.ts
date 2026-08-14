/**
 * Validador escrito a mano de `contracts/input.schema.json` y de la forma
 * concreta de `HttpResponseSample` (el dominio de este proyecto).
 *
 * Deliberadamente NO se usa `ajv` en runtime: `ajv.compile()` genera código
 * con `new Function(...)`, incompatible con una CSP estricta sin
 * `unsafe-eval`. `ajv` solo se usa en tests, para comprobar que este
 * validador manual no diverge del schema publicado.
 */
import { AuditError } from './types';
import { LIMITS } from './limits';
import type {
  AuditErrorDetail,
  AuditInputEnvelope,
  HttpResponseSample,
  RawHeaders,
  ResourceContext,
} from './types';

const SCENARIO_ID_PATTERN = /^[a-z0-9-]+$/;
const RESOURCE_TYPES = new Set([
  'html-page',
  'json-api',
  'static-asset',
  'auth-endpoint',
  'file-download',
  'user-pii',
]);
const SENSITIVITIES = new Set(['public', 'internal', 'confidential', 'restricted']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(details: AuditErrorDetail[]): never {
  throw new AuditError('INPUT_INVALID', 'La entrada no cumple el contrato esperado.', details);
}

/** Valida la envoltura genérica (schemaVersion/scenarioId/payload/options) contra input.schema.json. */
export function validateEnvelopeShape(data: unknown): {
  scenarioId: string;
  payload: Record<string, unknown>;
  deterministic: boolean;
} {
  const details: AuditErrorDetail[] = [];

  if (!isPlainObject(data)) {
    fail([{ path: '$', reason: 'must_be_object' }]);
  }

  const allowedTopKeys = new Set(['schemaVersion', 'scenarioId', 'payload', 'options']);
  for (const key of Object.keys(data)) {
    if (!allowedTopKeys.has(key)) details.push({ path: key, reason: 'unexpected_property' });
  }

  if (data.schemaVersion !== '1.0.0') {
    details.push({ path: 'schemaVersion', reason: 'must_equal_1.0.0' });
  }

  const scenarioId = data.scenarioId;
  if (
    typeof scenarioId !== 'string' ||
    scenarioId.length < 1 ||
    scenarioId.length > 80 ||
    !SCENARIO_ID_PATTERN.test(scenarioId)
  ) {
    details.push({ path: 'scenarioId', reason: 'must_match_pattern_1_80_lowercase_kebab' });
  }

  const payload = data.payload;
  if (!isPlainObject(payload)) {
    details.push({ path: 'payload', reason: 'must_be_object' });
  } else if (Object.keys(payload).length > 200) {
    details.push({ path: 'payload', reason: 'max_properties_200_exceeded' });
  }

  const options = data.options;
  let deterministic = true;
  if (!isPlainObject(options)) {
    details.push({ path: 'options', reason: 'must_be_object' });
  } else {
    for (const key of Object.keys(options)) {
      if (key !== 'deterministic')
        details.push({ path: `options.${key}`, reason: 'unexpected_property' });
    }
    if (typeof options.deterministic !== 'boolean') {
      details.push({ path: 'options.deterministic', reason: 'must_be_boolean' });
    } else {
      deterministic = options.deterministic;
    }
  }

  if (details.length > 0) fail(details);

  return {
    scenarioId: scenarioId as string,
    payload: payload as Record<string, unknown>,
    deterministic,
  };
}

/** Valida la forma concreta del payload: HttpResponseSample. */
export function validateHttpResponseSample(payload: Record<string, unknown>): HttpResponseSample {
  const details: AuditErrorDetail[] = [];

  const allowedKeys = new Set(['statusCode', 'headers', 'resourceContext']);
  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key))
      details.push({ path: `payload.${key}`, reason: 'unexpected_property' });
  }

  const statusCode = payload.statusCode;
  if (
    typeof statusCode !== 'number' ||
    !Number.isInteger(statusCode) ||
    statusCode < 100 ||
    statusCode > 599
  ) {
    details.push({ path: 'payload.statusCode', reason: 'must_be_integer_100_599' });
  }

  const headers = payload.headers;
  const validatedHeaders: RawHeaders = {};
  if (!isPlainObject(headers)) {
    details.push({ path: 'payload.headers', reason: 'must_be_object' });
  } else {
    const entries = Object.entries(headers);
    if (entries.length > LIMITS.MAX_HEADERS) {
      details.push({ path: 'payload.headers', reason: 'max_headers_exceeded' });
    }
    for (const [name, value] of entries) {
      if (typeof value !== 'string') {
        details.push({ path: `payload.headers.${name}`, reason: 'value_must_be_string' });
        continue;
      }
      if (
        name.length > LIMITS.MAX_HEADER_NAME_LENGTH ||
        value.length > LIMITS.MAX_HEADER_VALUE_LENGTH
      ) {
        details.push({ path: `payload.headers.${name}`, reason: 'too_long' });
        continue;
      }
      validatedHeaders[name] = value;
    }
  }

  const resourceContext = payload.resourceContext;
  let validatedContext: ResourceContext = { resourceType: 'html-page', sensitivity: 'public' };
  if (!isPlainObject(resourceContext)) {
    details.push({ path: 'payload.resourceContext', reason: 'must_be_object' });
  } else {
    const resourceType = resourceContext.resourceType;
    const sensitivity = resourceContext.sensitivity;
    if (typeof resourceType !== 'string' || !RESOURCE_TYPES.has(resourceType)) {
      details.push({
        path: 'payload.resourceContext.resourceType',
        reason: 'must_be_known_enum_value',
      });
    }
    if (typeof sensitivity !== 'string' || !SENSITIVITIES.has(sensitivity)) {
      details.push({
        path: 'payload.resourceContext.sensitivity',
        reason: 'must_be_known_enum_value',
      });
    }
    const requiresFraming = resourceContext.requiresFraming;
    if (requiresFraming !== undefined && typeof requiresFraming !== 'boolean') {
      details.push({ path: 'payload.resourceContext.requiresFraming', reason: 'must_be_boolean' });
    }
    const isAuthenticated = resourceContext.isAuthenticated;
    if (isAuthenticated !== undefined && typeof isAuthenticated !== 'boolean') {
      details.push({ path: 'payload.resourceContext.isAuthenticated', reason: 'must_be_boolean' });
    }
    if (details.length === 0) {
      validatedContext = {
        resourceType: resourceType as ResourceContext['resourceType'],
        sensitivity: sensitivity as ResourceContext['sensitivity'],
        ...(requiresFraming !== undefined ? { requiresFraming: requiresFraming as boolean } : {}),
        ...(isAuthenticated !== undefined ? { isAuthenticated: isAuthenticated as boolean } : {}),
      };
    }
  }

  if (details.length > 0) fail(details);

  return {
    statusCode: statusCode as number,
    headers: validatedHeaders,
    resourceContext: validatedContext,
  };
}

/** Valida el envelope completo y devuelve un `AuditInputEnvelope` tipado. */
export function validateAuditInput(data: unknown): AuditInputEnvelope {
  const { scenarioId, payload, deterministic } = validateEnvelopeShape(data);
  const sample = validateHttpResponseSample(payload);
  return {
    schemaVersion: '1.0.0',
    scenarioId,
    payload: sample,
    options: { deterministic },
  };
}
