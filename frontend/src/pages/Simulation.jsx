import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Scale, TrendingUp, Wallet } from 'lucide-react';
import { api } from '../api.js';
import { useSettings } from '../context/SettingsContext.jsx';
import {
  Badge,
  Card,
  EmptyState,
  Loading,
  Nombre,
  Alert,
  PageHeader,
  StatCard,
} from '../components/ui.jsx';
import { formatMontant, formatNombre } from '../lib/format.js';

export default function Simulation({ integre = false }) {
  const { settings } = useSettings();
  const [simulation, setSimulation] = useState(null);
  const [nombrePoussins, setNombrePoussins] = useState('');
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    let actif = true;
    api
      .get('/simulation/depenses')
      .then((data) => {
        if (!actif) return;
        setSimulation(data);
        setNombrePoussins(String(data.poussins_reference || ''));
      })
      .catch((error) => {
        if (actif) setErreur(error.message);
      })
      .finally(() => {
        if (actif) setChargement(false);
      });
    return () => {
      actif = false;
    };
  }, []);

  const poussinsReference = Number(simulation?.poussins_reference) || 0;
  const nombreCible = Math.max(0, Math.trunc(Number(nombrePoussins) || 0));
  const ratio = poussinsReference > 0 ? nombreCible / poussinsReference : 0;

  const lignes = useMemo(
    () =>
      (simulation?.lignes || []).map((ligne) => {
        const base = Number(ligne.nombre_base) || 0;
        const prixUnitaire = Number(ligne.prix_unitaire_base) || 0;
        if (ligne.fixe) {
          return {
            ...ligne,
            nombre: base,
            prix_unitaire: prixUnitaire,
            total: base * prixUnitaire,
          };
        }
        const nombre = base * ratio;
        return {
          ...ligne,
          nombre,
          prix_unitaire: prixUnitaire,
          total: nombre * prixUnitaire,
        };
      }),
    [simulation, ratio],
  );
  const total = lignes.reduce((somme, ligne) => somme + ligne.total, 0);

  const caParams = simulation?.chiffre_affaire || {};
  const tauxMortalite = Math.min(100, Math.max(0, Number(caParams.taux_mortalite_cible) || 0));
  const poidsMoyenTerme = Number(caParams.poids_moyen_terme_kg) || 0;
  const prixVenteKg = Number(caParams.prix_vente_kg) || 0;
  const pouletsVendus = nombreCible * (1 - tauxMortalite / 100);
  const poidsTotalKg = pouletsVendus * poidsMoyenTerme;
  const chiffreAffaires = poidsTotalKg * prixVenteKg;
  const benefice = chiffreAffaires - total;
  const marge = chiffreAffaires > 0 ? (benefice / chiffreAffaires) * 100 : null;

  if (chargement) return <Loading />;
  if (erreur) return <Alert tone="danger">{erreur}</Alert>;

  return (
    <div>
      {!integre && (
        <PageHeader
          eyebrow="Estimation"
          title="Simulation des Dépenses, Recettes et Bénéfices"
          subtitle="Estimez les dépenses, recettes, bénéfices d’un futur cycle selon le nombre de poussins. Les références se modifient dans Paramètres → Simulation."
          actions={
            <Link
              to="/parametres"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900"
            >
              <Pencil size={15} /> Modifier les références
            </Link>
          }
        />
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Nombre de poussins"
          value={<Nombre>{formatNombre(nombreCible, 0)}</Nombre>}
          unite="poussins"
          hint={
            <>
              Base de référence : <Nombre>{formatNombre(poussinsReference, 0)}</Nombre> poussins
            </>
          }
          icon={Scale}
        />
        <StatCard
          label="Total estimé"
          value={<Nombre>{formatMontant(total, settings)}</Nombre>}
          hint="Dépenses du cycle simulé"
          icon={Wallet}
          tone="violet"
        />
        <StatCard
          label="Coût par poussin"
          value={
            nombreCible > 0 ? (
              <Nombre>{formatMontant(total / nombreCible, settings)}</Nombre>
            ) : (
              '—'
            )
          }
          hint="Total estimé / nombre de poussins"
          icon={Wallet}
          tone="sky"
        />
        <StatCard
          label="Chiffre d’affaires"
          value={<Nombre>{formatMontant(chiffreAffaires, settings)}</Nombre>}
          hint={
            <>
              Vente de <Nombre>{formatNombre(pouletsVendus, 0)}</Nombre> poulets à terme
            </>
          }
          icon={TrendingUp}
          tone="sky"
        />
        <StatCard
          label="Bénéfice estimé"
          value={<Nombre>{formatMontant(benefice, settings)}</Nombre>}
          hint="Chiffre d’affaires − dépenses estimées"
          icon={TrendingUp}
          tone="violet"
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Détail des dépenses</h2>
            <p className="text-xs text-slate-500">
              Estimation à partir de la base par défaut (
              <Nombre>{formatNombre(poussinsReference, 0)}</Nombre> poussins).
            </p>
          </div>
          <div>
            <label htmlFor="simulation-page-poussins" className="label">
              Nombre de poussins
            </label>
            <input
              id="simulation-page-poussins"
              type="number"
              min="1"
              step="1"
              className="input w-40"
              value={nombrePoussins}
              onChange={(event) => setNombrePoussins(event.target.value)}
            />
          </div>
        </div>
        <div className="card-pad">
          {lignes.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Aucune référence de simulation"
              description="Ajoutez des catégories ou réinitialisez la base par défaut dans Paramètres → Simulation."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2.5 font-semibold">Catégorie</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Nombre</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Prix unitaire</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                    <th className="px-3 py-2.5 font-semibold">Observation</th>
                    <th className="px-3 py-2.5 text-center font-semibold">Fixe</th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((ligne) => (
                    <tr key={ligne.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-3 py-2.5 font-medium text-slate-800">{ligne.categorie}</td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        <Nombre>{formatNombre(ligne.nombre, 2)}</Nombre>
                        {ligne.unite ? ` ${ligne.unite}` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        <Nombre>{formatMontant(ligne.prix_unitaire, settings, 2)}</Nombre>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                        <Nombre>{formatMontant(ligne.total, settings)}</Nombre>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">{ligne.observation}</td>
                      <td className="px-3 py-2.5 text-center text-xs text-slate-500">
                        {ligne.fixe ? <Badge tone="info">Fixe</Badge> : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50">
                    <td className="px-3 py-3 font-semibold text-slate-900" colSpan={3}>
                      Total estimé pour <Nombre>{formatNombre(nombreCible, 0)}</Nombre> poussins
                    </td>
                    <td className="px-3 py-3 text-right text-base font-bold text-brand-800">
                      <Nombre>{formatMontant(total, settings)}</Nombre>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-500" colSpan={2}>
                      Coût par poussin :{' '}
                      {nombreCible > 0 ? (
                        <Nombre>{formatMontant(total / nombreCible, settings)}</Nombre>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </Card>

      <Card className="mt-5">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Chiffre d’affaires et bénéfice
          </h2>
          <p className="text-xs text-slate-500">
            Estimation pour <Nombre>{formatNombre(nombreCible, 0)}</Nombre> poussins. Paramètres modifiables dans
            Paramètres → Simulation.
          </p>
        </div>
        <div className="card-pad">
          <table className="w-full text-sm">
            <tbody>
              <tr className="border-b border-slate-100">
                <td className="py-2.5 text-slate-600">Taux de mortalité cible</td>
                <td className="py-2.5 text-right font-medium text-slate-900">
                  <Nombre>{formatNombre(tauxMortalite, 2)}</Nombre> %
                </td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2.5 text-slate-600">Poulets vendus</td>
                <td className="py-2.5 text-right font-medium text-slate-900">
                  <Nombre>{formatNombre(pouletsVendus, 2)}</Nombre> sujets
                </td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2.5 text-slate-600">Poids moyen à terme</td>
                <td className="py-2.5 text-right font-medium text-slate-900">
                  <Nombre>{formatNombre(poidsMoyenTerme, 2)}</Nombre> kg
                </td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2.5 text-slate-600">Poids vif total vendu</td>
                <td className="py-2.5 text-right font-medium text-slate-900">
                  <Nombre>{formatNombre(poidsTotalKg, 2)}</Nombre> kg
                </td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2.5 text-slate-600">Prix de vente par kg</td>
                <td className="py-2.5 text-right font-medium text-slate-900">
                  <Nombre>{formatMontant(prixVenteKg, settings)}</Nombre>
                </td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2.5 font-semibold text-slate-800">Chiffre d’affaires estimé</td>
                <td className="py-2.5 text-right font-bold text-brand-800">
                  <Nombre>{formatMontant(chiffreAffaires, settings)}</Nombre>
                </td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2.5 text-slate-600">Dépenses estimées</td>
                <td className="py-2.5 text-right font-medium text-slate-900">
                  <Nombre>{formatMontant(total, settings)}</Nombre>
                </td>
              </tr>
              <tr>
                <td className="py-2.5 font-semibold text-slate-800">Bénéfice estimé</td>
                <td
                  className={`py-2.5 text-right font-bold ${
                    benefice >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  <Nombre>{formatMontant(benefice, settings)}</Nombre>
                </td>
              </tr>
            </tbody>
          </table>
          {marge !== null && (
            <p className="mt-3 text-xs text-slate-500">
              Marge estimée : <Nombre>{formatNombre(marge, 2)}</Nombre> % du chiffre d’affaires.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
