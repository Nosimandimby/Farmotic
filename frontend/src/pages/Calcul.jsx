import { useMemo, useState } from 'react';
import { Plus, RotateCcw, Scale, Trash2 } from 'lucide-react';
import { Button, Card, StatCard, Nombre } from '../components/ui.jsx';
import { formatNombre } from '../lib/format.js';

function nouvelleLigne() {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, poids: '' };
}

export default function Calcul() {
  const [nombreParLot, setNombreParLot] = useState('10');
  const [lignes, setLignes] = useState(() => Array.from({ length: 5 }, nouvelleLigne));

  const tailleLot = Math.max(1, Math.trunc(Number(nombreParLot) || 0));
  const tailleLotValide = Number(nombreParLot) > 0;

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
    };
  }, [lignes, tailleLot, tailleLotValide]);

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
    setLignes(Array.from({ length: 5 }, nouvelleLigne));
  };

  return (
    <div>
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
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
          icon={Scale}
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
      </div>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pesée par lot</h2>
            <p className="text-xs text-slate-500">
              Saisissez le nombre de poulets pesés par lot, puis le poids de chaque lot.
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
                    <Nombre>{formatNombre(resultat.nombrePoulets, 0)}</Nombre> poulets
                  </td>
                  <td className="px-3 py-3 text-right text-base font-bold text-brand-800">
                    <Nombre>{formatNombre(resultat.poidsTotal, 2)}</Nombre> kg
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-4">
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => setLignes((actuelles) => [...actuelles, nouvelleLigne()])}
            >
              Ajouter une ligne
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
