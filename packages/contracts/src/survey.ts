import { z } from 'zod';
import { partialObject } from './partial.js';

export const surveyQuestionKindSchema = z.enum(['single_select', 'multi_select']);

export const interestCategorySchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  active: z.boolean(),
  position: z.number().int(),
});

export const interestSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  categoryPublicId: z.string().uuid(),
  active: z.boolean(),
  mandatory: z.boolean().default(false),
  position: z.number().int(),
  usage: z
    .object({
      surveyOptions: z.number().int().nonnegative(),
      userScores: z.number().int().nonnegative(),
      recommendationLinks: z.number().int().nonnegative(),
    })
    .optional(),
});

export const surveyOptionSchema = z.object({
  publicId: z.string().uuid(),
  label: z.string(),
  position: z.number().int(),
});

export const surveyQuestionSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  version: z.number().int(),
  prompt: z.string(),
  helpText: z.string().nullable(),
  kind: surveyQuestionKindSchema,
  required: z.boolean(),
  position: z.number().int(),
  options: z.array(surveyOptionSchema),
});

export const surveyQuestionsResponseSchema = z.object({
  questions: z.array(surveyQuestionSchema),
  completed: z.boolean(),
});

export const submitSurveyAnswersRequestSchema = z
  .object({
    answers: z
      .array(
        z.object({
          questionPublicId: z.string().uuid(),
          optionPublicIds: z.array(z.string().uuid()).min(1).max(12),
        }),
      )
      .max(20),
  })
  .strict();

export const userInterestScoreSchema = z.object({
  slug: z.string(),
  name: z.string(),
  score: z.number().min(-1).max(1),
});

export const surveySubmitResponseSchema = z.object({
  completed: z.literal(true),
  scores: z.array(userInterestScoreSchema),
});

export const interestScoresResponseSchema = z.object({
  scores: z.array(userInterestScoreSchema),
});

export const memberInterestSchema = z.object({
  publicId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  categoryPublicId: z.string().uuid(),
  categoryName: z.string(),
  selected: z.boolean(),
  mandatory: z.boolean().default(false),
  groupAdminOnly: z.boolean().optional(),
});

export const memberInterestsResponseSchema = z.object({
  interests: z.array(memberInterestSchema),
});

export const updateMemberInterestsRequestSchema = z
  .object({
    interestPublicIds: z.array(z.string().uuid()).max(1012),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.interestPublicIds).size !== value.interestPublicIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['interestPublicIds'],
        message: 'DUPLICATE_INTEREST',
      });
    }
  });

export const adminInterestCategoryRequestSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).nullable().optional(),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const adminInterestRequestSchema = z
  .object({
    categoryPublicId: z.string().uuid(),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    name: z.string().trim().min(2).max(120),
    active: z.boolean().optional(),
    mandatory: z.boolean().optional(),
    position: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const adminInterestPatchRequestSchema = partialObject(
  adminInterestRequestSchema.pick({ name: true, active: true, position: true, mandatory: true }),
).strict();

export const adminSurveyQuestionRequestSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    prompt: z.string().trim().min(8).max(240),
    helpText: z.string().trim().max(500).nullable().optional(),
    kind: surveyQuestionKindSchema.optional(),
    required: z.boolean().optional(),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const adminSurveyQuestionPatchRequestSchema = partialObject(
  adminSurveyQuestionRequestSchema.omit({ slug: true }),
).strict();

export const adminSurveyOptionRequestSchema = z
  .object({
    questionPublicId: z.string().uuid(),
    label: z.string().trim().min(2).max(120),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const adminSurveyOptionPatchRequestSchema = partialObject(
  adminSurveyOptionRequestSchema.omit({ questionPublicId: true }),
).strict();

export const adminSurveyOptionWeightSchema = z.object({
  interestPublicId: z.string().uuid(),
  weight: z.number().int().min(1).max(5),
});

export const adminSurveyOptionWeightsRequestSchema = z
  .object({
    weights: z.array(adminSurveyOptionWeightSchema).max(20),
  })
  .strict();

export const adminInterestCategoriesResponseSchema = z.object({
  categories: z.array(interestCategorySchema),
});
export const adminInterestsResponseSchema = z.object({
  interests: z.array(interestSchema),
});
export const adminSurveyQuestionsResponseSchema = z.object({
  questions: z.array(
    surveyQuestionSchema.extend({
      active: z.boolean(),
    }),
  ),
});
export const adminSurveyOptionSchema = surveyOptionSchema.extend({
  questionPublicId: z.string().uuid(),
  active: z.boolean(),
  weights: z.array(
    z.object({
      interestPublicId: z.string().uuid(),
      interestName: z.string(),
      weight: z.number().int().min(1).max(5),
    }),
  ),
});
export const adminSurveyOptionsResponseSchema = z.object({
  options: z.array(adminSurveyOptionSchema),
});

export type SurveyQuestionKind = z.infer<typeof surveyQuestionKindSchema>;
export type SurveyQuestion = z.infer<typeof surveyQuestionSchema>;
export type SubmitSurveyAnswersRequest = z.infer<typeof submitSurveyAnswersRequestSchema>;
export type UserInterestScore = z.infer<typeof userInterestScoreSchema>;
export type MemberInterest = z.infer<typeof memberInterestSchema>;
export type UpdateMemberInterestsRequest = z.infer<typeof updateMemberInterestsRequestSchema>;
export type InterestCategory = z.infer<typeof interestCategorySchema>;
export type Interest = z.infer<typeof interestSchema>;
export type AdminInterestCategoryRequest = z.infer<typeof adminInterestCategoryRequestSchema>;
export type AdminInterestRequest = z.infer<typeof adminInterestRequestSchema>;
export type AdminInterestPatchRequest = z.infer<typeof adminInterestPatchRequestSchema>;
export type AdminSurveyQuestionRequest = z.infer<typeof adminSurveyQuestionRequestSchema>;
export type AdminSurveyQuestionPatchRequest = z.infer<typeof adminSurveyQuestionPatchRequestSchema>;
export type AdminSurveyOptionRequest = z.infer<typeof adminSurveyOptionRequestSchema>;
export type AdminSurveyOptionPatchRequest = z.infer<typeof adminSurveyOptionPatchRequestSchema>;
export type AdminSurveyOptionWeightsRequest = z.infer<typeof adminSurveyOptionWeightsRequestSchema>;
