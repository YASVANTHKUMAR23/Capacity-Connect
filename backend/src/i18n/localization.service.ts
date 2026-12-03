import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export type SupportedLocale = 'en' | 'hi';

export function normalizeBackendLocale(input?: string | null): SupportedLocale {
  if (!input) return 'en';
  const lower = input.trim().toLowerCase();
  if (lower === 'hi' || lower === 'hindi' || lower.startsWith('hi-')) {
    return 'hi';
  }
  return 'en';
}

@Injectable()
export class LocalizationService {
  constructor(private readonly prisma: PrismaService) {}

  async localize<T extends Record<string, any> & { id: string }>(
    rows: T[],
    entityType: string,
    fields: string[],
    locale: SupportedLocale,
  ): Promise<Array<T & { _i18n: { locale: SupportedLocale; fallbackFields: string[] } }>> {
    if (!rows.length) return [];
    if (locale === 'en') {
      return rows.map((row) => ({
        ...row,
        _i18n: { locale: 'en', fallbackFields: [] },
      }));
    }

    const ids = rows.map((r) => r.id).filter(Boolean);
    const translations = await (this.prisma as any).contentTranslation.findMany({
      where: {
        entityType,
        locale,
        entityId: { in: ids },
        field: { in: fields },
      },
    });

    const byEntity = new Map<string, Map<string, string>>();
    for (const tr of translations) {
      let fieldMap = byEntity.get(tr.entityId);
      if (!fieldMap) {
        fieldMap = new Map<string, string>();
        byEntity.set(tr.entityId, fieldMap);
      }
      if (tr.value) {
        fieldMap.set(tr.field, tr.value);
      }
    }

    return rows.map((row) => {
      const fieldMap = byEntity.get(row.id);
      const fallbackFields: string[] = [];
      const localized: Record<string, any> = { ...row };

      for (const field of fields) {
        const translated = fieldMap?.get(field);
        if (translated) {
          localized[field] = translated;
        } else if (row[field] !== undefined && row[field] !== null && row[field] !== '') {
          fallbackFields.push(field);
        }
      }

      localized._i18n = { locale, fallbackFields };
      return localized as T & { _i18n: { locale: SupportedLocale; fallbackFields: string[] } };
    });
  }
}
