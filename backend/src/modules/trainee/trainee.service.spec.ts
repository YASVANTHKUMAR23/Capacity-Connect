import { TraineeService } from './trainee.service';

describe('TraineeService onboarding diagnostic', () => {
  it('returns exactly ten four-option questions without answer-key fields', async () => {
    const questions = Array.from({ length: 10 }, (_, questionIndex) => ({
      id: `question-${questionIndex}`,
      prompt: `Question ${questionIndex + 1}`,
      topic: 'IMD & Observations',
      sequenceNumber: questionIndex + 1,
      options: Array.from({ length: 4 }, (_, optionIndex) => ({
        id: `question-${questionIndex}-option-${optionIndex}`,
        indexNum: optionIndex,
        text: `Option ${optionIndex + 1}`,
        isCorrect: optionIndex === 1,
      })),
      correctAnswerText: 'secret answer',
    }));
    const prisma = {
      assessment: { findUnique: jest.fn().mockResolvedValue({ id: 'diagnostic-id', title: 'IMD Diagnostic', timeLimitMinutes: 20, questions }) },
      assessmentAttempt: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new TraineeService(prisma as any, {} as any, {} as any);

    const result = await service.getOnboardingPreassessment('trainee-user-id');

    expect(result.questions).toHaveLength(10);
    for (const question of result.questions) {
      expect(question.options).toHaveLength(4);
      expect(question.options.every((option) => 'id' in option && 'text' in option)).toBe(true);
      expect(question).not.toHaveProperty('correctAnswerText');
      expect(question.options[0]).not.toHaveProperty('isCorrect');
    }
  });
});
