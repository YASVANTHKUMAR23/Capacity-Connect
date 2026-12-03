import { createPortalTranslationContext } from './createPortalTranslationContext';

const {
  Provider: AdminTranslationProvider,
  usePortalTranslation: useAdminTranslation,
  Context: AdminTranslationContext,
} = createPortalTranslationContext('admin');

export { AdminTranslationProvider, useAdminTranslation, AdminTranslationContext };
