// Creates one test account per role and some courses. Safe to run more than once.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from './config.js';
import { Course, User } from './models.js';

const password = process.env.SEED_PASSWORD;
if (!password || password.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters)');

await mongoose.connect(config.mongoUri);
const passwordHash = await bcrypt.hash(password, 10);

const accounts = {};
for (const role of ['admin', 'instructor', 'student']) {
  accounts[role] = await User.findOneAndUpdate(
    { email: `${role}@coursehub.test` },
    { name: `Demo ${role}`, role, passwordHash, isBlocked: false },
    { upsert: true, new: true }
  );
}

const samples = [
  ['JavaScript from Zero', 'Programming', 500, 30],
  ['React for Beginners', 'Web Development', 1200, 25],
  ['Node and Express APIs', 'Web Development', 1500, 20],
  ['MongoDB Essentials', 'Data', 900, 20],
  ['UI Design Basics', 'Design', 700, 15],
  ['Spoken English Practice', 'Language', 600, 2],
  ['Git and GitHub Workshop', 'Programming', 300, 40],
  ['Next.js in Practice', 'Web Development', 1800, 20],
];

for (const [title, category, price, seats] of samples) {
  await Course.updateOne(
    { title },
    {
      $setOnInsert: {
        category,
        price,
        seats,
        description: `A beginner-friendly course: ${title}. Learn by building small, practical examples.`,
        instructor: accounts.instructor._id,
      },
    },
    { upsert: true }
  );
}

console.log('Seeded admin@, instructor@ and student@coursehub.test');
await mongoose.disconnect();
