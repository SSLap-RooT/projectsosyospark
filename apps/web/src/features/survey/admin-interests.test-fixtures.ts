import type { Interest, InterestCategory } from '@sosyospark/contracts';

export const natureCategory: InterestCategory = {
  publicId: '10000000-0000-4000-8000-000000000001',
  slug: 'nature',
  name: 'Doğa ve Yaşam',
  description: null,
  active: true,
  position: 0,
};
export const hikingInterest: Interest = {
  publicId: '10000000-0000-4000-8000-000000000002',
  categoryPublicId: natureCategory.publicId,
  slug: 'hiking-internal',
  name: 'Doğa Yürüyüşü',
  active: true,
  position: 1,
  mandatory: false,
  usage: { surveyOptions: 0, userScores: 0, recommendationLinks: 0 },
};
export const usedInterest: Interest = {
  ...hikingInterest,
  publicId: '10000000-0000-4000-8000-000000000003',
  slug: 'cycling-internal',
  name: 'Bisiklet',
  usage: { surveyOptions: 1, userScores: 2, recommendationLinks: 3 },
};
export const surveyQuestion = {
  publicId: '10000000-0000-4000-8000-000000000004',
  slug: 'question-internal',
  version: 1,
  prompt: 'Boş zamanlarında ne yaparsın?',
  helpText: null,
  kind: 'multi_select',
  required: false,
  active: true,
  position: 0,
  options: [],
};
export const surveyOption = {
  publicId: '10000000-0000-4000-8000-000000000005',
  questionPublicId: surveyQuestion.publicId,
  label: 'Doğada vakit geçiririm',
  active: true,
  position: 0,
  weights: [
    { interestPublicId: usedInterest.publicId, interestName: usedInterest.name, weight: 3 },
  ],
};
