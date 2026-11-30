const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 6, select: false },
  role: { type: String, enum: ['admin', 'employee', 'client'], default: 'client' },
  phone: { type: String, default: '' },
  avatar: { type: String, default: '' },
  // Champs employé (RH / gestion d'équipe)
  poste: { type: String, default: '' },          // intitulé du poste (ex. « Chargé de prospection »)
  department: { type: String, default: '' },      // pôle (Commercial, Rédaction, Technique, Design…)
  hiredAt: { type: Date },                         // date d'entrée
  bio: { type: String, default: '' },              // note interne / compétences
  isActive: { type: Boolean, default: true },
  totpSecret: { type: String, default: '' },
  totpEnabled: { type: Boolean, default: false },
  lastLogin: { type: Date },
  // Date du dernier changement de mot de passe : les sessions ouvertes avant sont refusées.
  passwordChangedAt: { type: Date },
  // Invitation par e-mail : seule l'empreinte SHA-256 du jeton est stockée ; usage unique, 7 jours.
  inviteTokenHash: { type: String, default: '', select: false },
  inviteExpires: { type: Date },
  invitedAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.generateToken = function() {
  return jwt.sign(
    { id: this._id, role: this.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d', algorithm: 'HS256', issuer: 'pirabel-labs' }
  );
};

module.exports = mongoose.model('User', userSchema);
