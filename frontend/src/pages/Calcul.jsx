import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Plus, RotateCcw, Scale, ShoppingBasket, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useSettings } from '../context/SettingsContext.jsx';
import { Alert, Button, Card, Modal, StatCard, Nombre } from '../components/ui.jsx';
import { formatMontant, formatNombre } from '../lib/format.js';

function nouvelleLigne() {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, poids: '' };
}

export default function Calcul() {
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [nombreParLot, setNombreParLot] = useState('10');
  const [prixKg, setPrixKg] = useState('');
  const [lignes, setLignes] = useState(() => Array.from({ length: 5 }, nouvelleLigne));
  const [cyclesActifs, setCyclesActifs] = useState([]);
  const [modaleCycle, setModaleCycle] = useState(false);
  const [cycleChoisi, setCycleChoisi] = useState('');
  const [chargementCycles, setChargementCycles] = useState(true);
  const [erreurCycles, setErreurCycles] = useState('');

  useEffect(() => {
    let actif = true;
    api
      .get('/cycles')
      .then((cycles) => {
        if (!actif) return;
        const actifs = (cycles || []).filter(
          (cycle) =>
            cycle.statut === 'en_cours' && Number(cycle.stats?.age_jours) >= 15,
        );
        setCyclesActifs(actifs);
      })
      .catch((error) => {
        if (actif) setErreurCycles(error.message);
      })
      .finally(() => {
        if (actif) setChargementCycles(false);
      });
    return () => {
      actif = false;
    };
  }, []);

  const tailleLot = Math.max(1, Math.trunc(Number(nombreParLot) || 0));
  const tailleLotValide = Number(nombreParLot) > 0;
  const prix = Math.max(0, Number(prixKg) || 0);

  const resultat = useMemo(() => {
    const lotsRemplis = lignes.filter((ligne) => Number(ligne.poids) > 0);
    const nombreLots = lotsRemplis.length;
    const poidsTotal = lotsRemplis.reduce((somme, ligne) => somme + Number(ligne.poids), 0);
    const nombrePoulets = tailleLotValide ? nombreLots * tailleLot : 0;
    return {
      nombreLots,
      nombrePoulets,
      poidsTotal,
      poidsMoyen: nombrePoulets > 0 ? poidsTotal / nombrePoulets : 0,
      montantTotal: poidsTotal * prix,
    };
  }, [lignes, tailleLot, tailleLotValide, prix]);

  const modifierLigne = (id, valeur) => {
    setLignes((actuelles) =>
      actuelles.map((ligne) => (ligne.id === id ? { ...ligne, poids: valeur } : ligne)),
    );
  };

  const supprimerLigne = (id) => {
    setLignes((actuelles) =>
      actuelles.length > 1 ? actuelles.filter((ligne) => ligne.id !== id) : actuelles,
    );
  };

  const reinitialiser = () => {
    setNombreParLot('10');
    setPrixKg('');
    setLignes(Array.from({ length: 5 }, nouvelleLigne));
  };

  const peutCreerVente = resultat.nombrePoulets > 0 && resultat.poidsTotal > 0 && prix > 0;
  const cycleDestination = cyclesActifs.find((cycle) => String(cycle.id) === cycleChoisi);

  const ouvrirVente = (cycle) => {
    if (!peutCreerVente || !cycle) return;
    const params = new URLSearchParams({
      onglet: 'ventes',
      nouvelle_vente: '1',
      nombre_poulets: String(resultat.nombrePoulets),
      poids_kg: String(Number(resultat.poidsTotal.toFixed(2))),
      prix_unitaire_kg: String(prix),
    });
    setModaleCycle(false);
    navigate(`/cycles/${cycle.id}?${params.toString()}`);
  };

  const demanderCycle = () => {
    if (!peutCreerVente || cyclesActifs.length === 0) return;
    if (cyclesActifs.length === 1) {
      setCycleChoisi(String(cyclesActifs[0].id));
      ouvrirVente(cyclesActifs[0]);
      return;
    }
    setCycleChoisi((actuel) => actuel || String(cyclesActifs[0].id));
    setModaleCycle(true);
  };

  const creerVente = () => {
    ouvrirVente(cycleDestination);
  };

  return (
    <div>
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Nombre de poulets"
          value={<Nombre>{formatNombre(resultat.nombrePoulets, 0)}</Nombre>}
          unite="poulets"
          hint={
            <>
              <Nombre>{formatNombre(resultat.nombreLots, 0)}</Nombre> lot(s) de{' '}
              <Nombre>{formatNombre(tailleLotValide ? tailleLot : 0, 0)}</Nombre>
            </>
          }
          icon={ShoppingBasket}
        />
        <StatCard
          label="Poids total"
          value={<Nombre>{formatNombre(resultat.poidsTotal, 2)}</Nombre>}
          unite="kg"
          hint="Somme des poids saisis"
          icon={Scale}
          tone="violet"
        />
        <StatCard
          label="Poids moyen par poulet"
          value={<Nombre>{formatNombre(resultat.poidsMoyen, 2)}</Nombre>}
          unite="kg"
          hint="Poids total / nombre de poulets"
          icon={Scale}
          tone="sky"
        />
        <StatCard
          label="Montant total"
          value={<Nombre>{formatMontant(resultat.montantTotal, settings)}</Nombre>}
          hint={
            prix > 0 ? (
              <>
                Poids total × <Nombre>{formatMontant(prix, settings)}</Nombre> / kg
              </>
            ) : (
              'Saisissez le prix au kg'
            )
          }
          icon={Banknote}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pesée par lot</h2>
            <p className="text-xs text-slate-500">
              Saisissez le nombre de poulets pesés par lot, le prix au kg, puis le poids de chaque
              lot.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="calcul-taille-lot" className="label">
                Poulets par lot
              </label>
              <input
                id="calcul-taille-lot"
                type="number"
                min="1"
                step="1"
                className={`input w-32 ${!tailleLotValide ? 'border-rose-400' : ''}`}
                value={nombreParLot}
                onChange={(event) => setNombreParLot(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="calcul-prix-kg" className="label">
                Prix de vente au kg
              </label>
              <div className="relative">
                <input
                  id="calcul-prix-kg"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  className="input w-40 pr-10"
                  placeholder="0"
                  value={prixKg}
                  onChange={(event) => setPrixKg(event.target.value)}
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-slate-400">
                  {settings.symbole_devise}
                </span>
              </div>
            </div>
            <Button variant="secondary" icon={RotateCcw} onClick={reinitialiser}>
              Réinitialiser
            </Button>
          </div>
        </div>

        <div className="card-pad">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="w-20 px-3 py-2.5 font-semibold">Lot</th>
                  <th className="px-3 py-2.5 font-semibold">
                    Poids des {tailleLotValide ? tailleLot : ''} poulets (kg)
                  </th>
                  <th className="w-36 px-3 py-2.5 text-right font-semibold">Poids par poulet</th>
                  <th className="w-40 px-3 py-2.5 text-right font-semibold">Montant du lot</th>
                  <th className="w-14 px-3 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {lignes.map((ligne, index) => {
                  const poids = Number(ligne.poids);
                  const poidsValide = Number.isFinite(poids) && poids > 0;
                  return (
                    <tr key={ligne.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-3 py-2.5 font-medium text-slate-700">
                        {index + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          className="input w-full max-w-xs"
                          placeholder="Ex. 15.5"
                          aria-label={`Poids du lot ${index + 1} en kg`}
                          value={ligne.poids}
                          onChange={(event) => modifierLigne(ligne.id, event.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {poidsValide && tailleLotValide ? (
                          <>
                            <Nombre>{formatNombre(poids / tailleLot, 3)}</Nombre> kg
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {poidsValide && prix > 0
                          ? formatMontant(poids * prix, settings)
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => supprimerLigne(ligne.id)}
                          disabled={lignes.length <= 1}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                          title="Supprimer la ligne"
                          aria-label={`Supprimer le lot ${index + 1}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50">
                  <td className="px-3 py-3 font-semibold text-slate-900" colSpan={2}>
                    Total :{' '}
                    <Nombre>{formatNombre(resultat.nombrePoulets, 0)}</Nombre> poulets ·{' '}
                    <Nombre>{formatNombre(resultat.poidsTotal, 2)}</Nombre> kg
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-slate-700">
                    {resultat.poidsMoyen > 0 ? (
                      <>
                        <Nombre>{formatNombre(resultat.poidsMoyen, 3)}</Nombre> kg/poulet
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-3 text-right text-base font-bold text-brand-800">
                    {prix > 0 ? (
                      <Nombre>{formatMontant(resultat.montantTotal, settings)}</Nombre>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => setLignes((actuelles) => [...actuelles, nouvelleLigne()])}
            >
              Ajouter une ligne
            </Button>

            <Button
              icon={ShoppingBasket}
              onClick={demanderCycle}
              disabled={
                !peutCreerVente ||
                chargementCycles ||
                cyclesActifs.length === 0 ||
                Boolean(erreurCycles)
              }
              title={
                erreurCycles
                  ? erreurCycles
                  : chargementCycles
                    ? 'Chargement des cycles…'
                    : cyclesActifs.length === 0
                      ? 'Aucun cycle en cours de plus de 15 jours. Attendez que le cycle dépasse 15 jours pour ajouter une vente.'
                      : !peutCreerVente
                        ? 'Saisissez au moins un poids et le prix au kg.'
                        : 'Préparer une nouvelle vente avec ces résultats'
              }
            >
              Créer une vente
            </Button>
          </div>

          {cyclesActifs.length === 0 && !chargementCycles && !erreurCycles && (
            <div className="mt-4">
              <Alert tone="warning">
                Aucun cycle en cours de plus de 15 jours. Les ventes ne sont possibles que pour
                un cycle de plus de 15 jours.
              </Alert>
            </div>
          )}
        </div>
      </Card>

      <Modal
        open={modaleCycle}
        onClose={() => setModaleCycle(false)}
        title="Choisir le cycle"
        description="Indiquez le cycle dans lequel la nouvelle vente sera enregistrée."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModaleCycle(false)}>
              Annuler
            </Button>
            <Button icon={ShoppingBasket} onClick={creerVente} disabled={!cycleDestination}>
              Ouvrir la vente
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="calcul-cycle" className="label">
              Cycle de destination
            </label>
            <select
              id="calcul-cycle"
              className="input w-full"
              value={cycleChoisi}
              onChange={(event) => setCycleChoisi(event.target.value)}
            >
              <option value="">Sélectionnez un cycle</option>
              {cyclesActifs.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.nom}
                </option>
              ))}
            </select>
          </div>
          <p className="text-sm text-slate-500">
            Seuls les cycles en cours de plus de 15 jours sont proposés. Le cycle choisi
            s’ouvrira sur l’onglet Ventes avec une nouvelle vente préremplie.
          </p>
        </div>
      </Modal>
    </div>
  );
}
