// Fills the database with sample farmers and listings.
// Run with: npm run seed
// Screenshots and demos look dead on an empty database, so always seed first.

const bcrypt = require('bcryptjs');
const db = require('./database');

const farmers = [
  { name: 'Amina Yakubu',    email: 'amina@example.com',   phone: '08031122334', location: 'Jos, Plateau',      role: 'farmer' },
  { name: 'Emeka Nwosu',     email: 'emeka@example.com',   phone: '08052233445', location: 'Makurdi, Benue',    role: 'farmer' },
  { name: 'Salamatu Bello',  email: 'salamatu@example.com',phone: '08063344556', location: 'Kano, Kano',        role: 'farmer' },
  { name: 'Tunde Adeyemi',   email: 'tunde@example.com',   phone: '08074455667', location: 'Ilorin, Kwara',     role: 'farmer' },
  { name: 'Grace Dung',      email: 'grace@example.com',   phone: '08085566778', location: 'Barkin Ladi, Plateau', role: 'farmer' },
  { name: 'Chidi Okafor',    email: 'chidi@example.com',   phone: '08096677889', location: 'Abakaliki, Ebonyi', role: 'buyer'  },
];

// Each sample listing shows the photo that ships in public/images/produce.
// "Irish Potato" -> /images/produce/irish-potato.jpg
function samplePhoto(crop) {
  return `/images/produce/${crop.toLowerCase().replace(/\s+/g, '-')}.jpg`;
}

const listings = [
  { farmer: 1, crop: 'Irish Potato',  quantity: 40,  unit: 'bag',    price: 62000,  location: 'Jos, Plateau',
    description: 'Freshly harvested Nicola variety from the Vom highlands. Sorted, no bruising, bagged in 50kg jute sacks. Ready for pickup or park delivery.' },
  { farmer: 1, crop: 'Tomato',        quantity: 25,  unit: 'basket', price: 28000,  location: 'Jos, Plateau',
    description: 'Big-size UTC tomatoes picked this morning. Firm and dry, travels well to Abuja or Kaduna. Basket weighs about 45kg.' },
  { farmer: 2, crop: 'Yam',           quantity: 300, unit: 'tuber',  price: 4500,   location: 'Zaki Biam, Benue',
    description: 'Puna yam tubers straight from Zaki Biam market. Long, clean tubers averaging 4kg each. Bulk pricing from 100 tubers up.' },
  { farmer: 2, crop: 'Soybean',       quantity: 60,  unit: 'bag',    price: 78000,  location: 'Makurdi, Benue',
    description: 'Dried and winnowed soybean, moisture tested below 12%. Suitable for processors and feed millers. 100kg bags.' },
  { farmer: 3, crop: 'Onion',         quantity: 90,  unit: 'bag',    price: 55000,  location: 'Dawanau, Kano',
    description: 'Red creole onions cured for two weeks in open shade. Long shelf life, tight necks, minimal sprouting. Loading available at Dawanau.' },
  { farmer: 3, crop: 'Millet',        quantity: 120, unit: 'bag',    price: 47000,  location: 'Kano, Kano',
    description: 'Clean threshed millet, hand-sorted for stones. 100kg bags. Transport to any northern state can be arranged.' },
  { farmer: 4, crop: 'Maize',         quantity: 200, unit: 'bag',    price: 42000,  location: 'Ilorin, Kwara',
    description: 'White maize, sun-dried on tarpaulin and stored with no chemical treatment. Good for both feed and flour milling.' },
  { farmer: 4, crop: 'Cassava',       quantity: 35,  unit: 'bag',    price: 19000,  location: 'Ilorin, Kwara',
    description: 'Fresh cassava tubers, harvested to order. Best processed within two days. Price is per 60kg bag at farm gate.' },
  { farmer: 5, crop: 'Cabbage',       quantity: 50,  unit: 'crate',  price: 14500,  location: 'Barkin Ladi, Plateau',
    description: 'Dense green heads grown on the Plateau. Crated with leaves on to hold moisture during transport.' },
  { farmer: 5, crop: 'Carrot',        quantity: 30,  unit: 'bag',    price: 33000,  location: 'Barkin Ladi, Plateau',
    description: 'Washed carrots, uniform size, packed in ventilated bags. Regular weekly supply available on standing order.' },
  { farmer: 1, crop: 'Green Pepper',  quantity: 18,  unit: 'basket', price: 21000,  location: 'Jos, Plateau',
    description: 'Crisp green bell peppers for hotels and restaurants. Picked before full maturity so they hold for about a week.' },
  { farmer: 3, crop: 'Groundnut',     quantity: 45,  unit: 'bag',    price: 96000,  location: 'Kano, Kano',
    description: 'Shelled groundnut, kernel size medium to large, aflatoxin screened by the buyer co-op. 80kg bags.' },
];

async function seed() {
  // The schema is created here rather than on every import. A serverless cold
  // start should not pay for a DDL round trip before it can answer a request,
  // so `npm run seed` and `npm run migrate` are the only things that run it.
  console.log('Applying schema...');
  await db.migrate();

  console.log('Clearing old data...');
  // TRUNCATE rather than DELETE: it also resets the identity sequences, which
  // is what SQLite needed the sqlite_sequence delete for. CASCADE is required
  // because listings references users.
  await db.query('TRUNCATE listings, users RESTART IDENTITY CASCADE');

  // Every sample account uses the same password so it is easy to demo.
  const password_hash = bcrypt.hashSync('password123', 10);

  // The listings reference farmers by their position in the array above, so
  // the real ids Postgres assigns are collected as each row goes in.
  const ids = [];
  for (const f of farmers) {
    const { row } = await db.run(`
      INSERT INTO users (name, email, phone, password_hash, role, location)
      VALUES (?, ?, ?, ?, ?, ?)
      RETURNING id
    `, [f.name, f.email, f.phone, password_hash, f.role, f.location]);
    ids.push(row.id);
  }

  for (const l of listings) {
    await db.run(`
      INSERT INTO listings (farmer_id, crop, description, quantity, unit, price, location, image)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      ids[l.farmer - 1],
      l.crop,
      l.description,
      l.quantity,
      l.unit,
      l.price,
      l.location,
      samplePhoto(l.crop),
    ]);
  }

  console.log(`Seeded ${farmers.length} users and ${listings.length} listings, each with a photo.`);
  console.log('Log in with any sample email and the password: password123');
}

seed()
  .then(() => db.pool.end())
  .catch(async (err) => {
    console.error('Seed failed:', err.message);
    await db.pool.end();
    process.exit(1);
  });
