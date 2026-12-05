import { pharmacyCopy } from '../../../features/pharmacies/pharmacy-copy';
import { PharmacyRoute } from '../../../features/pharmacies/pharmacy-route';

export const metadata = {
  title: pharmacyCopy.de.title,
  description: pharmacyCopy.de.description,
};

export default function Page() {
  return <PharmacyRoute locale="de" />;
}
