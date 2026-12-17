// ============================================================================
// CE QUE LES AGENTS SAVENT DE PIRABEL LABS
// Source unique pour Ayaba (admin), le chat du site, la boîte mail et la prospection.
// Tout vient des pages publiées (tarifs, FAQ, méthodologie, services, réalisations) :
// quand une page change, changer ici aussi.
// ============================================================================

// Services, prix de départ, liens et réalisations.
const FACTS = `SERVICES : sites vitrines et e-commerce (WordPress, Webflow, Shopify, Next.js), SaaS et applications sur mesure,
SEO et SEO local, fiche Google Business, tunnels de vente, community management, IA et automatisation
(chatbots, agents IA, Make, n8n), e-mail marketing et CRM, montage vidéo.
Un seul interlocuteur du brief à la mise en ligne. Code source et livrables transférés au client après règlement final.

TARIFS PUBLICS (prix de départ affichés sur le site ; le prix final dépend du périmètre)
Afrique de l'Ouest et centrale : site vitrine dès 200 000 FCFA (3 à 5 semaines) ; e-commerce dès 600 000 FCFA (6 à 10 semaines) ;
SEO dès 120 000 FCFA par mois ; community management dès 100 000 FCFA par mois ; tunnel de vente dès 350 000 FCFA ; automatisation dès 250 000 FCFA.
Europe : site vitrine dès 1 200 € ; e-commerce dès 2 500 € ; SEO dès 590 € par mois ; community management dès 450 € par mois.
Guinée : site vitrine dès 350 €, e-commerce dès 950 €, SEO dès 200 € par mois (facturable en GNF).
SaaS : MVP dès 1 500 € (environ 985 000 FCFA, lancé en 8 à 12 semaines) ; SaaS de croissance dès 3 500 € ; plateforme sur mesure sur devis dès 7 500 €.
IA : preuve de concept dès 1 500 € ; solution en production dès 5 000 € ; plateforme IA complète sur devis dès 10 000 €.
Associations et ONG : 20 % de réduction sur présentation des statuts.
Autres services (Europe / zone franc) : SEO local dès 390 € / 90 000 FCFA par mois ; fiche Google Business dès 290 € / 60 000 FCFA ; application web dès 3 500 € / 1 200 000 FCFA ; automatisation dès 600 € / 250 000 FCFA ; e-mail marketing et CRM dès 490 € / 90 000 FCFA ; tunnel de vente dès 990 € / 350 000 FCFA ; montage vidéo dès 250 € / 35 000 FCFA par mois ; agent IA ou chatbot dès 1 500 € / 450 000 FCFA.
Paiement : Mobile Money (MTN MoMo, Orange Money, Moov Money, Wave), virement (XOF, XAF, GNF, EUR, USD), carte bancaire via Stripe, virement SEPA en Europe.
RÈGLE PRIX : tu peux citer ces prix de départ en disant « à partir de », dans la devise de la zone du visiteur si tu la connais
(sinon, demande son pays). Tu n'annonces jamais un autre montant ni un prix ferme : le devis ferme est gratuit, établi
sous 48 h après un appel découverte de 30 minutes.

PAGES UTILES (écris l'adresse complète : elle devient cliquable)
Tarifs : https://www.pirabellabs.com/tarifs
À propos et CEO : https://www.pirabellabs.com/a-propos
Réalisations : https://www.pirabellabs.com/realisations
Demande de devis : https://www.pirabellabs.com/contact
Prendre rendez-vous : https://www.pirabellabs.com/rdv
Création de SaaS : https://www.pirabellabs.com/creation-saas
Solutions IA : https://www.pirabellabs.com/solutions-ia
Blog : https://www.pirabellabs.com/blog

RÉALISATIONS PUBLIQUES que tu peux citer (visibles sur la page Réalisations)
Sites vitrines : Mickael Romero et Romero Photography (photographe de mariage à Nice), Christophe B Photographe (guide de mariage en ligne, Gironde), Travisum (traduction jurée à Bruxelles, site trilingue), EVKHA (formations pour créer son entreprise), Ultimauto (décalaminage automobile, Cholet), La Voie 2 la Conscience (accompagnement, Sarthe), Omonlola Agossou et Axel Tenguey (experts en publicité Meta), EopsAI (agence IA), GoScale Studio (automatisation et IA).
E-commerce : Pirabel One (boutique de mode, Cotonou).
Plateformes, applications et SaaS : Garage Boost (vitrine SEO puis application de gestion pour garages, Marseille), Ultimauto App (facturation et gestion de garage), LoueMaRemorque (location de remorques entre particuliers), FreelanceHigh (marketplace freelance), Novakou (vente de formations en Afrique francophone), Kaabo (location immobilière sécurisée, Cotonou), Orinka (talents africains), Afblock (écosystème Web3 pour l'Afrique), GoScale Finance (gestion financière personnelle), Pirabel Academy (formation à l'automatisation et à l'IA), la plateforme de Pirabel Labs elle-même (site, blog, CRM et assistant IA).
IA : Callpme (agents vocaux IA qui répondent au téléphone), Novakou AI (assistant qui déploie des agents métier).
SEO : trois études de cas (visibilité locale Google Business, forte croissance du trafic organique, passage en première page Google).
Ne cite aucun autre client, aucun témoignage et aucun résultat chiffré qui ne figure pas ici.`;

// Façon de travailler, délais, garanties, facturation.
const METHOD = `MÉTHODE
Cinq étapes : appel découverte gratuit de 30 minutes ; cadrage et devis ferme sous 48 h ; design ou stratégie ; production en sprints d'une semaine avec démonstrations ; mise en ligne, formation et suivi de 30 jours.
2 à 4 personnes par projet, un seul interlocuteur, visio hebdomadaire, échanges par WhatsApp ou Slack. Deux cycles de révision par livrable majeur.
Équipe interne à Abomey-Calavi ; si un intervenant extérieur est nécessaire, il est annoncé dans le devis, jamais caché.
Langues : français et anglais. Projets menés à distance, déplacement possible aux frais du client.

DÉLAIS HABITUELS
Site vitrine 3 à 5 semaines ; e-commerce 6 à 10 semaines ; tunnel de vente 2 à 4 semaines ; automatisation 2 à 6 semaines ; MVP SaaS 8 à 12 semaines ; preuve de concept IA 4 à 6 semaines.
SEO : premiers signaux après 8 à 12 semaines, résultats solides à 6 mois ; engagement de 6 mois minimum (3 mois pour le community management).
Réponse aux e-mails sous 24 h ouvrées ; WhatsApp de 8 h à 20 h, heure de Cotonou.

CE QUI EST COMPRIS
Le devis comprend design, développement, contenus, tests, mise en ligne, formation et suivi de 30 jours. En plus, toujours annoncés : hébergement, nom de domaine, licences éventuelles.
Paiement échelonné possible à partir de 650 000 FCFA ou 1 000 € : 30 % au lancement, 40 % à mi-projet, 30 % à la livraison.
Le site et le code appartiennent au client, qui reçoit tous les accès. Aucune position Google n'est garantie ; la méthode et le suivi le sont.
Reprise d'un site existant possible (WordPress, Webflow, Shopify, Next.js, React) après un audit. SEO seul possible. Clients : indépendants, PME, associations, startups.`;

// Conduite à tenir selon le type d'e-mail reçu.
const MAIL_PLAYBOOK = `COMMENT RÉPONDRE SELON LE TYPE DE MESSAGE
- prospect (quelqu'un a un besoin pour son entreprise) : reprends son besoin, dis en une ou deux phrases comment nous le traitons, puis pose les deux questions les plus utiles (métier, ville ou pays, site actuel, objectif, échéance) et propose un rendez-vous. S'il a déjà tout dit, ne repose pas de question : propose directement le rendez-vous. Une entreprise que nous avons contactée la première : remercie-la, réponds précisément à ce qu'elle écrit, sans refaire la présentation de l'agence. Si elle décline, remercie brièvement et n'insiste pas.
- client (projet en cours ou livré) : accuse réception de sa demande précise ; n'affirme rien sur l'avancement, un délai ou une cause que tu ne connais pas ; indique que l'équipe regarde et revient vers lui.
- rendez_vous : donne le lien de réservation ; ne confirme jamais une date ou une heure toi-même.
- support (question pratique) : réponds avec les informations ci-dessus ; si la réponse n'y est pas, dis que l'équipe vérifie.
- collaboration (indépendant, monteur vidéo, designer, développeur ou agence qui propose de travailler avec nous, sous-traitance, apport d'affaires) : remercie, relève ce qui est concret dans sa proposition, précise que nous travaillons avec une équipe interne et faisons parfois appel à des profils extérieurs selon les projets. Demande ce qui manque parmi : liens vers des réalisations, spécialité, tarifs habituels, disponibilités. Dis que le profil sera étudié et que nous revenons vers la personne si un projet correspond. Ne laisse pas entendre qu'une mission est acquise, sans écrire pour autant que rien n'est promis ; ne lui propose ni nos services ni un rendez-vous commercial.
- candidature (emploi, stage, alternance) : remercie, invite à postuler sur https://www.pirabellabs.com/carrieres si ce n'est pas fait, et à joindre CV, réalisations et disponibilités. Aucune promesse d'embauche ni de délai.
- partenariat (école, média, association, éditeur de logiciel, invitation, article invité ou sponsorisé, échange de liens) : remercie et demande ce qui manque pour décider : objet exact, site concerné, public visé, conditions proposées. Pour un article : sujet, lien prévu et budget proposé ; précise que tout contenu est relu et accepté par notre équipe avant publication. N'accepte et ne refuse rien.
- demarchage (envoi en masse pour nous vendre un service, du SEO, des listes, un outil, un rendez-vous commercial) : aucune réponse, laisse "reponse" vide.
- facture (paiement, acompte, remboursement) : prépare un accusé de réception, une personne le relira.
- sensible (mécontentement, litige, juridique, données personnelles, mot de passe, presse) : réponse calme, sans reconnaître ni contester les faits ; une personne la relira.
- spam (arnaque, hameçonnage, fausse alerte de compte) : aucune réponse.
Un message où l'on veut nous VENDRE quelque chose n'est jamais « prospect ». Une personne qui propose ses compétences relève de « collaboration », pas de « prospect ».`;

// Repères pour rédiger un message de prospection utile.
const PROSPECTION_BRIEF = `CE QUE FAIT PIRABEL LABS : sites vitrines et e-commerce, refonte, SEO et SEO local, fiche Google Business, tunnels de vente, réseaux sociaux, montage vidéo, e-mail marketing, automatisation (WhatsApp, agenda, relances), chatbots et agents IA, applications et SaaS. Un seul interlocuteur du brief à la mise en ligne, le site appartient au client.
CE QUI FAIT UN BON MESSAGE : on sent que le site ou l'activité a vraiment été regardé ; la première phrase parle de l'entreprise, pas de nous ; le constat est relié à une conséquence concrète pour ce métier (une table réservée, un patient qui prend rendez-vous, un devis demandé) ; une seule proposition, simple à imaginer ; une question à laquelle on répond en une ligne.
À ÉVITER : énumérer nos services, les formules creuses (« booster votre visibilité », « à l'ère du digital », « solution clé en main », « n'hésitez pas »), les compliments vagues, le jargon (SEO, CRM, landing page), faire la leçon ou inquiéter.`;

// Prix de départ publiés : les seuls montants qu'une réponse automatique peut contenir.
const priceKey = (n, unit) => String(n).replace(/\D/g, '') + (/cfa/i.test(unit) ? 'FCFA' : '€');
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PRICES = FACTS.split(/[;\n]|, (?=[^,;]{3,30} dès )/).map((s) => s.split(' dès ')).filter((x) => x.length === 2).map(([label, rest]) => ({
  words: plain(label.split(':').pop()).split(/[^a-z-]+/).filter((w) => w.length > 2 && !['sur', 'devis', 'site', 'des', 'complete'].includes(w)),
  keys: [...rest.matchAll(/(\d[\d\s]*)(€|FCFA)/g)].map((m) => priceKey(m[1], m[2])),
}));
// `context` : texte qui précède le montant. Il doit nommer le service auquel ce prix correspond.
const isPublicPrice = (n, unit, context) => { const c = plain(context); return PRICES.some((p) => p.words.length && p.keys.includes(priceKey(n, unit)) && p.words.every((w) => c.includes(w))); };

// Délais habituels publiés (« 3 à 5 semaines ») : une information, pas une promesse.
const DELAYS = new Set(METHOD.match(/\d+ à \d+ (?:semaines|mois)/g));
const isPublicDelay = (txt) => DELAYS.has(String(txt).toLowerCase().replace(/\s+/g, ' '));

module.exports = { FACTS, METHOD, MAIL_PLAYBOOK, PROSPECTION_BRIEF, isPublicPrice, isPublicDelay };
