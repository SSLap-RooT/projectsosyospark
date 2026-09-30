// Build sonrası bağlama: üretilen release'in derlenmiş auth runtime'ı, aynı
// release ile gelen review manifestiyle eşleşmek zorundadır. Manifest kendi
// ağacıyla tutarsızsa hata aynı deploy içinde yakalanır; aksi halde bir sonraki
// deploy'un preflight'ında geç ve anlaşılmaz biçimde ortaya çıkar.
// Kapalı tanılama sözlüğü korunur: yalnız sabit bir kod yazılır, ayrıntı sızmaz.
import fs from 'node:fs';
import { assertReviewed } from './auth-runtime-guard.mjs';
try {
  const root = fs.realpathSync(process.argv[2]);
  assertReviewed(
    root,
    JSON.parse(fs.readFileSync(root + '/infrastructure/deployment/auth-runtime-review.json')),
  );
} catch {
  process.stderr.write('AUTH_RUNTIME_UNREVIEWED\n');
  process.exitCode = 1;
}
