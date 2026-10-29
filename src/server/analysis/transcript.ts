import type { Transcript, TranscriptSegment } from "@/lib/reports/model";

// The dedicated transcription pass (gemini-3.5-transcribe) over the voice
// note. Its response carries word timings under
// candidates[].content.parts[].audioTranscription.words[] as "1.100s"
// offsets (checked against the live API). Words are grouped into readable
// segments; any timing outside the recording is dropped, not trusted.

const MAX_WORDS_PER_SEGMENT = 30;
/** A pause this long starts a new segment. */
const PAUSE_S = 1.2;
const SENTENCE_END = /[.!?؟…]["»”']?$/;

type Word = { word: string; start: number | null; end: number | null };

export function parseOffset(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(value.trim());
  if (!match) return null;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) ? seconds : null;
}

const round = (s: number) => Math.round(s * 10) / 10;

/**
 * Turns the transcription response's parts into a transcript, or null when
 * nothing intelligible was transcribed. `durationMs`: the recording's length,
 * to reject impossible offsets.
 */
export function parseTranscription(
  evidenceId: string,
  parts: Record<string, unknown>[],
  durationMs: number | null,
): Transcript | null {
  const limit = durationMs != null ? durationMs / 1000 + 0.5 : Infinity;
  const segments: TranscriptSegment[] = [];
  let anyTiming = false;

  for (const part of parts) {
    const at = part.audioTranscription as
      { text?: unknown; words?: unknown; speakerLabel?: unknown } | undefined;
    const speaker =
      typeof at?.speakerLabel === "string" ? at.speakerLabel : null;
    const rawWords = Array.isArray(at?.words) ? at.words : [];
    const words: Word[] = rawWords
      .map((w: Record<string, unknown>) => {
        const word = typeof w?.word === "string" ? w.word.trim() : "";
        let start = parseOffset(w?.startOffset);
        let end = parseOffset(w?.endOffset);
        if (start != null && start > limit) start = null;
        if (end != null && (end > limit || (start != null && end < start))) {
          end = null;
        }
        return { word, start, end };
      })
      .filter((w) => w.word.length > 0);

    if (words.length === 0) {
      const text =
        typeof at?.text === "string"
          ? at.text.trim()
          : typeof part.text === "string"
            ? part.text.trim()
            : "";
      if (text) {
        segments.push({
          startSec: null,
          endSec: null,
          speaker,
          text,
          translation: null,
          unclear: false,
        });
      }
      continue;
    }

    let current: Word[] = [];
    const flush = () => {
      if (current.length === 0) return;
      const start = current.find((w) => w.start != null)?.start ?? null;
      const end =
        [...current].reverse().find((w) => w.end != null)?.end ?? null;
      if (start != null) anyTiming = true;
      segments.push({
        startSec: start == null ? null : round(start),
        endSec:
          end == null || (start != null && end < start) ? null : round(end),
        speaker,
        text: current.map((w) => w.word).join(" "),
        translation: null,
        unclear: false,
      });
      current = [];
    };
    for (const word of words) {
      const previous = current[current.length - 1];
      if (
        previous &&
        previous.end != null &&
        word.start != null &&
        word.start - previous.end >= PAUSE_S
      ) {
        flush();
      }
      current.push(word);
      if (
        SENTENCE_END.test(word.word) ||
        current.length >= MAX_WORDS_PER_SEGMENT
      ) {
        flush();
      }
    }
    flush();
  }

  if (segments.length === 0) return null;
  return {
    evidenceId,
    source: "transcription",
    language: null,
    timing: anyTiming ? "word" : null,
    segments,
  };
}
