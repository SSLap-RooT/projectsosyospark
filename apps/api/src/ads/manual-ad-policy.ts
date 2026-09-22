import { HttpException } from '@nestjs/common';

export function rejectAutomaticAdPurchase(purpose: string): void {
  if (purpose === 'ad_purchase') {
    throw new HttpException(
      { code: 'MANUAL_AD_CONTACT_REQUIRED', message: 'Contact support to advertise' },
      410,
    );
  }
}
