const mongoose = require('mongoose');

// Boîte e-mail branchée à l'administration (IMAP). Le mot de passe est chiffré
// (AES-256-GCM, voir app/inbox/vault.js) et n'est jamais renvoyé au navigateur.
const mailboxSchema = new mongoose.Schema({
  address: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  host: { type: String, required: true, trim: true, maxlength: 200 },
  port: { type: Number, default: 993 },
  user: { type: String, required: true, trim: true, maxlength: 254 },
  passEnc: { type: String, required: true, select: false },

  // Boîte partagée (visible par tous les administrateurs) ou réservée à qui l'a branchée.
  shared: { type: Boolean, default: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  // lecture : l'IA ne rédige rien ; brouillon : elle prépare ; auto : elle répond seule aux cas sûrs.
  mode: { type: String, enum: ['lecture', 'brouillon', 'auto'], default: 'brouillon' },
  hourlyCap: { type: Number, default: 15, min: 1, max: 100 },

  // Curseur de relève IMAP et verrou (une seule relève à la fois par boîte).
  uidValidity: { type: String, default: '' },
  lastUid: { type: Number, default: 0 },
  crashUid: { type: Number, default: 0 },       // message en cours d'analyse : sauté s'il interrompt la relève
  lockUntil: { type: Date, default: null },
  lastSyncAt: { type: Date, default: null },
  lastError: { type: String, default: '', maxlength: 300 },
}, { timestamps: true });

module.exports = mongoose.models.Mailbox || mongoose.model('Mailbox', mailboxSchema);
