import { formatDate, formatMontant, formatNombre } from './format.js';

function echapper(valeur) {
  return String(valeur ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lignesTexte(texte) {
  return String(texte || '')
    .split(/\r?\n/)
    .map((ligne) => ligne.trim())
    .filter(Boolean)
    .map((ligne) => `<div>${echapper(ligne)}</div>`)
    .join('');
}

function ligneDetail(label, valeur) {
  return `<tr>
    <td style="padding:1px 0;text-align:left;vertical-align:top;">${echapper(label)}</td>
    <td style="padding:1px 0;text-align:right;vertical-align:top;white-space:nowrap;">${echapper(
      valeur,
    )}</td>
  </tr>`;
}

const SEPARATEUR = '<div style="border-top:1px dashed #111;margin:6px 0;"></div>';
const CENTRE = 'text-align:center;';

/**
 * Construit le HTML du ticket de caisse d'une vente à partir du modèle
 * enregistré dans les paramètres. Le HTML est autonome (styles en ligne) pour
 * être utilisé tel quel dans l'aperçu et dans la fenêtre d'impression.
 */
export function construireTicketHtml({ vente, cycle, settings }) {
  const reglages = settings || {};
  const nom = String(reglages.ticket_nom || '').trim();
  const adresse = String(reglages.ticket_adresse || '').trim();
  const telephone = String(reglages.ticket_telephone || '').trim();
  const titre = String(reglages.ticket_titre || '').trim();
  const pied = String(reglages.ticket_pied || '').trim();

  const entete = [
    nom ? `<div style="font-size:16px;font-weight:700;">${echapper(nom)}</div>` : '',
    adresse ? `<div style="font-size:12px;">${lignesTexte(adresse)}</div>` : '',
    telephone
      ? `<div style="font-size:12px;">Tél. : ${echapper(telephone)}</div>`
      : '',
  ].join('');

  const lignesVente = [
    `<tr><td style="padding:1px 0;text-align:left;">Date</td><td style="padding:1px 0;text-align:right;white-space:nowrap;">${echapper(
      formatDate(vente?.date).replace(/\u00A0/g, ' '),
    )}</td></tr>`,
  ];

  if (reglages.ticket_afficher_client && vente?.client) {
    lignesVente.push(
      `<tr><td style="padding:1px 0;text-align:left;">Client</td><td style="padding:1px 0;text-align:right;white-space:nowrap;">${echapper(
        vente.client,
      )}</td></tr>`,
    );
  }
  if (cycle?.nom) {
    lignesVente.push(
      `<tr><td style="padding:1px 0;text-align:left;">Cycle</td><td style="padding:1px 0;text-align:right;white-space:nowrap;">${echapper(
        cycle.nom,
      )}</td></tr>`,
    );
  }

  const articles = [
    ligneDetail('Poids vendu', `${formatNombre(vente?.poids_kg, 2)} kg`),
    ligneDetail(
      'Prix au kg',
      formatMontant(vente?.prix_unitaire_kg, reglages),
    ),
  ];
  if (vente?.nombre_poulets !== null && vente?.nombre_poulets !== undefined) {
    articles.push(
      ligneDetail('Poulets', `${formatNombre(vente.nombre_poulets, 0)} sujets`),
    );
  }

  const paiement =
    reglages.ticket_afficher_paiement && vente
      ? `<div style="margin-top:4px;font-size:12px;">Paiement : <strong>${
          vente.paiement_effectue ? 'Payé' : 'Non payé'
        }</strong></div>`
      : '';

  const commentaire =
    reglages.ticket_afficher_commentaire && vente?.commentaire
      ? `<div style="margin-top:4px;font-size:11px;">Note : ${echapper(
          vente.commentaire,
        )}</div>`
      : '';

  return `<div style="width:72mm;max-width:100%;margin:0 auto;padding:6px 4px;box-sizing:border-box;font-family:'Courier New',Courier,monospace;font-size:12px;line-height:1.45;color:#111;background:#fff;">
    ${entete ? `<div style="${CENTRE}">${entete}</div>${SEPARATEUR}` : ''}
    ${titre ? `<div style="${CENTRE}font-size:13px;font-weight:700;letter-spacing:0.06em;">${echapper(titre)}</div>` : ''}
    <table style="width:100%;border-collapse:collapse;font-size:12px;">${lignesVente.join('')}</table>
    ${SEPARATEUR}
    <table style="width:100%;border-collapse:collapse;font-size:12px;">${articles.join('')}</table>
    ${SEPARATEUR}
    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="text-align:left;font-size:13px;font-weight:700;">TOTAL</td>
        <td style="text-align:right;font-size:15px;font-weight:700;white-space:nowrap;">${echapper(
          formatMontant(vente?.montant_total, reglages),
        )}</td>
      </tr>
    </table>
    ${paiement}
    ${commentaire}
    ${pied ? `${SEPARATEUR}<div style="${CENTRE}font-size:11px;">${lignesTexte(pied)}</div>` : ''}
  </div>`;
}

/** Ouvre la boîte d'impression du navigateur avec le ticket de la vente. */
export function imprimerTicket({ vente, cycle, settings }) {
  const contenu = construireTicketHtml({ vente, cycle, settings });
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const documentImpression = iframe.contentWindow.document;
  documentImpression.open();
  documentImpression.write(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Ticket de caisse</title><style>@page{margin:4mm;}body{margin:0;padding:0;background:#fff;}</style></head><body>${contenu}</body></html>`,
  );
  documentImpression.close();

  const lancer = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => iframe.remove(), 500);
    }
  };
  if (documentImpression.readyState === 'complete') {
    setTimeout(lancer, 60);
  } else {
    iframe.onload = lancer;
  }
}
