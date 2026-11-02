import { headers } from 'next/headers';

/**
 * Inline JSON-LD block. Escapes the one sequence that can break out of a script
 * tag.
 *
 * The CSP nonce comes from middleware via the request header. Structured data is
 * not executed code, but a policy that blocks scripts without a nonce would still
 * drop the block, and that would be an SEO regression with no security upside.
 */
export async function JsonLd({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: json }} />
  );
}
