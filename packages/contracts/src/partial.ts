import { z } from 'zod';

/**
 * zod 4, `.partial()` davranışını değiştirdi: varsayılan değerler artık
 * **korunuyor**. zod 3'te ise isteğe bağlı hâle gelen bir alan, gövdede hiç
 * gönderilmediğinde `undefined` dönüyordu ve varsayılan hiç çalışmıyordu.
 *
 * Bu fark, PATCH/PUT şemalarında sessiz ve yıkıcı bir regresyona yol açar:
 * yalnızca tek bir alanı güncelleyen bir istek, gönderilmeyen alanların
 * varsayılan değerlerini de sonuç nesnesine ekler. Çağıran taraf bu nesneyi
 * `JSON.stringify` ile gönderdiğinde, kullanıcının dokunmadığı alanlar
 * varsayılana sıfırlanır.
 *
 * Somut örnek (düzeltme öncesi kırılan test): bir açık artırma turunda yalnızca
 * `requiredParticipationCredits` güncellendiğinde istek gövdesine
 * `paymentWindowHours: 24`, `requiredAmenitySlugs: []`, `requiredFacilities: {}`
 * ve `codeHolderBenefits: []` de ekleniyordu — yani mevcut yapılandırma
 * sıfırlanıyordu.
 *
 * Bu yardımcı zod 3 semantiğini geri getirir: varsayılan sarmalayıcısını soyar
 * ve alanı isteğe bağlı yapar, böylece varsayılan yalnızca alan gerçekten
 * gönderildiğinde (ve iç doğrulama başarısız olduğunda) devreye girmez.
 */
type StripDefault<T> = T extends z.ZodDefault<infer Inner> ? Inner : T;

/** Şema şeklini, varsayılanlarından arındırılmış ve isteğe bağlı hâle getirilmiş olarak döndürür. */
export function partialShape<T extends z.ZodRawShape>(
  shape: T,
): {
  [K in keyof T]: z.ZodOptional<StripDefault<T[K]>>;
} {
  const next: Record<string, z.ZodTypeAny> = {};

  for (const [key, field] of Object.entries(shape)) {
    let current = field as z.ZodTypeAny;
    while (current instanceof z.ZodDefault) {
      current = current.unwrap() as z.ZodTypeAny;
    }
    next[key] = current.optional();
  }

  return next as { [K in keyof T]: z.ZodOptional<StripDefault<T[K]>> };
}

/**
 * Bir nesne şemasından, zod 3'ün `.partial()` semantiğiyle güncelleme şeması
 * üretir. `.strict()` / `.extend()` / `.refine()` zincirleri çağıran tarafta
 * normal biçimde kullanılabilir.
 *
 * Dönüş tipi, girdi şemasının somut alan tipini (`S`) korur; aksi hâlde
 * `z.ZodObject<z.ZodRawShape>` ile daraltılır ve sonraki `.superRefine`
 * geri çağrısındaki alanlar `{}` olarak çıkar.
 */
export function partialObject<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  return z.object(partialShape<S>(schema.shape));
}
