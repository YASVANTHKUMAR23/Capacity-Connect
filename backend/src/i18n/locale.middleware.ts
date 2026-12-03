import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { normalizeBackendLocale, SupportedLocale } from './localization.service';

declare global {
  namespace Express {
    interface Request {
      locale?: SupportedLocale;
    }
  }
}

@Injectable()
export class LocaleMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const queryLang = typeof req.query?.lang === 'string' ? req.query.lang : undefined;
    const headerLang = req.headers['accept-language'];
    const raw = queryLang || (Array.isArray(headerLang) ? headerLang[0] : headerLang);
    req.locale = normalizeBackendLocale(raw);
    res.setHeader('Vary', 'Accept-Language');
    next();
  }
}
