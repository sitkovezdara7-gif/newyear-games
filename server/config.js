const path = require('path');
const crypto = require('crypto');

const IS_PROD = process.env.NODE_ENV === 'production';

module.exports = {
  IS_PROD,
  PORT: parseInt(process.env.PORT || '3000', 10),
  JWT_SECRET: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  DB_PATH: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'app.db'),
  AVATAR_DIR: process.env.AVATAR_DIR || path.join(__dirname, '..', 'data', 'avatars')
};