'use client';

import { createContext, useContext } from 'react';
import type { PremiumEntitlementSummary } from '@sosyospark/contracts';

export const BenefitsContext = createContext<PremiumEntitlementSummary | undefined>(undefined);

export function useBenefits(initial: PremiumEntitlementSummary) {
  return useContext(BenefitsContext) ?? initial;
}
