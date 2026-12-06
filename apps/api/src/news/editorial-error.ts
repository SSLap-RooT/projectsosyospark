import { HttpException } from '@nestjs/common';

export function editorialError(code: string, status = 422) {
  return new HttpException({ code }, status);
}
