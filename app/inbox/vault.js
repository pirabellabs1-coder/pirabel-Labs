// Chiffrement des mots de passe de boîtes mail (AES-256-GCM).
// La clé est dérivée d'un secret serveur (MAILBOX_KEY, à défaut JWT_SECRET) : une copie
// de la base seule ne permet pas de retrouver les mots de passe.
const crypto = require('crypto');

function key() {
  const secret = String(process.env.MAILBOX_KEY || process.env.JWT_SECRET || '').trim();
  if (!secret) throw new Error('Secret serveur absent : chiffrement impossible.');
  return Buffer.from(crypto.hkdfSync('sha256', secret, 'pirabel-labs', 'mailbox/v1', 32));
}

// L'adresse de la boîte est authentifiée avec le message : un mot de passe chiffré
// ne peut pas être recopié d'une boîte à une autre.
function seal(plain, address) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  c.setAAD(Buffer.from(String(address).toLowerCase()));
  const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), data.toString('base64')].join('.');
}

function open(sealed, address) {
  const [v, iv, tag, data] = String(sealed || '').split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Mot de passe chiffré illisible.');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAAD(Buffer.from(String(address).toLowerCase()));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
}

module.exports = { seal, open };
