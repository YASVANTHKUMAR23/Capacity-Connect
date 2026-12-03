import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

const IMD_GLOSSARY_HI: Record<string, string> = {
  Cyclone: 'चक्रवात',
  Monsoon: 'मानसून',
  Forecasting: 'पूर्वानुमान',
  Meteorology: 'मौसम विज्ञान',
  Radar: 'रडार',
  Satellite: 'उपग्रह',
  Synoptic: 'सिनॉप्टिक',
  Observational: 'प्रेक्षणात्मक',
  Thermodynamics: 'ऊष्मागतिकी',
};

@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);
  private readonly cache = new Map<string, string>();

  private hashText(text: string): string {
    return crypto.createHash('sha256').update(text).digest('hex');
  }

  async translateToHindi(text: string): Promise<{ translated: string; status: 'CACHED' | 'TRANSLATED' | 'FALLBACK' }> {
    const trimmed = (text || '').trim();
    if (!trimmed) return { translated: text, status: 'FALLBACK' };

    const key = `hi:${this.hashText(trimmed)}`;
    const cached = this.cache.get(key);
    if (cached) {
      return { translated: cached, status: 'CACHED' };
    }

    const endpoint = process.env.LIBRETRANSLATE_URL;
    if (endpoint) {
      try {
        const res = await fetch(`${endpoint.replace(/\/$/, '')}/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: trimmed, source: 'en', target: 'hi', format: 'text' }),
        });
        if (res.ok) {
          const json: any = await res.json();
          if (json?.translatedText) {
            this.cache.set(key, json.translatedText);
            return { translated: json.translatedText, status: 'TRANSLATED' };
          }
        }
      } catch (err: any) {
        this.logger.warn(`Translation provider unavailable: ${err?.message}`);
      }
    }

    // Apply IMD glossary terms if exact match exists; otherwise preserve original content safely
    if (IMD_GLOSSARY_HI[trimmed]) {
      const term = IMD_GLOSSARY_HI[trimmed];
      this.cache.set(key, term);
      return { translated: term, status: 'TRANSLATED' };
    }

    return { translated: trimmed, status: 'FALLBACK' };
  }
}
