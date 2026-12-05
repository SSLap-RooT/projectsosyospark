import { pharmacyCopy } from '../../../features/pharmacies/pharmacy-copy';
import { PharmacyRoute } from '../../../features/pharmacies/pharmacy-route';

export const metadata = {
  title: pharmacyCopy.en.title,
  description: pharmacyCopy.en.description,
};

export default function Page() {
  return <PharmacyRoute locale="en" />;
}
