import { useEffect, useMemo, useState } from 'react';
import { FileText, Package, Receipt, Save, Wallet } from 'lucide-react';
import { api } from '../api.js';
import { useSettings } from '../context/SettingsContext.jsx';
import { useToast } from './Toast.jsx';
import useOnlineStatus, {
  MESSAGE_INDISPONIBLE_HORS_LIGNE,
} from '../hooks/useOnlineStatus.js';
import usePeutModifier, { MESSAGE_LECTURE_SEULE } from '../hooks/usePermissions.js';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Loading,
  Nombre,
  StatCard,
} from './ui.jsx';
import { formatMontant, formatNombre } from '../lib/format.js';

export default function RapportCycle({ cycleId, charges = [], stats }) {
  const { settings } = useSettings();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const peutModifier = usePeutModifier();

  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [commentaire, setCommentaire] = useState('');
  const [saisies, setSaisies] = useState({});
  const [references, setReferences] = useState([]);
  const [enregistrement, setEnregistrement] = useState(false);

  useEffect(() => {
    let actif = true;
    setChargement(true);
    Promise.all([
      api.get(`/cycles/${cycleId}/rapport`),
      api.get('/simulation/depenses').catch(() => ({ lignes: [] })),
    ])
      .then(([rapport, simulation]) => {
        if (!actif) return;
        setCommentaire(rapport.commentaire || '');
        setReferences(simulation.lignes || []);
        const initiales = {};
        for (const [categorie, valeurs] of Object.entries(rapport.restes || {})) {
          initiales[categorie] = {
            quantite_restante:
              valeurs?.quantite_restante !== null && valeurs?.quantite_restante !== undefined
                ? String(valeurs.quantite_restante)
                : '',
            prix_unitaire:
              valeurs?.prix_unitaire !== null && valeurs?.prix_unitaire !== undefined
                ? String(valeurs.prix_unitaire)
                : '',
          };
        }
        setSaisies(initiales);
        setErreur('');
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
  }, [cycleId]);

  const referenceParCategorie = useMemo(() => {
    const map = new Map();
    for (const reference of references) {
      map.set(String(reference.categorie || '').trim().toLowerCase(), reference);
    }
    return map;
  }, [references]);

  const lignes = useMemo(() => {
    const map = new Map();
    for (const charge of charges) {
      const nom = String(charge.categorie || '').trim() || 'Sans catégorie';
      const entree = map.get(nom) || { categorie: nom, montant: 0, nombre: 0 };
      entree.montant += Number(charge.montant) || 0;
      entree.nombre += 1;
      map.set(nom, entree);
    }
    return [...map.values()]
      .map((ligne) => {
        const reference = referenceParCategorie.get(ligne.categorie.toLowerCase());
        return {
          ...ligne,
          fixe: Boolean(reference?.fixe),
          unite: reference?.unite || '',
          prix_reference: Number(reference?.prix_unitaire_base) || 0,
        };
      })
      .sort((a, b) => b.montant - a.montant);
  }, [charges, referenceParCategorie]);

  const lignesVariables = useMemo(() => lignes.filter((ligne) => !ligne.fixe), [lignes]);
  const lignesFixes = useMemo(() => lignes.filter((ligne) => ligne.fixe), [lignes]);

  const prixParDefaut = (ligne) =>
    ligne.prix_reference > 0 ? String(ligne.prix_reference) : '';

  const saisieLigne = (ligne) => {
    const saisie = saisies[ligne.categorie] || {};
    return {
      quantite_restante: saisie.quantite_restante ?? '',
      prix_unitaire: saisie.prix_unitaire ?? prixParDefaut(ligne),
    };
  };

  const modifierSaisie = (ligne, cle, valeur) => {
    setSaisies((actuelles) => {
      const courante = actuelles[ligne.categorie] || saisieLigne(ligne);
      return {
        ...actuelles,
        [ligne.categorie]: { ...courante, [cle]: valeur },
      };
    });
  };

  const calculs = useMemo(
    () =>
      lignesVariables.map((ligne) => {
        const saisie = saisieLigne(ligne);
        const quantite = Number(saisie.quantite_restante);
        const quantiteValide =
          saisie.quantite_restante !== '' && Number.isFinite(quantite) ? quantite : 0;
        const prix = Number(saisie.prix_unitaire);
        const prixValide = saisie.prix_unitaire !== '' && Number.isFinite(prix) ? prix : 0;
        return {
          ...ligne,
          quantite_restante: quantiteValide,
          prix_unitaire: prixValide,
          valeur_restante: quantiteValide * prixValide,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lignesVariables, saisies],
  );

  const totalRestes = calculs.reduce((somme, ligne) => somme + ligne.valeur_restante, 0);
  const totalFixes = lignesFixes.reduce((somme, ligne) => somme + ligne.montant, 0);
  const totalCharges = Number(stats?.total_charges) || 0;
  const coutNetCharges = totalCharges - totalRestes;
  const coutNetTotal = (Number(stats?.cout_poulettes) || 0) + coutNetCharges;

  const enregistrerCommentaire = async () => {
    setEnregistrement(true);
    try {
      await api.put(`/cycles/${cycleId}/rapport`, { commentaire });
      toast('Commentaire enregistré.');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setEnregistrement(false);
    }
  };

  const enregistrerRestes = async (event) => {
    event.preventDefault();
    setEnregistrement(true);
    try {
      const restes = {};
      for (const ligne of lignesVariables) {
        const saisie = saisieLigne(ligne);
        const defaut = prixParDefaut(ligne);
        if (saisie.quantite_restante === '' && saisie.prix_unitaire === defaut) continue;
        restes[ligne.categorie] = {
          quantite_restante: saisie.quantite_restante === '' ? null : Number(saisie.quantite_restante),
          prix_unitaire: saisie.prix_unitaire === '' ? null : Number(saisie.prix_unitaire),
        };
      }
      await api.put(`/cycles/${cycleId}/rapport`, { restes });
      setSaisies((actuelles) => {
        const suivantes = {};
        for (const categorie of Object.keys(actuelles)) {
          if (!lignesVariables.some((ligne) => ligne.categorie === categorie)) continue;
          suivantes[categorie] = actuelles[categorie];
        }
        return suivantes;
      });
      toast('Restes du cycle enregistrés.');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setEnregistrement(false);
    }
  };

  if (chargement) return <Loading />;
  if (erreur) return <Alert tone="danger">{erreur}</Alert>;

  return (
    <div className="mt-5 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total des charges"
          value={<Nombre>{formatMontant(totalCharges, settings)}</Nombre>}
          hint={`Dont fixes : ${formatMontant(totalFixes, settings)}`}
          icon={Receipt}
        />
        <StatCard
          label="Restes estimés"
          value={<Nombre>{formatMontant(totalRestes, settings)}</Nombre>}
          hint="Valeur des charges variables restantes"
          icon={Package}
          tone="amber"
        />
        <StatCard
          label="Coût net des charges"
          value={<Nombre>{formatMontant(coutNetCharges, settings)}</Nombre>}
          hint="Total des charges − restes estimés"
          icon={Wallet}
          tone="violet"
        />
        <StatCard
          label="Coût net du cycle"
          value={<Nombre>{formatMontant(coutNetTotal, settings)}</Nombre>}
          hint={`Dont poussins : ${formatMontant(stats?.cout_poulettes || 0, settings)}`}
          icon={FileText}
          tone="sky"
        />
      </div>

      <Card>
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Commentaire de fin de cycle</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Notez les améliorations à faire et les erreurs à éviter pour le prochain cycle.
          </p>
        </div>
        <div className="card-pad space-y-3">
          <Field
            label="Commentaire"
            htmlFor="rapport-commentaire"
            hint="Facultatif. Vous pouvez le modifier à tout moment."
          >
            <textarea
              id="rapport-commentaire"
              className="input min-h-[120px]"
              value={commentaire}
              onChange={(event) => setCommentaire(event.target.value)}
              disabled={!isOnline || !peutModifier}
              placeholder="Améliorations à faire, erreurs à éviter…"
            />
          </Field>
          <div className="flex justify-end">
            <Button
              icon={Save}
              onClick={enregistrerCommentaire}
              disabled={!isOnline || !peutModifier || enregistrement}
              title={
                !isOnline
                  ? MESSAGE_INDISPONIBLE_HORS_LIGNE
                  : !peutModifier
                    ? MESSAGE_LECTURE_SEULE
                    : undefined
              }
            >
              Enregistrer le commentaire
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Restes des charges variables
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Évaluez ce qui reste en stock (aliment, médicaments, litière…). Les charges
              fixes sont exclues. Tous les champs sont facultatifs.
            </p>
          </div>
          <Badge tone="brand">{lignesVariables.length} catégorie(s)</Badge>
        </div>

        {lignesVariables.length === 0 ? (
          <div className="card-pad">
            <EmptyState
              icon={Package}
              title="Aucune charge variable"
              description="Ajoutez des charges non fixes dans l’onglet Charges pour évaluer les restes du cycle."
            />
          </div>
        ) : (
          <form onSubmit={enregistrerRestes}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-slate-50/70">
                  <tr>
                    <th className="th">Catégorie</th>
                    <th className="th text-right">Charges du cycle</th>
                    <th className="th">Unité</th>
                    <th className="th">Quantité restante</th>
                    <th className="th">Prix unitaire</th>
                    <th className="th text-right">Valeur restante</th>
                  </tr>
                </thead>
                <tbody>
                  {calculs.map((ligne) => {
                    const saisie = saisieLigne(ligne);
                    const desactive = !isOnline || !peutModifier;
                    return (
                      <tr key={ligne.categorie} className="table-row">
                        <td className="td font-medium text-slate-800">
                          {ligne.categorie}
                          <p className="text-xs text-slate-500">
                            {formatNombre(ligne.nombre, 0)} ligne(s)
                          </p>
                        </td>
                        <td className="td text-right font-semibold text-slate-800">
                          <Nombre>{formatMontant(ligne.montant, settings)}</Nombre>
                        </td>
                        <td className="td text-slate-600">{ligne.unite || '—'}</td>
                        <td className="td">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="input w-28"
                            aria-label={`Quantité restante pour ${ligne.categorie}`}
                            placeholder="0"
                            value={saisie.quantite_restante}
                            onChange={(event) =>
                              modifierSaisie(ligne, 'quantite_restante', event.target.value)
                            }
                            disabled={desactive}
                          />
                        </td>
                        <td className="td">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="input w-32"
                            aria-label={`Prix unitaire restant pour ${ligne.categorie}`}
                            placeholder={
                              ligne.prix_reference > 0
                                ? formatNombre(ligne.prix_reference, 2)
                                : '0'
                            }
                            value={saisie.prix_unitaire}
                            onChange={(event) =>
                              modifierSaisie(ligne, 'prix_unitaire', event.target.value)
                            }
                            disabled={desactive}
                          />
                          {ligne.prix_reference > 0 && (
                            <p className="mt-1 text-xs text-slate-400">
                              Réf. : <Nombre>{formatNombre(ligne.prix_reference, 2)}</Nombre>{' '}
                              {settings.symbole_devise}
                              {ligne.unite ? ` / ${ligne.unite}` : ''}
                            </p>
                          )}
                        </td>
                        <td className="td text-right font-semibold text-brand-800">
                          {ligne.valeur_restante > 0 ? (
                            <Nombre>{formatMontant(ligne.valeur_restante, settings)}</Nombre>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/60">
                    <td className="td font-semibold text-slate-700" colSpan={5}>
                      Total des restes estimés
                    </td>
                    <td className="td text-right font-bold text-slate-900">
                      <Nombre>{formatMontant(totalRestes, settings)}</Nombre>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex justify-end border-t border-slate-100 px-5 py-4">
              <Button
                type="submit"
                icon={Save}
                disabled={!isOnline || !peutModifier || enregistrement}
                title={
                  !isOnline
                    ? MESSAGE_INDISPONIBLE_HORS_LIGNE
                    : !peutModifier
                      ? MESSAGE_LECTURE_SEULE
                      : undefined
                }
              >
                Enregistrer et calculer
              </Button>
            </div>
          </form>
        )}
      </Card>

      {lignesFixes.length > 0 && (
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Charges fixes</h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Exclues du calcul des restes (montant dû en totalité).
              </p>
            </div>
            <Badge tone="neutral">{lignesFixes.length} catégorie(s)</Badge>
          </div>
          <div className="divide-y divide-slate-100">
            {lignesFixes.map((ligne) => (
              <div
                key={ligne.categorie}
                className="flex items-center justify-between px-5 py-3 text-sm"
              >
                <span className="font-medium text-slate-700">{ligne.categorie}</span>
                <span className="font-semibold text-slate-900">
                  <Nombre>{formatMontant(ligne.montant, settings)}</Nombre>
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
