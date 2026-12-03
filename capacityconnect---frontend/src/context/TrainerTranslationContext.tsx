import { createPortalTranslationContext } from './createPortalTranslationContext';

const {
  Provider: TrainerTranslationProvider,
  usePortalTranslation: useTrainerTranslation,
  Context: TrainerTranslationContext,
} = createPortalTranslationContext('trainer');

export { TrainerTranslationProvider, useTrainerTranslation, TrainerTranslationContext };
