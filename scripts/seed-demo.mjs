#!/usr/bin/env node
/**
 * Seeds realistic demo expenses (Dhaka, BDT) through the running API.
 *
 *   node scripts/seed-demo.mjs                 # seed http://localhost:3000
 *   node scripts/seed-demo.mjs --api <url>     # seed another API
 *   node scripts/seed-demo.mjs --undo          # delete everything this script created
 *
 * Existing categories/sub-categories are reused by name. Created ids are recorded in
 * scripts/.seed-demo.json so --undo only removes seeded rows, never your own data.
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const API = (args.includes('--api') ? args[args.indexOf('--api') + 1] : 'http://localhost:3000').replace(/\/$/, '');
const UNDO = args.includes('--undo');
const LEDGER = join(dirname(fileURLToPath(import.meta.url)), '.seed-demo.json');

const START = new Date(2026, 7, 25); // 25 Aug 2026: four salary cycles back
const NOW = new Date();
const UTC_OFFSET_HOURS = 6; // Asia/Dhaka

async function api(method, path, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(`${method} ${path} -> ${response.status} ${await response.text()}`);
  }
  return response.status === 204 ? undefined : response.json();
}

// ---------------------------------------------------------------- undo

if (UNDO) {
  if (!existsSync(LEDGER)) {
    console.log('Nothing to undo (no scripts/.seed-demo.json).');
    process.exit(0);
  }
  const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'));
  for (const id of ledger.expenses) await api('DELETE', `/expenses/${id}`).catch(() => {});
  for (const id of ledger.subCategories) {
    await api('DELETE', `/categories/sub-categories/${id}`).catch(() => {});
  }
  for (const id of ledger.categories) await api('DELETE', `/categories/${id}`).catch(() => {});
  unlinkSync(LEDGER);
  console.log(
    `Removed ${ledger.expenses.length} expenses, ${ledger.subCategories.length} sub-categories, ${ledger.categories.length} categories.`,
  );
  process.exit(0);
}

if (existsSync(LEDGER)) {
  console.error('Demo data already seeded. Run with --undo first to reseed.');
  process.exit(1);
}

// ---------------------------------------------------------------- categories

const CATEGORY_PLAN = [
  { name: 'Food', icon: 'restaurant', color: '#FD3C4A', subs: ['Groceries', 'Bazar', 'Restaurant', 'Tea & Snacks', 'Food delivery'] },
  // Matches the existing (misspelt) sub-category names so they get reused.
  { name: 'Transport', icon: 'bus', color: '#00A86B', subs: ['Rickshow', 'Pathao', 'Uner', 'Bus', 'CNG'] },
  { name: 'Bills & Utilities', icon: 'flash', color: '#FCAC0F', subs: ['Electricity', 'Internet', 'Mobile recharge', 'Gas', 'Water'] },
  { name: 'Rent', icon: 'home', color: '#7F3DFF', subs: [] },
  { name: 'Shopping', icon: 'bag-handle', color: '#E91E63', subs: ['Clothes', 'Household', 'Electronics'] },
  { name: 'Health', icon: 'medkit', color: '#00B8D9', subs: ['Medicine', 'Doctor'] },
  { name: 'Entertainment', icon: 'film', color: '#6554C0', subs: ['Subscriptions', 'Outing'] },
  { name: 'Family', icon: 'people', color: '#FF7A00', subs: ['Parents', 'Gifts'] },
];

const ledger = { categories: [], subCategories: [], expenses: [] };
const save = () => writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));

const existing = await api('GET', '/categories');
const ids = {}; // ids["Food/Groceries"] = { categoryId, subCategoryId }

for (const plan of CATEGORY_PLAN) {
  let category = existing.find((c) => c.name.toLowerCase() === plan.name.toLowerCase());
  if (!category) {
    category = await api('POST', '/categories', { name: plan.name, icon: plan.icon, color: plan.color });
    category.subCategories = [];
    ledger.categories.push(category.id);
  }
  ids[plan.name] = { categoryId: category.id };

  for (const subName of plan.subs) {
    let sub = category.subCategories.find((s) => s.name.toLowerCase() === subName.toLowerCase());
    if (!sub) {
      sub = await api('POST', `/categories/${category.id}/sub-categories`, { name: subName });
      if (!ledger.categories.includes(category.id)) ledger.subCategories.push(sub.id);
    }
    ids[`${plan.name}/${subName}`] = { categoryId: category.id, subCategoryId: sub.id };
  }
}
save();

// ---------------------------------------------------------------- expenses

// Deterministic randomness so every seed looks the same.
let seed = 20261218;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const chance = (p) => rand() < p;
const between = (min, max, step = 10) => Math.round((min + rand() * (max - min)) / step) * step;
const pick = (list) => list[Math.floor(rand() * list.length)];

const planned = [];
function add(day, hour, key, amount, note) {
  const [y, m, d] = [day.getFullYear(), day.getMonth(), day.getDate()];
  const minute = Math.floor(rand() * 60);
  const spentAt = new Date(Date.UTC(y, m, d, hour - UTC_OFFSET_HOURS, minute));
  if (spentAt > NOW) return;
  planned.push({ spentAt: spentAt.toISOString(), amount, note, ...ids[key] });
}

for (let day = new Date(START); day <= NOW; day.setDate(day.getDate() + 1)) {
  const date = day.getDate();
  const weekday = day.getDay(); // 5 = Friday (weekend), 6 = Saturday
  const workday = weekday !== 5 && weekday !== 6;

  // Daily life
  if (workday && chance(0.75)) add(day, 9, 'Transport/Rickshow', between(30, 70), pick(['Rickshaw to office', 'Rickshaw to bus stop', null]));
  if (workday && chance(0.55)) add(day, 18, 'Transport/Rickshow', between(30, 80), pick(['Rickshaw home', null]));
  if (workday && chance(0.3)) add(day, 8, 'Transport/Bus', between(20, 40, 5), pick(['Bus to Motijheel', 'Bus fare', null]));
  if (chance(0.2)) add(day, pick([10, 19, 21]), 'Transport/Pathao', between(120, 280), pick(['Pathao bike', 'Pathao to Gulshan', 'Pathao ride']));
  if (chance(0.08)) add(day, pick([11, 20]), 'Transport/Uner', between(350, 650), pick(['Uber to Dhanmondi', 'Uber - rainy day', 'Uber to airport road']));
  if (chance(0.07)) add(day, 15, 'Transport/CNG', between(200, 400), pick(['CNG to Mirpur', 'CNG to Old Dhaka']));

  if (chance(0.75)) add(day, pick([11, 16, 17]), 'Food/Tea & Snacks', between(20, 70, 5), pick(['Cha & singara', 'Tea with colleagues', 'Puri & cha', 'Coffee', null]));
  if (workday && chance(0.55)) add(day, 13, 'Food/Restaurant', between(150, 350), pick(['Office lunch', 'Lunch - Star Kabab', 'Kacchi lunch', 'Lunch with team']));
  if (chance(0.13)) add(day, 21, 'Food/Food delivery', between(350, 900), pick(['Foodpanda - biryani', 'Pizza night', 'Burger delivery', 'Foodpanda - Chinese']));

  // Weekly shopping
  if (weekday === 5) add(day, 10, 'Food/Bazar', between(900, 2500), pick(['Weekly bazar - fish & veg', 'Kawran bazar', 'Bazar - chicken & vegetables']));
  if (weekday === 2 && chance(0.6)) add(day, 19, 'Food/Bazar', between(300, 900), pick(['Vegetables', 'Eggs & vegetables', 'Fruits']));
  if (weekday === 6 && chance(0.7)) add(day, 17, 'Food/Groceries', between(1500, 4000), pick(['Shwapno groceries', 'Meena Bazar', 'Monthly rice & oil', 'Agora groceries']));
  if (weekday === 5 && chance(0.4)) add(day, 19, 'Entertainment/Outing', between(600, 2200), pick(['Dinner out with friends', 'Movie at Star Cineplex', 'Hatirjheel evening', 'Cafe hangout']));

  // Monthly bills
  if (date === 26) add(day, 10, 'Rent', 18000, 'House rent');
  if (date === 26) add(day, 11, 'Family/Parents', 10000, 'Sent to Ammu (bKash)');
  if (date === 27) add(day, 9, 'Bills & Utilities/Mobile recharge', pick([399, 499, 549]), 'GP internet pack');
  if (date === 3) add(day, 22, 'Entertainment/Subscriptions', 239, 'YouTube Premium');
  if (date === 5) add(day, 12, 'Bills & Utilities/Internet', 1200, 'Wi-Fi bill');
  if (date === 8) add(day, 12, 'Bills & Utilities/Gas', 1080, 'Titas gas bill');
  if (date === 10) add(day, 12, 'Bills & Utilities/Electricity', between(1100, 2300), 'DESCO prepaid recharge');
  if (date === 12) add(day, 12, 'Bills & Utilities/Water', 500, 'WASA water bill');
  if (date === 15) add(day, 22, 'Entertainment/Subscriptions', 199, 'Spotify');

  // Occasional
  if (chance(0.09)) add(day, 20, 'Health/Medicine', between(120, 900), pick(['Pharmacy - medicine', 'Napa & vitamins', 'Lazz Pharma']));
  if (chance(0.06)) add(day, 18, 'Shopping/Household', between(300, 1500), pick(['Detergent & soap', 'Kitchen items', 'Light bulbs', 'Cleaning supplies']));
  if (chance(0.03)) add(day, 17, 'Shopping/Clothes', between(1200, 4500), pick(['Aarong panjabi', 'Yellow - shirt', 'Shoes - Bata', 'Winter jacket']));
  if (chance(0.015)) add(day, 15, 'Family/Gifts', between(1000, 3000), pick(['Birthday gift', 'Wedding gift', 'Gift for niece']));
}

// One-offs that make the reports interesting
add(new Date(2026, 9, 14), 18, 'Health/Doctor', 1000, 'Doctor visit - Square Hospital');
add(new Date(2026, 10, 2), 16, 'Shopping/Electronics', 2650, 'Earbuds - Daraz');
add(new Date(2026, 11, 6), 19, 'Shopping/Electronics', 1850, 'Phone charger & cable');

planned.sort((a, b) => a.spentAt.localeCompare(b.spentAt));

let created = 0;
for (const expense of planned) {
  const body = { ...expense };
  if (!body.note) delete body.note;
  if (!body.subCategoryId) delete body.subCategoryId;
  const result = await api('POST', '/expenses', body);
  ledger.expenses.push(result.id);
  created += 1;
  if (created % 50 === 0) {
    save();
    process.stdout.write(`  ${created}/${planned.length}\n`);
  }
}
save();

const total = planned.reduce((sum, e) => sum + e.amount, 0);
console.log(
  `Seeded ${created} expenses (৳${total.toLocaleString('en-US')}) from ${START.toDateString()} to today, ` +
    `${ledger.categories.length} new categories, ${ledger.subCategories.length} new sub-categories.`,
);
console.log('Undo with: node scripts/seed-demo.mjs --undo');
