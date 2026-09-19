import styles from './legal.module.css';

// Platform operator details only. User-created organization profiles are not seller evidence.
const businessFields: { label: string; value: string; href?: string }[] = [
  { label: 'Ticaret unvanı / işletmeci', value: 'Samet Lap' },
  {
    label: 'Merkez / tebligat adresi',
    value: 'Şeyhcui Mahallesi Kanuni Caddesi No: 11, Amasya',
  },
  { label: 'Vergi dairesi', value: 'Amasya Vergi Dairesi' },
  { label: 'Vergi kimlik numarası (VKN)', value: '6080227067' },
  { label: 'Telefon', value: '+90 540 267 35 27', href: 'tel:+905402673527' },
  {
    label: 'E-posta',
    value: 'destek@sosyospark.com',
    href: 'mailto:destek@sosyospark.com',
  },
  {
    label: 'Başvuru kanalları',
    value: 'destek@sosyospark.com',
  },
];

export function BusinessDetails() {
  return (
    <dl className={styles.fields}>
      {businessFields.map(({ label, value, href }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{href ? <a href={href}>{value}</a> : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LegalDraftNotice() {
  return (
    <p className={styles.pending}>
      <strong>Bu metin mevcut platform işleyişini açıklar.</strong>
    </p>
  );
}
