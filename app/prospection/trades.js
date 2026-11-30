'use strict';
// Métiers des prospects : reconnus à partir des étiquettes OpenStreetMap (ou, à défaut, du nom),
// avec pour chaque famille des idées concrètes d'automatisation / d'IA et une proposition web.
// Les idées ne contiennent aucun chiffre : l'IA ne peut citer que des faits vérifiés.

// Étiquette OSM (valeur) -> [singulier, pluriel, famille]
const OSM_LABELS = {
  restaurant: ['restaurant', 'restaurants', 'restaurant'],
  fast_food: ['restaurant rapide', 'restaurants rapides', 'restaurant'],
  cafe: ['café', 'cafés', 'restaurant'],
  bar: ['bar', 'bars', 'restaurant'],
  pub: ['pub', 'pubs', 'restaurant'],
  nightclub: ['discothèque', 'discothèques', 'restaurant'],
  hotel: ['hôtel', 'hôtels', 'hebergement'],
  guest_house: ['maison d’hôtes', 'maisons d’hôtes', 'hebergement'],
  hostel: ['auberge', 'auberges', 'hebergement'],
  clinic: ['clinique', 'cliniques', 'sante'],
  doctors: ['cabinet médical', 'cabinets médicaux', 'sante'],
  doctor: ['cabinet médical', 'cabinets médicaux', 'sante'],
  hospital: ['établissement de santé', 'établissements de santé', 'sante'],
  dentist: ['cabinet dentaire', 'cabinets dentaires', 'sante'],
  physiotherapist: ['cabinet de kinésithérapie', 'cabinets de kinésithérapie', 'sante'],
  pharmacy: ['pharmacie', 'pharmacies', 'pharmacie'],
  optician: ['opticien', 'opticiens', 'commerce'],
  hairdresser: ['salon de coiffure', 'salons de coiffure', 'beaute'],
  beauty: ['institut de beauté', 'instituts de beauté', 'beaute'],
  car_repair: ['garage', 'garages', 'auto'],
  car: ['concession automobile', 'concessions automobiles', 'auto'],
  estate_agent: ['agence immobilière', 'agences immobilières', 'immobilier'],
  lawyer: ['cabinet d’avocats', 'cabinets d’avocats', 'pro'],
  notary: ['étude notariale', 'études notariales', 'pro'],
  accountant: ['cabinet comptable', 'cabinets comptables', 'pro'],
  insurance: ['agence d’assurance', 'agences d’assurance', 'pro'],
  bank: ['agence bancaire', 'agences bancaires', 'pro'],
  bakery: ['boulangerie', 'boulangeries', 'alimentation'],
  pastry: ['pâtisserie', 'pâtisseries', 'alimentation'],
  confectionery: ['confiserie', 'confiseries', 'alimentation'],
  supermarket: ['supermarché', 'supermarchés', 'alimentation'],
  convenience: ['épicerie', 'épiceries', 'alimentation'],
  grocery: ['épicerie', 'épiceries', 'alimentation'],
  butcher: ['boucherie', 'boucheries', 'alimentation'],
  clothes: ['boutique de vêtements', 'boutiques de vêtements', 'commerce'],
  shoes: ['magasin de chaussures', 'magasins de chaussures', 'commerce'],
  furniture: ['magasin de meubles', 'magasins de meubles', 'commerce'],
  florist: ['fleuriste', 'fleuristes', 'commerce'],
  jewelry: ['bijouterie', 'bijouteries', 'commerce'],
  electronics: ['magasin d’électronique', 'magasins d’électronique', 'commerce'],
  mobile_phone: ['boutique de téléphonie', 'boutiques de téléphonie', 'commerce'],
  school: ['école', 'écoles', 'education'],
  college: ['établissement d’enseignement', 'établissements d’enseignement', 'education'],
  language_school: ['école de langues', 'écoles de langues', 'education'],
  driving_school: ['auto-école', 'auto-écoles', 'education'],
  educational_institution: ['organisme de formation', 'organismes de formation', 'education'],
  fitness_centre: ['salle de sport', 'salles de sport', 'sport'],
  sports_centre: ['centre sportif', 'centres sportifs', 'sport'],
};
const KEY_DEFAULTS = {
  shop: ['commerce', 'commerces', 'commerce'],
  office: ['entreprise', 'entreprises', 'pro'],
  healthcare: ['établissement de santé', 'établissements de santé', 'sante'],
  tourism: ['établissement touristique', 'établissements touristiques', 'hebergement'],
  amenity: ['entreprise', 'entreprises', 'generique'],
  leisure: ['établissement de loisirs', 'établissements de loisirs', 'sport'],
};

// Repli sur le nom (fiches anciennes sans étiquette OSM) : motif sans accents -> étiquette.
const NAME_HINTS = [
  [/boulang/, 'bakery'], [/patiss/, 'pastry'], [/pharma/, 'pharmacy'], [/optic|lunett/, 'optician'],
  [/restau|pizz|brasserie|bistro|trattoria|sushi|grill|burger|kebab/, 'restaurant'], [/\bcafe\b|coffee/, 'cafe'],
  [/hotel|hostel|auberge|chambres? d.?hotes/, 'hotel'], [/coiff|barber|hair/, 'hairdresser'],
  [/beaute|beauty|esthet|\bspa\b|onglerie|nail/, 'beauty'], [/garage|carross|mecani/, 'car_repair'],
  [/clinique|medic|sante|\bdr\b|docteur/, 'clinic'], [/dentist|dentaire/, 'dentist'], [/kine|physio/, 'physiotherapist'],
  [/auto.?ecole/, 'driving_school'], [/ecole|school|lycee|college|academ|formation|institut/, 'school'],
  [/immo/, 'estate_agent'], [/avocat|lawyer/, 'lawyer'], [/notaire|notari/, 'notary'], [/compta|expert.?compt|fiduciaire/, 'accountant'],
  [/assur/, 'insurance'], [/gym|fitness|crossfit|musculation/, 'fitness_centre'], [/fleur/, 'florist'], [/bijou/, 'jewelry'],
  [/boucher/, 'butcher'], [/epicer|alimentation|market|superette/, 'convenience'],
];

const FAMILIES = {
  restaurant: {
    ideas: [
      'des réservations et des commandes prises automatiquement sur WhatsApp, avec une confirmation envoyée au client',
      'des réponses soignées aux avis Google, préparées par un assistant IA puis validées par vous en un clic',
    ],
    web: 'un site rapide avec votre carte, vos horaires et la réservation en ligne',
  },
  hebergement: {
    ideas: [
      'un assistant qui répond jour et nuit aux questions des voyageurs, dans leur langue',
      'l’envoi automatique des informations d’arrivée avant le séjour, puis d’une demande d’avis après le départ',
    ],
    web: 'un site avec la réservation directe, sans commission de plateforme',
  },
  sante: {
    ideas: [
      'la prise de rendez-vous en ligne avec des rappels automatiques, pour limiter les rendez-vous manqués',
      'un assistant qui répond aux questions pratiques des patients (horaires, accès, documents à apporter)',
    ],
    web: 'un site clair avec la prise de rendez-vous en ligne',
  },
  pharmacie: {
    ideas: [
      'la réservation de produits en ligne, avec une confirmation automatique quand la commande est prête',
      'un assistant qui répond aux questions fréquentes (horaires, disponibilité, services) sur WhatsApp',
    ],
    web: 'un site avec vos services, vos horaires et la réservation de produits',
  },
  beaute: {
    ideas: [
      'la réservation en ligne de vos prestations, avec des rappels automatiques la veille du rendez-vous',
      'des relances automatiques pour inviter vos clients à reprendre rendez-vous et à laisser un avis',
    ],
    web: 'un site avec vos prestations, vos tarifs et la réservation en ligne',
  },
  commerce: {
    ideas: [
      'un catalogue en ligne relié à WhatsApp, pour que vos clients commandent ou réservent un produit en quelques secondes',
      'des messages automatiques à vos clients fidèles (nouveautés, retour en stock, offres) par e-mail ou WhatsApp',
    ],
    web: 'une boutique en ligne simple, adaptée au téléphone',
  },
  alimentation: {
    ideas: [
      'la commande à l’avance avec retrait en magasin, confirmée automatiquement au client',
      'des messages automatiques à vos clients fidèles (produits du jour, commandes pour les fêtes)',
    ],
    web: 'un site avec vos produits, vos horaires et la commande à l’avance',
  },
  education: {
    ideas: [
      'des inscriptions et des paiements en ligne, avec des relances automatiques des dossiers incomplets',
      'un assistant qui répond aux questions des familles ou des apprenants (dates, documents, tarifs)',
    ],
    web: 'un site clair pour présenter vos formations et recevoir les inscriptions',
  },
  auto: {
    ideas: [
      'la prise de rendez-vous en ligne et des rappels automatiques pour l’entretien de vos clients',
      'des demandes de devis reçues en ligne puis suivies automatiquement jusqu’à la réponse du client',
    ],
    web: 'un site avec vos prestations et la prise de rendez-vous en ligne',
  },
  immobilier: {
    ideas: [
      'un assistant qui qualifie les demandes à toute heure et propose des créneaux de visite',
      'l’envoi automatique des nouveaux biens aux clients dont les critères correspondent',
    ],
    web: 'un site avec vos biens à jour et des demandes de visite en ligne',
  },
  pro: {
    ideas: [
      'le tri et la réponse automatique aux demandes reçues par e-mail, avec une prise de rendez-vous en ligne',
      'l’automatisation des relances (devis, factures, documents manquants) pour gagner du temps chaque semaine',
    ],
    web: 'un site clair qui présente votre expertise et facilite la prise de contact',
  },
  sport: {
    ideas: [
      'des inscriptions et des abonnements en ligne, avec des relances automatiques avant l’échéance',
      'un assistant qui répond aux questions fréquentes (planning, cours, tarifs) sur WhatsApp',
    ],
    web: 'un site avec votre planning et l’inscription en ligne',
  },
  generique: {
    ideas: [
      'des réponses automatiques aux demandes fréquentes sur WhatsApp ou par e-mail, pour ne plus laisser un client sans réponse',
      'des relances automatiques de vos devis et de vos clients, sans y passer vos soirées',
    ],
    web: 'un site clair qui présente vos services et facilite la prise de contact',
  },
};

function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

// category : « cle=valeur » posé à la découverte OSM (ex. « amenity=restaurant »), ou vide.
function tradeOf(p) {
  const cat = String((p && p.category) || '');
  const [key, value] = cat.includes('=') ? cat.split('=') : ['', cat];
  let row = OSM_LABELS[value] || (key && KEY_DEFAULTS[key]) || null;
  if (!row) {
    const n = plain(p && p.name);
    const hit = NAME_HINTS.find(([rx]) => rx.test(n));
    if (hit) row = OSM_LABELS[hit[1]];
  }
  const [one, many, family] = row || ['', '', 'generique'];
  const fam = FAMILIES[family] || FAMILIES.generique;
  return { one, many, family, ideas: fam.ideas, web: fam.web };
}

// Étiquette OSM la plus parlante d'un élément Overpass.
function osmCategory(tags) {
  const t = tags || {};
  for (const k of ['amenity', 'shop', 'healthcare', 'tourism', 'leisure', 'office']) {
    if (t[k]) return (k + '=' + String(t[k]).split(';')[0].trim()).slice(0, 60);
  }
  return '';
}

module.exports = { tradeOf, osmCategory, FAMILIES };
