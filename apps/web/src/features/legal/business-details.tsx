import styles from './legal.module.css';

// Platform operator details only. User-created organization profiles are not seller evidence.
const businessFields = [
  ['Ticaret unvanı / işletmeci', 'Doğrulanmış satıcı ve veri sorumlusu unvanı'],
  ['Merkez / tebligat adresi', 'Açık işletme adresi'],
  ['Vergi dairesi ve vergi numarası', 'Doğrulanmış vergi bilgileri'],
  ['MERSİS / ticaret sicili', 'Uygulanabilir kayıt bilgileri'],
  ['İletişim', 'Destek e-posta adresi ve telefon numarası'],
  ['Başvuru kanalları', 'İptal, iade ve KVKK başvurusu adresi; varsa KEP adresi'],
] as const;

export function BusinessDetails() {
  return (
    <dl className={styles.fields}>
      {businessFields.map(([label, pending]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>TODO: {pending} işletmeci tarafından doldurulacak.</dd>
        </div>
      ))}
    </dl>
  );
}

export function LegalDraftNotice() {
  return (
    <p className={styles.pending}>
      <strong>Taslak — hukuki inceleme ve işletme bilgileri bekleniyor.</strong> Bu metin mevcut
      platform işleyişini açıklar. TODO alanları tamamlanmadan ve hukuki inceleme yapılmadan nihai
      sözleşme veya eksiksiz aydınlatma metni olarak kullanılmamalıdır. Emredici mevzuattan doğan
      haklar saklıdır.
    </p>
  );
}
