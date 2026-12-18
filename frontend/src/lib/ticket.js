import { jsPDF } from 'jspdf';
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
 * être utilisé tel quel dans l'aperçu des paramètres.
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

  const montantTotal = Number(vente?.montant_total) || 0;
  const montantPaye =
    vente?.montant_paye !== null && vente?.montant_paye !== undefined
      ? Number(vente.montant_paye)
      : vente?.paiement_effectue
        ? montantTotal
        : 0;
  const resteAPayer =
    vente?.reste_a_payer !== null && vente?.reste_a_payer !== undefined
      ? Math.max(Number(vente.reste_a_payer), 0)
      : Math.max(montantTotal - montantPaye, 0);
  const libellePaiement =
    resteAPayer <= 0.005
      ? 'Payé'
      : montantPaye > 0
        ? 'Paiement partiel'
        : 'Non payé';

  const paiement =
    reglages.ticket_afficher_paiement && vente
      ? `<div style="margin-top:4px;font-size:12px;">Paiement : <strong>${echapper(
          libellePaiement,
        )}</strong></div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">${ligneDetail(
      'Montant payé',
      formatMontant(montantPaye, reglages),
    )}${ligneDetail('Reste à payer', formatMontant(resteAPayer, reglages))}</table>`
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

// Dimensions du ticket PDF (mm) : largeur fixe 72 mm, hauteur ajustée au contenu.
const LARGEUR_MM = 72;
const MARGE_MM = 4;
const LARGEUR_CONTENU = LARGEUR_MM - MARGE_MM * 2;
const MM_PAR_PT = 0.352778;

function hauteurLigne(taille) {
  return taille * MM_PAR_PT * 1.4;
}

function textePdf(valeur) {
  return String(valeur ?? '').replace(/\u00A0/g, ' ');
}

/**
 * Exporte le ticket de caisse d'une vente en fichier PDF. La page a la largeur
 * du ticket (72 mm) et sa hauteur suit exactement le contenu.
 */
export function exporterTicketPdf({ vente, cycle, settings }) {
  const reglages = settings || {};
  const nom = String(reglages.ticket_nom || '').trim();
  const adresse = String(reglages.ticket_adresse || '').trim();
  const telephone = String(reglages.ticket_telephone || '').trim();
  const titre = String(reglages.ticket_titre || '').trim();
  const pied = String(reglages.ticket_pied || '').trim();

  const mesure = new jsPDF({ unit: 'mm', format: 'a4' });
  const primitives = [];
  let y = MARGE_MM;

  const decouper = (texte, taille, gras, largeur) => {
    mesure.setFont('courier', gras ? 'bold' : 'normal');
    mesure.setFontSize(taille);
    return mesure
      .splitTextToSize(textePdf(texte), largeur)
      .filter((ligne) => ligne !== '');
  };

  const ajouterTexte = (
    texte,
    { taille = 9, gras = false, align = 'left', charSpace = 0, largeur = LARGEUR_CONTENU } = {},
  ) => {
    const lignes = decouper(texte, taille, gras, largeur);
    const h = hauteurLigne(taille);
    for (const ligne of lignes) {
      const x =
        align === 'center' ? LARGEUR_MM / 2 : align === 'right' ? LARGEUR_MM - MARGE_MM : MARGE_MM;
      primitives.push({
        type: 'text',
        texte: ligne,
        x,
        y: y + taille * MM_PAR_PT * 0.85,
        taille,
        gras,
        align,
        charSpace,
      });
      y += h;
    }
  };

  const ajouterSeparateur = () => {
    y += 1.4;
    primitives.push({ type: 'separateur', y });
    y += 1.4;
  };

  const ajouterColonnes = (
    gauche,
    droite,
    { taille = 9, tailleDroite = taille, grasGauche = false, grasDroite = false } = {},
  ) => {
    const largeurGauche = LARGEUR_CONTENU * 0.5;
    const largeurDroite = LARGEUR_CONTENU - largeurGauche - 2;
    const lignesG = decouper(gauche, taille, grasGauche, largeurGauche);
    const lignesD = decouper(droite, tailleDroite, grasDroite, largeurDroite);
    const nombre = Math.max(lignesG.length, lignesD.length);
    for (let i = 0; i < nombre; i++) {
      const hGauche = hauteurLigne(taille);
      const hDroite = hauteurLigne(tailleDroite);
      if (lignesG[i]) {
        primitives.push({
          type: 'text',
          texte: lignesG[i],
          x: MARGE_MM,
          y: y + taille * MM_PAR_PT * 0.85,
          taille,
          gras: grasGauche,
          align: 'left',
          charSpace: 0,
        });
      }
      if (lignesD[i]) {
        primitives.push({
          type: 'text',
          texte: lignesD[i],
          x: LARGEUR_MM - MARGE_MM,
          y: y + tailleDroite * MM_PAR_PT * 0.85,
          taille: tailleDroite,
          gras: grasDroite,
          align: 'right',
          charSpace: 0,
        });
      }
      y += Math.max(hGauche, hDroite);
    }
  };

  if (nom) ajouterTexte(nom, { taille: 12, gras: true, align: 'center' });
  if (adresse) {
    for (const ligne of adresse
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)) {
      ajouterTexte(ligne, { taille: 9, align: 'center' });
    }
  }
  if (telephone) ajouterTexte(`Tél. : ${telephone}`, { taille: 9, align: 'center' });
  if (nom || adresse || telephone) ajouterSeparateur();

  if (titre) {
    ajouterTexte(titre, { taille: 10, gras: true, align: 'center', charSpace: 0.3 });
  }

  ajouterColonnes('Date', formatDate(vente?.date).replace(/\u00A0/g, ' '));
  if (reglages.ticket_afficher_client && vente?.client) {
    ajouterColonnes('Client', vente.client);
  }
  if (cycle?.nom) ajouterColonnes('Cycle', cycle.nom);
  ajouterSeparateur();

  ajouterColonnes('Poids vendu', `${formatNombre(vente?.poids_kg, 2)} kg`);
  ajouterColonnes('Prix au kg', formatMontant(vente?.prix_unitaire_kg, reglages));
  if (vente?.nombre_poulets !== null && vente?.nombre_poulets !== undefined) {
    ajouterColonnes('Poulets', `${formatNombre(vente.nombre_poulets, 0)} sujets`);
  }
  ajouterSeparateur();

  ajouterColonnes('TOTAL', formatMontant(vente?.montant_total, reglages), {
    taille: 10,
    tailleDroite: 11,
    grasGauche: true,
    grasDroite: true,
  });

  if (reglages.ticket_afficher_paiement && vente) {
    const montantTotal = Number(vente.montant_total) || 0;
    const montantPaye =
      vente.montant_paye !== null && vente.montant_paye !== undefined
        ? Number(vente.montant_paye)
        : vente.paiement_effectue
          ? montantTotal
          : 0;
    const resteAPayer =
      vente.reste_a_payer !== null && vente.reste_a_payer !== undefined
        ? Math.max(Number(vente.reste_a_payer), 0)
        : Math.max(montantTotal - montantPaye, 0);
    const libellePaiement =
      resteAPayer <= 0.005
        ? 'Payé'
        : montantPaye > 0
          ? 'Paiement partiel'
          : 'Non payé';
    ajouterColonnes('Paiement', libellePaiement, {
      taille: 9,
      grasDroite: true,
    });
    ajouterColonnes('Montant payé', formatMontant(montantPaye, reglages));
    ajouterColonnes('Reste à payer', formatMontant(resteAPayer, reglages), {
      taille: 9,
      grasDroite: resteAPayer > 0.005,
    });
  }
  if (reglages.ticket_afficher_commentaire && vente?.commentaire) {
    ajouterTexte(`Note : ${vente.commentaire}`, { taille: 8.5 });
  }
  if (pied) {
    ajouterSeparateur();
    for (const ligne of pied
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)) {
      ajouterTexte(ligne, { taille: 8.5, align: 'center' });
    }
  }

  const hauteur = Math.ceil((y + MARGE_MM) * 10) / 10;
  const doc = new jsPDF({
    unit: 'mm',
    format: [LARGEUR_MM, hauteur],
    orientation: 'portrait',
  });
  doc.setProperties({ title: 'Ticket de caisse', creator: 'Farmotic' });
  doc.setTextColor(17, 17, 17);
  doc.setDrawColor(17, 17, 17);

  for (const primitive of primitives) {
    if (primitive.type === 'separateur') {
      doc.setLineDashPattern([1, 1], 0);
      doc.setLineWidth(0.15);
      doc.line(MARGE_MM, primitive.y, LARGEUR_MM - MARGE_MM, primitive.y);
      doc.setLineDashPattern([], 0);
    } else {
      doc.setFont('courier', primitive.gras ? 'bold' : 'normal');
      doc.setFontSize(primitive.taille);
      doc.setCharSpace(primitive.charSpace || 0);
      doc.text(primitive.texte, primitive.x, primitive.y, { align: primitive.align });
      doc.setCharSpace(0);
    }
  }

  const identifiant = vente?.id ? `-${vente.id}` : '';
  doc.save(`ticket-caisse${identifiant}.pdf`);
}
