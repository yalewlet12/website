
const bcrypt = require('bcryptjs');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

rl.question('Enter a new admin password: ', (password) => {
  if (password.length < 12) {
    console.log('Password must be at least 12 characters.');
    rl.close();
    return;
  }

  const hash = bcrypt.hashSync(password, 12);

  console.log('\nYour password hash is:\n');
  console.log(hash);

  rl.close();
});
