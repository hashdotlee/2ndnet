export function safeParseAiJson(raw: string): unknown {
  const cleaned = raw.replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  let candidate = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;

  try {
    return JSON.parse(candidate);
  } catch {
    // Sanitize malformed \uXXXX escapes and stray backslashes before retrying
    candidate = candidate
      .replace(/\\u(?![0-9a-fA-F]{4})/g, 'u')
      .replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
    return JSON.parse(candidate);
  }
}
