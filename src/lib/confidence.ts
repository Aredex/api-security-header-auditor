import type { Confidence } from '../domain/types';

const CONFIDENCE_PREFIX = /^\[Confianza: (alta|media|baja)\]\s*/;

export interface SplitMessage {
  confidence: Confidence | null;
  text: string;
}

/** Separa el prefijo `[Confianza: x]` del cuerpo del mensaje para poder mostrarlo como insignia aparte. */
export function splitConfidence(message: string): SplitMessage {
  const match = CONFIDENCE_PREFIX.exec(message);
  if (!match?.[1]) return { confidence: null, text: message };
  return { confidence: match[1] as Confidence, text: message.slice(match[0].length) };
}
