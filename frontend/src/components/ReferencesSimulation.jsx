import { useEffect, useState } from 'react';
import { FolderOpen, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useSettings } from '../context/SettingsContext.jsx';
import { useToast } from './Toast.jsx';
import useOnlineStatus, {
  MESSAGE_INDISPONIBLE_HORS_LIGNE,
} from '../hooks/useOnlineStatus.js';
import usePeutModifier, { MESSAGE_LECTURE_SEULE } from '../hooks/usePermissions.js';
import { Button, Card, EmptyState, Loading } from './ui.jsx';
import { formatMontant, formatNombre } from '../lib/format.js';

function versLignes(simulation) {
  return (simulation?.lignes || []).map((ligne) => ({
    id: ligne.id,
    categorie: ligne.categorie,
    unite: ligne.unite || '',
    nombre: Number(ligne.nombre_base) || 0,
    prixUnitaire: Number(ligne.prix_unitaire_base) || 0,
    observation: ligne.observation || '',
    fixe: Boolean(ligne.fixe),
  }));
}

const LIGNE_VIDE = {
  categorie: '',
  unite: '',
  nombre: 0,
  prixUnitaire: 0,
  observation: '',
  fixe: false,
};

const CA_DEFAUT = {
  tauxMortaliteCible: 5,
  poidsMoyenTerme: 2.5,
  prixVenteKg: 11000,
};

function versCA(simulation) {
  const ca = simulation?.chiffre_affaire || {};
  return {
    tauxMortaliteCible:
      ca.taux_mortalite_cible !== undefined
        ? Number(ca.taux_mortalite_cible)
        : CA_DEFAUT.tauxMortaliteCible,
    poidsMoyenTerme:
      ca.poids_moyen_terme_kg !== undefined
        ? Number(ca.poids_moyen_terme_kg)
        : CA_DEFAUT.poidsMoyenTerme,
    prixVenteKg:
      ca.prix_vente_kg !== undefined ? Number(ca.prix_vente_kg) : CA_DEFAUT.prixVenteKg,
  };
}

export default function ReferencesSimulation() {
  const { settings } = useSettings();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const peutModifier = usePeutModifier();

  const [simulation, setSimulation] = useState(null);
  const [lignes, setLignes] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [traitement, setTraitement] = useState(false);
  const [ajout, setAjout] = useState(LIGNE_VIDE);
  const [ca, setCa] = useState(CA_DEFAUT);
  const [presets, setPresets] = useState([]);

  useEffect(() => {
    let actif = true;
    Promise.all([api.get('/simulation/depenses'), api.get('/simulation/presets')])
      .then(([data, presetsData]) => {
        if (!actif) return;
        setSimulation(data);
        setLignes(versLignes(data));
        setCa(versCA(data));
        setPresets(presetsData?.presets || []);
      })
      .catch((error) => {
        if (actif) toast(error.message, 'error');
      })
      .finally(() => {
        if (actif) setChargement(false);
      });
    return () => {
      actif = false;
    };
  }, []);

  const lireSimulation = (data) => {
    setSimulation(data);
    setLignes(versLignes(data));
    setCa(versCA(data));
  };

  const enregistrerCA = async () => {
    if (!isOnline || !peutModifier) return;
    try {
      const data = await api.put('/simulation/chiffre-affaire', {
        taux_mortalite_cible: Number(ca.tauxMortaliteCible) || 0,
        poids_moyen_terme_kg: Number(ca.poidsMoyenTerme) || 0,
        prix_vente_kg: Number(ca.prixVenteKg) || 0,
      });
      setSimulation(data);
      setCa(versCA(data));
    } catch (error) {
      toast(error.message, 'error');
    }
  };

  const modifier = (id, champ, valeur) => {
    setLignes((actuelles) =>
      actuelles.map((ligne) => (ligne.id === id ? { ...ligne, [champ]: valeur } : ligne)),
    );
  };

  const enregistrer = async (ligne) => {
    if (!isOnline || !peutModifier) return;
    if (!String(ligne.categorie || '').trim()) {
      toast('Le nom de la catégorie est obligatoire.', 'error');
      return;
    }
    try {
      const data = await api.put(`/simulation/references/${ligne.id}`, {
        categorie: ligne.categorie,
        unite: ligne.unite,
        nombre: Number(ligne.nombre) || 0,
        prix_unitaire: Number(ligne.prixUnitaire) || 0,
        observation: ligne.observation,
        fixe: ligne.fixe,
      });
      lireSimulation(data);
    } catch (error) {
      toast(error.message, 'error');
    }
  };

  const ajouter = async (event) => {
    event.preventDefault();
    if (!isOnline || !peutModifier) return;
    if (!ajout.categorie.trim()) {
      toast('Le nom de la catégorie est obligatoire.', 'error');
      return;
    }
    setTraitement(true);
    try {
      const data = await api.post('/simulation/references', {
        categorie: ajout.categorie,
        unite: ajout.unite,
        nombre: Number(ajout.nombre) || 0,
        prix_unitaire: Number(ajout.prixUnitaire) || 0,
        observation: ajout.observation,
        fixe: ajout.fixe,
      });
      lireSimulation(data);
      setAjout(LIGNE_VIDE);
      toast('Catégorie ajoutée.');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setTraitement(false);
    }
  };

  const supprimer = async (ligne) => {
    if (!isOnline || !peutModifier) return;
    try {
      const data = await api.del(`/simulation/references/${ligne.id}`);
      lireSimulation(data);
      toast('Ligne supprimée.');
    } catch (error) {
      toast(error.message, 'error');
    }
  };

  const reinitialiser = async () => {
    if (!isOnline || !peutModifier) return;
    setTraitement(true);
    try {
      const data = await api.post('/simulation/references/reinitialiser');
      lireSimulation(data);
      toast('Base par défaut rechargée.');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setTraitement(false);
    }
  };

  const modifierNomPreset = (emplacement, nom) => {
    setPresets((actuels) =>
      actuels.map((preset) =>
        preset.emplacement === emplacement ? { ...preset, nom } : preset,
      ),
    );
  };

  const enregistrerPreset = async (preset) => {
    if (!isOnline || !peutModifier) return;
    setTraitement(true);
    try {
      const data = await api.put(`/simulation/presets/${preset.emplacement}`, {
        nom: String(preset.nom || '').trim(),
      });
      setPresets(data?.presets || []);
      toast(`Preset ${preset.emplacement} enregistré.`);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setTraitement(false);
    }
  };

  const chargerPreset = async (preset) => {
    if (!isOnline || !peutModifier) return;
    setTraitement(true);
    try {
      const data = await api.post(`/simulation/presets/${preset.emplacement}/charger`);
      lireSimulation(data);
      toast(`Preset ${preset.emplacement} chargé.`);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setTraitement(false);
    }
  };

  const supprimerPreset = async (preset) => {
    if (!isOnline || !peutModifier) return;
    setTraitement(true);
    try {
      const data = await api.del(`/simulation/presets/${preset.emplacement}`);
      setPresets(data?.presets || []);
      toast(`Preset ${preset.emplacement} effacé.`);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setTraitement(false);
    }
  };

  if (chargement) return <Loading />;

  const modifiable = isOnline && peutModifier;
  const poussinsReference = Number(simulation?.poussins_reference) || 0;
  const raisonDesactive =
    !isOnline ? MESSAGE_INDISPONIBLE_HORS_LIGNE : !peutModifier ? MESSAGE_LECTURE_SEULE : '';

  return (
    <div className="space-y-5">
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Références de simulation des dépenses
          </h2>
          <p className="text-xs text-slate-500">
            Base par défaut : {formatNombre(poussinsReference, 0)} poussins. Les modifications sont
            enregistrées et utilisées par le tableau de bord et la page Simulation.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={RotateCcw}
          onClick={reinitialiser}
          disabled={!modifiable || traitement}
          title={raisonDesactive || 'Recharger la base par défaut'}
        >
          {traitement ? 'Réinitialisation…' : 'Réinitialiser depuis la base'}
        </Button>
      </div>
      <div className="card-pad">
        {lignes.length === 0 ? (
          <EmptyState
            icon={RotateCcw}
            title="Aucune référence"
            description="Réinitialisez les références depuis la base par défaut pour commencer."
            action={
              <Button icon={RotateCcw} onClick={reinitialiser} disabled={!modifiable}>
                Réinitialiser depuis la base
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2.5 font-semibold">Catégorie</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Nombre</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Prix unitaire</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                  <th className="px-3 py-2.5 font-semibold">Observation</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Fixe</th>
                  <th className="px-3 py-2.5 font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((ligne) => (
                  <tr key={ligne.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        className="input min-w-[160px] px-2 py-1 font-medium"
                        value={ligne.categorie}
                        disabled={!modifiable}
                        onChange={(event) => modifier(ligne.id, 'categorie', event.target.value)}
                        onBlur={() => enregistrer(ligne)}
                        aria-label={`Catégorie pour la ligne ${ligne.id}`}
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className="input w-24 px-2 py-1 text-right"
                          value={ligne.nombre}
                          disabled={!modifiable}
                          onChange={(event) =>
                            modifier(
                              ligne.id,
                              'nombre',
                              Math.max(0, Number(event.target.value) || 0),
                            )
                          }
                          onBlur={() => enregistrer(ligne)}
                          aria-label={`Nombre pour ${ligne.categorie}`}
                        />
                        <input
                          type="text"
                          className="input w-20 px-2 py-1 text-xs"
                          value={ligne.unite}
                          disabled={!modifiable}
                          onChange={(event) => modifier(ligne.id, 'unite', event.target.value)}
                          onBlur={() => enregistrer(ligne)}
                          aria-label={`Unité pour ${ligne.categorie}`}
                          placeholder="unité"
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        className="input w-32 px-2 py-1 text-right"
                        value={ligne.prixUnitaire}
                        disabled={!modifiable}
                        onChange={(event) =>
                          modifier(
                            ligne.id,
                            'prixUnitaire',
                            Math.max(0, Number(event.target.value) || 0),
                          )
                        }
                        onBlur={() => enregistrer(ligne)}
                        aria-label={`Prix unitaire pour ${ligne.categorie}`}
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                      {formatMontant(ligne.nombre * ligne.prixUnitaire, settings)}
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        className="input min-w-[200px] px-2 py-1 text-xs"
                        value={ligne.observation}
                        disabled={!modifiable}
                        onChange={(event) => modifier(ligne.id, 'observation', event.target.value)}
                        onBlur={() => enregistrer(ligne)}
                        aria-label={`Observation pour ${ligne.categorie}`}
                      />
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-brand-600"
                        checked={ligne.fixe}
                        disabled={!modifiable}
                        onChange={(event) => {
                          const fixe = event.target.checked;
                          modifier(ligne.id, 'fixe', fixe);
                          enregistrer({ ...ligne, fixe });
                        }}
                        aria-label={`Charge fixe pour ${ligne.categorie}`}
                        title="Ne pas faire varier cette charge avec le nombre de poussins"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => supprimer(ligne)}
                        disabled={!modifiable}
                        className="btn-icon text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                        aria-label={`Supprimer ${ligne.categorie}`}
                        title={raisonDesactive || 'Supprimer la ligne'}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form
          onSubmit={ajouter}
          className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">Ajouter une catégorie</h3>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="simulation-nouvelle-categorie" className="label">
                Catégorie
              </label>
              <input
                id="simulation-nouvelle-categorie"
                type="text"
                className="input w-44"
                value={ajout.categorie}
                disabled={!modifiable}
                onChange={(event) => setAjout({ ...ajout, categorie: event.target.value })}
                placeholder="Ex. Vitamines"
              />
            </div>
            <div>
              <label htmlFor="simulation-nouvelle-unite" className="label">
                Unité
              </label>
              <input
                id="simulation-nouvelle-unite"
                type="text"
                className="input w-24"
                value={ajout.unite}
                disabled={!modifiable}
                onChange={(event) => setAjout({ ...ajout, unite: event.target.value })}
                placeholder="kg"
              />
            </div>
            <div>
              <label htmlFor="simulation-nouveau-nombre" className="label">
                Nombre
              </label>
              <input
                id="simulation-nouveau-nombre"
                type="number"
                min="0"
                step="any"
                className="input w-28"
                value={ajout.nombre}
                disabled={!modifiable}
                onChange={(event) =>
                  setAjout({ ...ajout, nombre: Math.max(0, Number(event.target.value) || 0) })
                }
              />
            </div>
            <div>
              <label htmlFor="simulation-nouveau-prix" className="label">
                Prix unitaire
              </label>
              <input
                id="simulation-nouveau-prix"
                type="number"
                min="0"
                step="any"
                className="input w-32"
                value={ajout.prixUnitaire}
                disabled={!modifiable}
                onChange={(event) =>
                  setAjout({
                    ...ajout,
                    prixUnitaire: Math.max(0, Number(event.target.value) || 0),
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="simulation-nouvelle-observation" className="label">
                Observation
              </label>
              <input
                id="simulation-nouvelle-observation"
                type="text"
                className="input w-56"
                value={ajout.observation}
                disabled={!modifiable}
                onChange={(event) => setAjout({ ...ajout, observation: event.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand-600"
                checked={ajout.fixe}
                disabled={!modifiable}
                onChange={(event) => setAjout({ ...ajout, fixe: event.target.checked })}
              />
              Fixe
            </label>
            <Button
              type="submit"
              icon={Plus}
              disabled={!modifiable || traitement}
              title={raisonDesactive || 'Ajouter la catégorie'}
            >
              Ajouter
            </Button>
          </div>
        </form>
      </div>
    </Card>

    <Card>
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-semibold text-slate-900">
          Presets de la base de simulation
        </h2>
        <p className="text-xs text-slate-500">
          Enregistrez la base actuelle (références de dépenses et paramètres du chiffre
          d’affaires) dans un emplacement, puis rechargez-la en un clic.
        </p>
      </div>
      <div className="card-pad">
        <div className="grid gap-4 md:grid-cols-3">
          {presets.map((preset) => (
            <div
              key={preset.emplacement}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Emplacement {preset.emplacement}
                </span>
                <span
                  className={
                    preset.rempli
                      ? 'rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700'
                      : 'rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600'
                  }
                >
                  {preset.rempli ? 'Enregistré' : 'Vide'}
                </span>
              </div>
              <input
                type="text"
                className="input mt-3 w-full"
                value={preset.nom}
                disabled={!modifiable || traitement}
                placeholder={`Preset ${preset.emplacement}`}
                aria-label={`Nom du preset ${preset.emplacement}`}
                onChange={(event) => modifierNomPreset(preset.emplacement, event.target.value)}
              />
              <p className="mt-2 text-xs text-slate-500">
                {preset.rempli
                  ? `${formatNombre(preset.nombre_lignes, 0)} ligne(s) · base ${formatNombre(preset.poussins_reference, 0)} poussins`
                  : 'Aucune donnée enregistrée.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Save}
                  onClick={() => enregistrerPreset(preset)}
                  disabled={!modifiable || traitement}
                  title={raisonDesactive || 'Enregistrer la base actuelle dans cet emplacement'}
                >
                  Enregistrer
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={FolderOpen}
                  onClick={() => chargerPreset(preset)}
                  disabled={!modifiable || traitement || !preset.rempli}
                  title={raisonDesactive || 'Charger ce preset'}
                >
                  Charger
                </Button>
                {preset.rempli && (
                  <button
                    type="button"
                    onClick={() => supprimerPreset(preset)}
                    disabled={!modifiable || traitement}
                    className="btn-icon text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                    aria-label={`Effacer le preset ${preset.emplacement}`}
                    title={raisonDesactive || 'Effacer ce preset'}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>

    <Card>
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-semibold text-slate-900">
          Paramètres du chiffre d’affaires et du bénéfice
        </h2>
        <p className="text-xs text-slate-500">
          Paramètres indépendants des références de dépenses. Utilisés pour estimer le chiffre
          d’affaires et le bénéfice dans la page Simulation.
        </p>
      </div>
      <div className="card-pad">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="simulation-ca-mortalite" className="label">
              Taux de mortalité cible (%)
            </label>
            <input
              id="simulation-ca-mortalite"
              type="number"
              min="0"
              max="100"
              step="0.1"
              className="input w-40"
              value={ca.tauxMortaliteCible}
              disabled={!modifiable}
              onChange={(event) =>
                setCa({ ...ca, tauxMortaliteCible: event.target.value })
              }
              onBlur={enregistrerCA}
            />
          </div>
          <div>
            <label htmlFor="simulation-ca-poids" className="label">
              Poids moyen à terme (kg)
            </label>
            <input
              id="simulation-ca-poids"
              type="number"
              min="0"
              max="20"
              step="0.01"
              className="input w-40"
              value={ca.poidsMoyenTerme}
              disabled={!modifiable}
              onChange={(event) => setCa({ ...ca, poidsMoyenTerme: event.target.value })}
              onBlur={enregistrerCA}
            />
          </div>
          <div>
            <label htmlFor="simulation-ca-prix" className="label">
              Prix de vente par kg
            </label>
            <input
              id="simulation-ca-prix"
              type="number"
              min="0"
              step="any"
              className="input w-40"
              value={ca.prixVenteKg}
              disabled={!modifiable}
              onChange={(event) => setCa({ ...ca, prixVenteKg: event.target.value })}
              onBlur={enregistrerCA}
            />
          </div>
        </div>
      </div>
    </Card>
    </div>
  );
}
