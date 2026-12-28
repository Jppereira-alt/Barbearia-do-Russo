const bcrypt = require('bcryptjs');
const password = process.argv[2];
if (!password || password.length < 14) {
  console.error('Uso: node create-admin-hash.js "senha-com-pelo-menos-14-caracteres"');
  process.exit(1);
}
console.log(bcrypt.hashSync(password, 12));
