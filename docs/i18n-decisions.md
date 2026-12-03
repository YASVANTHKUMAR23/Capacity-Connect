# i18n Architecture & Decisions

## 1. Library & Infrastructure
- **Choice**: `i18next` + `react-i18next` with lazy-loaded JSON namespaces via `import.meta.glob('./locales/**/*.json')`.
- **Provider**: `I18nProvider` mounted in `src/main.tsx` above `App` and all other providers so pre-login screens (`SignIn`, `SignUp`, `VerifyOtp`, `ForgotPassword`, `ResetPassword`) and post-login portals share the same locale state.
- **Locale Registry**: `src/i18n/supportedLocales.ts` defines `en` and `hi` with `code`, `englishName`, `nativeName`, `dir`, `numberingSystem` (`latn` default for `hi`), and `fontStack`. Adding a new language (`ta`, `te`, `bn`, `mr`) is data-only.
- **Fonts**: `Noto Sans Devanagari` added to `index.html` and `src/index.css` after `Plus Jakarta Sans`, with increased `line-height: 1.45` for Devanagari headings, buttons, and table cells.

## 2. Database & Backend Localization
- **Model**: Added `ContentTranslation` (`entityType`, `entityId`, `locale`, `field`, `value`, `status`, `translatedById`, `updatedAt`) with `@@unique([entityType, entityId, locale, field])` and `@@index([entityType, locale, entityId])`, plus `UserProfile.preferredLocale`.
- **Resolver**: `LocalizationService.localize(rows, entityType, fields, locale)` batch-loads translations in a single query (no N+1) and attaches `_i18n: { locale, fallbackFields }`.

## 3. Non-Data-Driven / Hardcoded Demo Metrics Flagged
The following hardcoded UI values were identified in the trainee portal and should be computed from real backend data or removed:
- `TraineeDashboardPage.tsx`: `"↗ 4.1% vs last 30 days"`, `"↗ 2.8% ..."`, `"9 days"`, `"↗ 3 days"`, `"↗ +38% velocity"`, fallback `'M2 · Practice exercises'`.
- `TraineeCourseCatalogPage.tsx`: `reviewsCount || 850` fallback.
- `TraineeLayout.tsx`: `"Trainee · New Delhi"` hardcoded location/role line.
