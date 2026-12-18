import { Link, useSearchParams } from 'react-router-dom';
import { Calculator, Pencil, Scale } from 'lucide-react';
import { PageHeader, Tabs } from '../components/ui.jsx';
import Simulation from './Simulation.jsx';
import Calcul from './Calcul.jsx';

const ONGLETS = [
  { value: 'simulation', label: 'Simulation', icon: Calculator },
  { value: 'calcul', label: 'Calcul', icon: Scale },
];

export default function Outils() {
  const [searchParams, setSearchParams] = useSearchParams();
  const onglet = searchParams.get('onglet') === 'calcul' ? 'calcul' : 'simulation';

  const changerOnglet = (valeur) => {
    setSearchParams({ onglet: valeur }, { replace: true });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Boîte à outils"
        title="Outils"
        subtitle="Outils pratiques pour l’élevage : simulation d’un cycle et calcul de poids."
        actions={
          onglet === 'simulation' ? (
            <Link
              to="/parametres"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900"
            >
              <Pencil size={15} /> Modifier les références
            </Link>
          ) : null
        }
      />

      <Tabs items={ONGLETS} value={onglet} onChange={changerOnglet} />

      <div className="mt-5">
        {onglet === 'simulation' ? <Simulation integre /> : <Calcul />}
      </div>
    </div>
  );
}
