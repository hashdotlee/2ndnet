import { GoogleGenAI } from '@google/genai';
import { getServerEnv } from '@/config/env';

export function createGeminiClient() {
  const { GEMINI_API_KEY } = getServerEnv();
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY chưa được cấu hình.');
  }
  return new GoogleGenAI({ apiKey: GEMINI_API_KEY });
}
