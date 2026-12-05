import { pharmacyCopy } from '../../features/pharmacies/pharmacy-copy';
import { PharmacyRoute } from '../../features/pharmacies/pharmacy-route';

export const metadata = {
  title: pharmacyCopy.tr.title,
  description: pharmacyCopy.tr.description,
};

export default function Page() {
  return <PharmacyRoute locale="tr" />;
}
