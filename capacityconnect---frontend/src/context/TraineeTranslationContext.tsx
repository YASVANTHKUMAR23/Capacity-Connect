import { createPortalTranslationContext } from './createPortalTranslationContext';

const {
  Provider: TraineeTranslationProvider,
  usePortalTranslation: useTraineeTranslation,
  Context: TraineeTranslationContext,
} = createPortalTranslationContext('trainee');

export { TraineeTranslationProvider, useTraineeTranslation, TraineeTranslationContext };
