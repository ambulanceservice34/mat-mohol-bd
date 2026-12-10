// Mat Mohol BD — Vercel Serverless API powered by Supabase PostgreSQL & Storage
// Zero external dependencies (Node.js 20+ built-in fetch & crypto)

const crypto = require('crypto');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/^\uFEFF/, '').trim().replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').replace(/^\uFEFF/, '').trim();

let seededOnce = false;

/* ---------------- Crypto & Helpers ---------------- */
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const dk = crypto.pbkdf2Sync(password, salt, 120000, 32, 'sha256').toString('hex');
  return `${salt}$${dk}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes('$')) return false;
  const [salt, expected] = stored.split('$', 2);
  const actual = hashPassword(password, salt).split('$', 2)[1];
  try {
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

function sendJson(res, data, status = 200) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

/* ---------------- Supabase PostgREST Helper ---------------- */
async function sb(path, { method = 'GET', body = null, prefer = '' } = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    throw new Error('Supabase environment variables (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) are not configured.');
  }
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json'
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  if (!res.ok) {
    const msg = (json && (json.message || json.error || json.details)) || `Supabase error (${res.status})`;
    throw new Error(msg);
  }
  return json;
}

/* ---------------- Seed Data (Exact 8 Official Categories, 24 Products, 5 Gateways) ---------------- */
const SEED_CATEGORIES = [
  { name: 'Door Mat', slug: 'Door Mat', subtitle: 'Heavy-duty & velvet non-slip door mats from ৳350', image_url: 'assets/products/doormat-charcoal-rose.jpg', sort_order: 1 },
  { name: 'Flower Mat', slug: 'Flower Mat', subtitle: 'Botanical & blooming floral mats from ৳330', image_url: 'assets/products/clean-floral-doormat-royal.jpg', sort_order: 2 },
  { name: 'Floor Mat', slug: 'Floor Mat', subtitle: 'Soft foldable & Persian floor mats from ৳550', image_url: 'assets/products/carpet-turquoise-room.jpg', sort_order: 3 },
  { name: 'Bed Sheet Runner', slug: 'Bed Sheet Runner', subtitle: 'Velvet & woven bedside and bed runners', image_url: 'assets/products/clean-bedside-runner.jpg', sort_order: 4 },
  { name: 'Premium Carpets & Mats', slug: 'Premium Carpets & Mats', subtitle: 'Velvet + Felt dot-coated luxury carpets', image_url: 'assets/products/carpet-navy-room.jpg', sort_order: 5 },
  { name: 'Dining Table Mat Set', slug: 'Dining Table Mat Set', subtitle: '6+1 & 7-piece floral, woven & waterproof sets', image_url: 'assets/products/round-table-mat-floral.jpg', sort_order: 6 },
  { name: 'Kitchen Mat', slug: 'Kitchen Mat', subtitle: '2-piece Crystal Velvet kitchen mat sets', image_url: 'assets/products/clean-kitchen-mat-2pc.jpg', sort_order: 7 },
  { name: 'Prayer Mat', slug: 'Prayer Mat', subtitle: '80×120cm premium velvet জায়নামাজ', image_url: 'assets/products/clean-prayer-mat-emerald.jpg', sort_order: 8 }
];

const NEW_MEDIA_PRODUCTS = [
  { id: 'mm-21', name: 'Royal Navy Lattice Medallion — Lifestyle Carpet (80×140cm · Velvet + Anti-Slip)', short_name: 'Royal Navy Lattice Carpet', badge: 'No. 1 Best Seller', tabs_json: ['bestsellers', 'new', 'washable'], category: 'Premium Carpets & Mats', style: 'Traditional', color: 'Blue', room: 'Living Room', washable: true, rating: 5.0, reviews: 214, min_price: 1290, max_price: 4450, compare_at: 1650, discount_label: '22% off', thickness: '10mm Plush Velvet', weight: '2,100 gsm', material: 'Royal Navy Velvet Lattice Medallion · Anti-Slip Dot Backing · Reinforced Border', origin: 'Mat Mohol BD · Signature Living', image_url: 'assets/products/carpet-navy-room.jpg', room_image_url: 'assets/products/carpet-navy-flat.jpg', sizes_json: [{ label: '80 × 140cm (2.62 × 4.59 ft)', price: 1290 }, { label: '120 × 170cm', price: 2250 }, { label: '160 × 230cm', price: 3350 }, { label: '200 × 290cm', price: 4450 }], stock: 45, status: 'published' },
  { id: 'mm-22', name: 'Midnight Black Lattice Medallion — Premium Carpet (80×140cm · Velvet + Anti-Slip)', short_name: 'Midnight Black Lattice Carpet', badge: 'New Arrival', tabs_json: ['new', 'bestsellers', 'washable'], category: 'Premium Carpets & Mats', style: 'Traditional', color: 'Multi', room: 'Living Room', washable: true, rating: 5.0, reviews: 138, min_price: 1290, max_price: 3950, compare_at: 1600, discount_label: '19% off', thickness: '10mm Velvet + Felt', weight: '2,000 gsm', material: 'Midnight Black Velvet Lattice Pile with Anti-Slip Dot Backing & Stitched Edge', origin: 'Mat Mohol BD · Imported Collection', image_url: 'assets/products/carpet-black-room.jpg', room_image_url: 'assets/products/carpet-black-backing.jpg', sizes_json: [{ label: '80 × 140cm (2.62 × 4.59 ft)', price: 1290 }, { label: '120 × 170cm', price: 2190 }, { label: '160 × 230cm', price: 3350 }, { label: '200 × 290cm', price: 3950 }], stock: 38, status: 'published' },
  { id: 'mm-23', name: 'Sky Turquoise Baroque Medallion — Floor Mat (80×140cm · Velvet + Anti-Slip)', short_name: 'Sky Turquoise Baroque Carpet', badge: 'New Arrival', tabs_json: ['new', 'bestsellers', 'washable'], category: 'Floor Mat', style: 'Vintage', color: 'Blue', room: 'Living Room', washable: true, rating: 4.9, reviews: 152, min_price: 1290, max_price: 4450, compare_at: 1600, discount_label: '19% off', thickness: '10mm Plush Velvet', weight: '2,050 gsm', material: 'Sky Turquoise & Gold Baroque Velvet Pile · Anti-Slip Dot Coating · Washable', origin: 'Mat Mohol BD · Signature Living', image_url: 'assets/products/carpet-turquoise-room.jpg', room_image_url: 'assets/products/carpet-turquoise-backing.jpg', sizes_json: [{ label: '80 × 140cm (2.62 × 4.59 ft)', price: 1290 }, { label: '120 × 170cm', price: 2250 }, { label: '160 × 230cm', price: 3350 }, { label: '200 × 290cm', price: 4450 }], stock: 36, status: 'published' },
  { id: 'mm-24', name: 'Charcoal Embossed Rose & Leaf — Heavy-Duty Door Mat (40×60cm)', short_name: 'Charcoal Embossed Rose Doormat', badge: 'New Arrival', tabs_json: ['new', 'bestsellers', 'doormats', 'washable'], category: 'Door Mat', style: 'Scandi', color: 'Multi', room: 'Hallway', washable: true, rating: 4.9, reviews: 124, min_price: 350, max_price: 980, compare_at: 450, discount_label: '22% off', thickness: '9mm 3D Embossed', weight: '1,550 gsm', material: '3D Embossed Charcoal Rose & Leaf Dirt-Trapping Pile with Heavy Non-Slip Base', origin: 'Mat Mohol BD · Entryway Edit', image_url: 'assets/products/doormat-charcoal-rose.jpg', room_image_url: 'assets/products/clean-floral-doormat-royal.jpg', sizes_json: [{ label: '40 × 60cm (Single)', price: 350 }, { label: '50 × 80cm (Wide Entry)', price: 540 }, { label: '40 × 60cm (Pack of 3)', price: 980 }], stock: 85, status: 'published' }
];

const SEED_PRODUCTS = [
  ...NEW_MEDIA_PRODUCTS,
  { id: 'mm-01', name: 'Deep Maroon Lattice Medallion — Premium Carpet (80×140cm · Velvet + Anti-Slip)', short_name: 'Deep Maroon Lattice Carpet', badge: 'No. 1 Best Seller', tabs_json: ['new', 'bestsellers', 'washable'], category: 'Premium Carpets & Mats', style: 'Traditional', color: 'Red', room: 'Living Room', washable: true, rating: 4.9, reviews: 184, min_price: 1250, max_price: 3850, compare_at: 1550, discount_label: '19% off', thickness: '10mm Velvet + Felt', weight: '1,950 gsm', material: 'Velvet + Felt Fabric with Heavy Anti-Slip Dot Backing & Overlock Edge', origin: 'Mat Mohol BD · Imported Collection', image_url: 'assets/products/carpet-maroon-room.jpg', room_image_url: 'assets/products/carpet-maroon-backing.jpg', sizes_json: [{ label: '80 × 140cm (2.62 × 4.59 ft)', price: 1250 }, { label: '120 × 170cm', price: 2150 }, { label: '160 × 230cm', price: 3250 }, { label: '200 × 290cm', price: 3850 }], stock: 42, status: 'published' },
  { id: 'mm-02', name: 'Ivory & Antique Gold Royal Velvet — Premium Carpet', short_name: 'Ivory & Gold Premium Carpet', badge: 'Best Seller', tabs_json: ['bestsellers', 'washable'], category: 'Premium Carpets & Mats', style: 'Vintage', color: 'Cream', room: 'Living Room', washable: true, rating: 4.9, reviews: 146, min_price: 1290, max_price: 3650, compare_at: null, discount_label: null, thickness: '10mm Soft Pile', weight: '1,900 gsm', material: 'Premium Soft Velvet + Anti-Slip Dotted Backing', origin: 'Mat Mohol BD · RH Home Center', image_url: 'assets/products/clean-premium-carpet-royal-gold.jpg', room_image_url: 'assets/products/clean-premium-carpet-crimson.jpg', sizes_json: [{ label: '80 × 140cm', price: 1290 }, { label: '120 × 180cm', price: 2290 }, { label: '160 × 230cm', price: 3650 }], stock: 35, status: 'published' },
  { id: 'mm-03', name: 'Foldable Beige & Maroon Velvet+Cloth — Floor Mat (50×80cm)', short_name: 'Velvet+Cloth Floor Mat 50×80', badge: '৳550 Deal', tabs_json: ['bestsellers', 'washable'], category: 'Floor Mat', style: 'Traditional', color: 'Beige', room: 'Bedroom', washable: true, rating: 4.8, reviews: 218, min_price: 550, max_price: 1150, compare_at: 700, discount_label: '21% off', thickness: '8mm Foldable', weight: '1,450 gsm', material: 'Imported Velvet + Cloth · Soft, Foldable & Easy to Wash', origin: 'Mat Mohol BD · Direct Import', image_url: 'assets/products/clean-premium-carpet-beige-foldable.jpg', room_image_url: 'assets/products/clean-premium-carpet-royal-gold.jpg', sizes_json: [{ label: '50 × 80cm', price: 550 }, { label: '60 × 120cm', price: 850 }, { label: '80 × 140cm', price: 1150 }], stock: 60, status: 'published' },
  { id: 'mm-04', name: 'Emerald & Gold Royal Medallion — Premium Carpet', short_name: 'Emerald Royal Premium Carpet', badge: 'New Arrival', tabs_json: ['new'], category: 'Premium Carpets & Mats', style: 'Traditional', color: 'Green', room: 'Living Room', washable: true, rating: 4.9, reviews: 92, min_price: 1350, max_price: 3450, compare_at: null, discount_label: null, thickness: '10mm', weight: '1,950 gsm', material: 'High-Density Velvet Pile with Non-Slip Base', origin: 'Mat Mohol BD · RH Home Center', image_url: 'assets/products/clean-premium-carpet-emerald.jpg', room_image_url: 'assets/products/lifestyle-carpet-blue.jpg', sizes_json: [{ label: '80 × 140cm', price: 1350 }, { label: '120 × 170cm', price: 2350 }, { label: '160 × 230cm', price: 3450 }], stock: 28, status: 'published' },
  { id: 'mm-05', name: 'Royal Burgundy & Navy Botanical — Flower Mat', short_name: 'Royal Botanical Flower Mat', badge: 'New Arrival', tabs_json: ['new', 'doormats', 'washable'], category: 'Flower Mat', style: 'Vintage', color: 'Red', room: 'Hallway', washable: true, rating: 4.9, reviews: 168, min_price: 330, max_price: 650, compare_at: 420, discount_label: '21% off', thickness: '8mm Anti-Slip', weight: '1,400 gsm', material: 'Soft Absorbent Floral Woven Pile with Anti-Slip Rubber Base', origin: 'Mat Mohol BD · Entryway Edit', image_url: 'assets/products/clean-floral-doormat-royal.jpg', room_image_url: 'assets/products/clean-floral-doormat-rose.jpg', sizes_json: [{ label: '40 × 60cm', price: 330 }, { label: '50 × 80cm', price: 520 }, { label: 'Combo of 2 (40×60cm)', price: 650 }], stock: 95, status: 'published' },
  { id: 'mm-06', name: 'Blush Rose & Sage Garden — Flower Mat (40×60cm)', short_name: 'Blush Rose Flower Mat', badge: '৳330 Deal', tabs_json: ['bestsellers', 'doormats', 'washable'], category: 'Flower Mat', style: 'Vintage', color: 'Pink', room: 'Hallway', washable: true, rating: 4.9, reviews: 245, min_price: 330, max_price: 950, compare_at: 400, discount_label: '18% off', thickness: '8mm Rollable', weight: '1,350 gsm', material: 'Soft & Highly Absorbent Micro-Surface · Non-Slip Backside', origin: 'Mat Mohol BD · Direct Import', image_url: 'assets/products/clean-floral-doormat-rose.jpg', room_image_url: 'assets/products/clean-floral-doormat-royal.jpg', sizes_json: [{ label: '40 × 60cm (Single)', price: 330 }, { label: '40 × 60cm (Pack of 2)', price: 640 }, { label: '40 × 60cm (Pack of 3)', price: 950 }], stock: 120, status: 'published' },
  { id: 'mm-07', name: 'Deep Emerald Velvet Mihrab — Prayer Mat / জায়নামাজ (80×120cm)', short_name: 'Emerald Velvet Prayer Mat', badge: 'No. 1 Best Seller', tabs_json: ['bestsellers', 'new', 'prayer', 'washable'], category: 'Prayer Mat', style: 'Traditional', color: 'Green', room: 'Bedroom', washable: true, rating: 5.0, reviews: 312, min_price: 890, max_price: 1750, compare_at: 1100, discount_label: '19% off', thickness: '12mm Dense Velvet', weight: '1,300 g', material: 'Premium Velvet Top · Non-Slip Dotted Fabric Back · Reinforced Border', origin: 'Mat Mohol BD · Islamic Heritage Edit', image_url: 'assets/products/clean-prayer-mat-emerald.jpg', room_image_url: 'assets/products/clean-prayer-mat-ivory.jpg', sizes_json: [{ label: '80 × 120cm (Single)', price: 890 }, { label: '80 × 120cm (Couple Pack of 2)', price: 1750 }], stock: 75, status: 'published' },
  { id: 'mm-08', name: 'Crescent & Gold Royal Velvet — Prayer Mat / জায়নামাজ', short_name: 'Crescent Royal Prayer Mat', badge: 'Best Seller', tabs_json: ['bestsellers', 'prayer', 'washable'], category: 'Prayer Mat', style: 'Traditional', color: 'Green', room: 'Bedroom', washable: true, rating: 4.9, reviews: 174, min_price: 850, max_price: 1650, compare_at: null, discount_label: null, thickness: '11mm Plush Velvet', weight: '1,250 g', material: 'Soft Dense Velvet Fabric · Non-Slip Back · Gift-Ready Islamic Arch Pattern', origin: 'Mat Mohol BD · Prayer Edit', image_url: 'assets/products/clean-prayer-mat-crescent.jpg', room_image_url: 'assets/products/clean-prayer-mat-emerald.jpg', sizes_json: [{ label: '80 × 120cm (Single)', price: 850 }, { label: '80 × 120cm (Gift Pair of 2)', price: 1650 }], stock: 54, status: 'published' },
  { id: 'mm-18', name: 'Ivory & Champagne Gold Plush Velvet — Prayer Mat / জায়নামাজ', short_name: 'Ivory Gold Velvet Prayer Mat', badge: 'New Arrival', tabs_json: ['new', 'prayer', 'washable'], category: 'Prayer Mat', style: 'Scandi', color: 'Cream', room: 'Bedroom', washable: true, rating: 5.0, reviews: 128, min_price: 950, max_price: 1850, compare_at: 1150, discount_label: '17% off', thickness: '13mm Plush Velvet', weight: '1,350 g', material: 'Ivory Plush Velvet with Woven Gold Arch & Soft Cotton Fringes', origin: 'Mat Mohol BD · Luxury Prayer Edit', image_url: 'assets/products/clean-prayer-mat-ivory.jpg', room_image_url: 'assets/products/clean-prayer-mat-emerald.jpg', sizes_json: [{ label: '80 × 120cm (Single)', price: 950 }, { label: '80 × 120cm (Gift Box Pair)', price: 1850 }], stock: 45, status: 'published' },
  { id: 'mm-09', name: '2-Piece Crystal Velvet Persian — Kitchen Mat Set', short_name: 'Crystal Velvet Kitchen Mat Set', badge: 'Best Seller', tabs_json: ['bestsellers', 'new', 'washable', 'runners'], category: 'Kitchen Mat', style: 'Traditional', color: 'Green', room: 'Kitchen', washable: true, rating: 4.9, reviews: 204, min_price: 950, max_price: 1450, compare_at: 1200, discount_label: '20% off', thickness: '8mm Cushioned', weight: '1,600 gsm', material: 'Crystal Velvet + Cloth · Large 40×120cm + Small 60×40cm · Oil Resistant', origin: 'Mat Mohol BD · Kitchen Collection', image_url: 'assets/products/clean-kitchen-mat-2pc.jpg', room_image_url: 'assets/products/clean-kitchen-mat-modern.jpg', sizes_json: [{ label: '2-Pc Set (40×120 + 60×40cm)', price: 950 }, { label: '2-Pc Deluxe Wide (50×150 + 50×80cm)', price: 1450 }], stock: 66, status: 'published' },
  { id: 'mm-19', name: '2-Piece Modern Geometric Monochrome — Kitchen Mat Set', short_name: 'Modern Monochrome Kitchen Mat', badge: 'New Arrival', tabs_json: ['new', 'washable', 'runners'], category: 'Kitchen Mat', style: 'Scandi', color: 'Multi', room: 'Kitchen', washable: true, rating: 4.8, reviews: 114, min_price: 990, max_price: 1490, compare_at: null, discount_label: null, thickness: '8mm Anti-Fatigue', weight: '1,550 gsm', material: 'Washable Woven Cotton-Blend Runner + Sink Mat with Non-Slip Backing', origin: 'Mat Mohol BD · Modern Kitchen', image_url: 'assets/products/clean-kitchen-mat-modern.jpg', room_image_url: 'assets/products/clean-kitchen-mat-2pc.jpg', sizes_json: [{ label: '2-Pc Set (40×120 + 60×40cm)', price: 990 }, { label: '2-Pc Extra Long (50×150 + 50×80cm)', price: 1490 }], stock: 50, status: 'published' },
  { id: 'mm-10', name: '6+1 Crimson Geometric Diatomace — Dining Table Mat Set', short_name: '6+1 Dining Table Mat Set', badge: 'Best Seller', tabs_json: ['bestsellers', 'new', 'washable', 'runners'], category: 'Dining Table Mat Set', style: 'Traditional', color: 'Red', room: 'Dining', washable: true, rating: 4.9, reviews: 189, min_price: 1290, max_price: 1890, compare_at: 1600, discount_label: '19% off', thickness: '2.1mm Anti-Slip Rubber', weight: '1,150 g / set', material: 'Imitation Diatomace · Waterproof, Stain-Resistant & Anti-Slip Backing', origin: 'Mat Mohol BD · Dining Decor', image_url: 'assets/products/clean-dining-runner-red.jpg', room_image_url: 'assets/products/clean-dining-runner-striped.jpg', sizes_json: [{ label: '6+1 Set (6× 35×45cm + 1× 35×150cm)', price: 1290 }, { label: '8+1 Large Set (8× 35×45cm + 1× 35×180cm)', price: 1890 }], stock: 48, status: 'published' },
  { id: 'mm-20', name: 'Handwoven Striped Terracotta & Teal — Bed Sheet Runner', short_name: 'Striped Woven Bed Sheet Runner', badge: 'New Arrival', tabs_json: ['new', 'washable', 'runners'], category: 'Bed Sheet Runner', style: 'Scandi', color: 'Multi', room: 'Bedroom', washable: true, rating: 4.9, reviews: 96, min_price: 890, max_price: 1550, compare_at: 1100, discount_label: '19% off', thickness: '4mm Handloom Cotton', weight: '680 g', material: 'Heavy Loom-Woven Striped Cotton Bed Sheet & Table Runner · Machine Washable', origin: 'Mat Mohol BD · Bedroom Edit', image_url: 'assets/products/clean-dining-runner-striped.jpg', room_image_url: 'assets/products/clean-bedside-runner.jpg', sizes_json: [{ label: '35 × 180cm (Queen Bed)', price: 890 }, { label: '35 × 240cm (King Bed)', price: 1250 }, { label: 'Runner + 2 Cushion Covers', price: 1550 }], stock: 40, status: 'published' },
  { id: 'mm-11', name: 'Blooming Tulip Anti-Slip — Flower Mat (40×60cm)', short_name: 'Blooming Tulip Flower Mat', badge: '৳330 Deal', tabs_json: ['bestsellers', 'doormats', 'washable'], category: 'Flower Mat', style: 'Vintage', color: 'Pink', room: 'Hallway', washable: true, rating: 4.9, reviews: 276, min_price: 330, max_price: 950, compare_at: 420, discount_label: '21% off', thickness: '8mm Soft Absorbent', weight: '1,350 gsm', material: 'High-Absorbency Velvet Print · Non-Slip Rubber Base · Easily Rollable', origin: 'Mat Mohol BD · Entryway Edit', image_url: 'assets/products/clean-welcome-mat-tulip.jpg', room_image_url: 'assets/products/clean-floral-doormat-royal.jpg', sizes_json: [{ label: '40 × 60cm (Single)', price: 330 }, { label: '40 × 60cm (Pack of 2)', price: 640 }, { label: '40 × 60cm (Pack of 3)', price: 950 }], stock: 110, status: 'published' },
  { id: 'mm-12', name: 'Caramel Textured Ribbed Absorbent — Door Mat (40×60cm)', short_name: 'Caramel Ribbed Door Mat', badge: 'New Arrival', tabs_json: ['new', 'doormats', 'washable'], category: 'Door Mat', style: 'Scandi', color: 'Brown', room: 'Hallway', washable: true, rating: 4.8, reviews: 112, min_price: 380, max_price: 740, compare_at: null, discount_label: null, thickness: '10mm Absorbent', weight: '1,550 gsm', material: 'Soft Ribbed Absorbent Microfiber · Non-Slip Grip (4 Colors Available)', origin: 'Mat Mohol BD · RH Home Center', image_url: 'assets/products/clean-welcome-mat-solid.jpg', room_image_url: 'assets/products/clean-welcome-mat-velvet.jpg', sizes_json: [{ label: '40 × 60cm (Single)', price: 380 }, { label: '40 × 60cm (Pack of 2)', price: 740 }], stock: 80, status: 'published' },
  { id: 'mm-13', name: 'Royal Burgundy Velvet Wide — Door Mat (50×80cm)', short_name: 'Royal Velvet Door Mat 50×80', badge: 'Best Seller', tabs_json: ['bestsellers', 'doormats', 'washable'], category: 'Door Mat', style: 'Traditional', color: 'Red', room: 'Hallway', washable: true, rating: 4.9, reviews: 158, min_price: 550, max_price: 1050, compare_at: 680, discount_label: '19% off', thickness: '9mm Velvet + Cloth', weight: '1,650 gsm', material: 'Plush Velvet + Cloth Royal Border · Non-Slip Base for Main Doors', origin: 'Mat Mohol BD · Direct Import', image_url: 'assets/products/clean-welcome-mat-velvet.jpg', room_image_url: 'assets/products/clean-welcome-mat-solid.jpg', sizes_json: [{ label: '50 × 80cm (Single)', price: 550 }, { label: '50 × 80cm (Pair of 2)', price: 1050 }], stock: 52, status: 'published' },
  { id: 'mm-14', name: 'Cobalt Blue & Golden Persian Medallion — Floor Mat (80×140cm)', short_name: 'Cobalt Blue Persian Floor Mat', badge: 'Best Seller', tabs_json: ['bestsellers', 'new', 'washable'], category: 'Floor Mat', style: 'Traditional', color: 'Blue', room: 'Living Room', washable: true, rating: 5.0, reviews: 229, min_price: 1290, max_price: 4650, compare_at: 1650, discount_label: '22% off', thickness: '11mm Plush Velvet', weight: '2,200 gsm', material: 'Cobalt Blue & Gold Persian Medallion Velvet · Anti-Slip Dot Backing · Drawing Room', origin: 'Mat Mohol BD · Signature Living', image_url: 'assets/products/carpet-cobalt-room.jpg', room_image_url: 'assets/products/carpet-cobalt-backing.jpg', sizes_json: [{ label: '80 × 140cm (2.62 × 4.59 ft)', price: 1290 }, { label: '120 × 170cm', price: 2290 }, { label: '160 × 230cm', price: 3450 }, { label: '200 × 290cm', price: 4650 }], stock: 31, status: 'published' },
  { id: 'mm-15', name: 'Golden Peony Velvet — Bed Sheet Runner (50×150cm)', short_name: 'Golden Peony Bed Sheet Runner', badge: 'New Arrival', tabs_json: ['new', 'runners', 'washable'], category: 'Bed Sheet Runner', style: 'Vintage', color: 'Beige', room: 'Bedroom', washable: true, rating: 4.9, reviews: 141, min_price: 950, max_price: 1850, compare_at: 1150, discount_label: '17% off', thickness: '10mm Velvet + Felt', weight: '1,850 gsm', material: 'Velvet + Felt Fabric with Anti-Slip Dot Coating for Bedrooms & Bedside', origin: 'Mat Mohol BD · Bedroom Edit', image_url: 'assets/products/clean-bedside-runner.jpg', room_image_url: 'assets/products/carpet-navy-room.jpg', sizes_json: [{ label: '50 × 150cm (Single Side)', price: 950 }, { label: '50 × 150cm (Both Sides Pair)', price: 1850 }], stock: 40, status: 'published' },
  { id: 'mm-16', name: '7-Piece Floral Patchwork — Dining Table Mat Set (6 Round + 1 Runner)', short_name: '7-Pc Floral Dining Table Mat Set', badge: 'Best Seller', tabs_json: ['bestsellers', 'new', 'washable'], category: 'Dining Table Mat Set', style: 'Vintage', color: 'Green', room: 'Dining', washable: true, rating: 4.9, reviews: 163, min_price: 1350, max_price: 1950, compare_at: 1650, discount_label: '18% off', thickness: '3mm Heat-Safe', weight: '1,100 g / set', material: '6 Circular Floral Patchwork Placemats + 1 Matching Center Runner', origin: 'Mat Mohol BD · Dining Edit', image_url: 'assets/products/round-table-mat-floral.jpg', room_image_url: 'assets/products/clean-round-table-mat-woven.jpg', sizes_json: [{ label: '7-Piece Set (6 Round + 1 Runner)', price: 1350 }, { label: '9-Piece Set (8 Round + 1 Runner)', price: 1950 }], stock: 44, status: 'published' },
  { id: 'mm-17', name: '6-Piece Braided Golden Woven — Dining Table Mat Set', short_name: 'Braided Woven Dining Table Mat Set', badge: 'New Arrival', tabs_json: ['new', 'washable'], category: 'Dining Table Mat Set', style: 'Scandi', color: 'Beige', room: 'Dining', washable: true, rating: 4.9, reviews: 119, min_price: 1150, max_price: 1790, compare_at: null, discount_label: null, thickness: '4mm Heat-Resistant', weight: '980 g / set', material: '6 Circular Metallic-Gold & Sand Braided Woven Placemats · Wipe-Clean', origin: 'Mat Mohol BD · Dining Edit', image_url: 'assets/products/clean-round-table-mat-woven.jpg', room_image_url: 'assets/products/round-table-mat-floral.jpg', sizes_json: [{ label: 'Set of 4 (38cm Ø)', price: 1150 }, { label: 'Set of 6 (38cm Ø)', price: 1490 }, { label: 'Set of 8 (38cm Ø)', price: 1790 }], stock: 38, status: 'published' }
];

const SEED_GATEWAYS = [
  { id: 'cod', name: 'Cash on Delivery (COD)', badge: 'COD', color: '#450e22', enabled: true, mode: 'live', description: 'Pay with cash upon doorstep delivery anywhere in Bangladesh.', config_json: { merchant_note: 'Inspect product in front of delivery rider before paying.', dhaka_fee: 80, outside_dhaka_fee: 150, advance_outside_dhaka: 150 } },
  { id: 'bkash', name: 'bKash Tokenized Checkout API', badge: 'bKash', color: '#e2136e', enabled: true, mode: 'sandbox', description: 'Official bKash PGW Tokenized Checkout (Sandbox / Live Merchant API).', config_json: { merchant_number: '01406-188995', app_key: '', app_secret: '', username: '', password: '', sandbox_base_url: 'https://tokenized.sandbox.bka.sh/v1.2.0-beta', live_base_url: 'https://tokenized.pay.bka.sh/v1.2.0-beta', callback_url: '/api/payments/callback/bkash' } },
  { id: 'nagad', name: 'Nagad Checkout API', badge: 'Nagad', color: '#f15a24', enabled: true, mode: 'sandbox', description: 'Nagad Merchant Online Payment API (Sandbox / Live).', config_json: { merchant_id: '', merchant_number: '01406-188995', public_key: '', private_key: '', sandbox_base_url: 'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs', live_base_url: 'https://api.mynagad.com/api/dfs', callback_url: '/api/payments/callback/nagad' } },
  { id: 'sslcommerz', name: 'SSLCommerz (Cards · Mobile Banking)', badge: 'SSLCommerz', color: '#0055a5', enabled: true, mode: 'sandbox', description: 'Accept Visa, Mastercard, Amex, Rocket, Upay & BD Banks via SSLCommerz API.', config_json: { store_id: '', store_passwd: '', sandbox_base_url: 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php', live_base_url: 'https://securepay.sslcommerz.com/gwprocess/v4/api.php', ipn_url: '/api/payments/callback/sslcommerz' } },
  { id: 'stripe', name: 'Stripe International Cards', badge: 'Stripe', color: '#635bff', enabled: false, mode: 'sandbox', description: 'Accept international Visa / Mastercard / Apple Pay in USD & GBP.', config_json: { publishable_key: '', secret_key: '', webhook_secret: '' } }
];

const SEED_COUPONS = [
  { code: 'MOHOL20', discount_type: 'percent', amount: 20, min_order: 15000, active: true, usage_count: 12, description: '20% off orders ৳15,000+' },
  { code: 'WELCOME10', discount_type: 'percent', amount: 10, min_order: 1000, active: true, usage_count: 24, description: '10% off first order ৳1,000+' },
  { code: 'DHAKAFREE', discount_type: 'fixed', amount: 150, min_order: 1500, active: true, usage_count: 8, description: '৳150 instant delivery discount' }
];

const SEED_SETTINGS = [
  { key: 'site_name', value: 'Mat Mohol BD' },
  { key: 'tagline', value: 'Your Home, Our Care' },
  { key: 'subtitle', value: 'Premium Rugs & Mats' },
  { key: 'address', value: 'RH Home Center, Farmgate, Green Road, Dhaka-1205, Bangladesh' },
  { key: 'address_bn', value: 'আর এইচ হোম সেন্টার, ফার্মগেট, গ্রীন রোড, ঢাকা-১২০৫' },
  { key: 'phone', value: '01406-188995' },
  { key: 'whatsapp', value: '8801406188995' },
  { key: 'email', value: 'info.dkazad80@gmail.com' },
  { key: 'facebook_url', value: 'https://www.facebook.com/MatMoholBD/' },
  { key: 'hours', value: 'Always Open' },
  { key: 'marquee_text', value: '📍 RH Home Center, Farmgate, Green Road, Dhaka-1205 | 📞 Order / WhatsApp: 01406-188995 | Doormats from ৳330 · Carpets from ৳550 · Velvet Prayer Mats | Free Dhaka Delivery on ৳5,000+' },
  { key: 'green_bar_text', value: 'Mat Mohol BD · Your Home, Our Care' },
  { key: 'green_bar_highlight', value: 'Hotline & WhatsApp: 01406-188995 · Farmgate, Green Road, Dhaka' },
  { key: 'free_shipping_min', value: '5000' },
  { key: 'dhaka_delivery_fee', value: '80' },
  { key: 'outside_dhaka_fee', value: '150' }
];

const SEED_ORDERS = [
  { order_ref: 'MM-2041', customer_name: 'Farhana Akter', phone: '01712-445890', email: 'farhana@example.com', address: 'House 14, Road 6, Dhanmondi, Dhaka', district: 'Dhaka Metro', items_json: [{ productId: 'mm-01', name: 'Crimson Royal Premium Carpet', size: '160 × 230cm', priceBdt: 3250, qty: 1 }, { productId: 'mm-07', name: 'Emerald Velvet Prayer Mat', size: '80 × 120cm (Single)', priceBdt: 890, qty: 2 }], subtotal: 5030, discount: 0, promo_code: '', delivery_fee: 0, total: 5030, payment_method: 'bkash', payment_status: 'paid', transaction_id: 'BKX9482710', order_status: 'Delivered', notes: 'Delivered before 4 PM.' },
  { order_ref: 'MM-2042', customer_name: 'Rafiqul Islam', phone: '01819-332104', email: 'rafiq@example.com', address: 'Road 11, Block F, Banani, Dhaka', district: 'Dhaka Metro', items_json: [{ productId: 'mm-16', name: '7-Pc Floral Round Table Mat Set', size: '7-Piece Set (6 Round + 1 Runner)', priceBdt: 1350, qty: 1 }, { productId: 'mm-09', name: 'Crystal Velvet Kitchen Mat Set', size: '2-Pc Set (40×120 + 60×40cm)', priceBdt: 950, qty: 1 }], subtotal: 2300, discount: 230, promo_code: 'WELCOME10', delivery_fee: 80, total: 2150, payment_method: 'nagad', payment_status: 'paid', transaction_id: 'NGD7731902', order_status: 'Shipped', notes: 'Steadfast courier dispatched.' },
  { order_ref: 'MM-2043', customer_name: 'Tasnim Rahman', phone: '01911-889231', email: 'tasnim@example.com', address: 'Sector 7, Uttara, Dhaka', district: 'Dhaka Metro', items_json: [{ productId: 'mm-14', name: 'Royal Blue Lifestyle Carpet', size: '200 × 290cm', priceBdt: 3950, qty: 1 }, { productId: 'mm-11', name: 'Blooming Tulip Welcome Mat', size: '40 × 60cm (Pack of 2)', priceBdt: 640, qty: 1 }], subtotal: 4590, discount: 0, promo_code: '', delivery_fee: 80, total: 4670, payment_method: 'cod', payment_status: 'unpaid', transaction_id: '', order_status: 'Processing', notes: 'Call 30 mins before arrival.' },
  { order_ref: 'MM-2044', customer_name: 'Mahmudul Hasan', phone: '01674-550129', email: 'mahmud@example.com', address: 'Agrabad C/A, Chattogram', district: 'Chattogram', items_json: [{ productId: 'mm-10', name: '6+1 Dining Runner & Placemat Set', size: '6+1 Set (6× 35×45cm + 1× 35×150cm)', priceBdt: 1290, qty: 2 }], subtotal: 2580, discount: 0, promo_code: '', delivery_fee: 150, total: 2730, payment_method: 'sslcommerz', payment_status: 'paid', transaction_id: 'SSL8812049', order_status: 'Confirmed', notes: 'Paid via Visa card (SSLCommerz).' }
];

const STATIC_CATALOG_MEDIA = [
  'carpet-navy-room.jpg', 'carpet-navy-flat.jpg', 'carpet-navy-backing.jpg',
  'carpet-cobalt-room.jpg', 'carpet-cobalt-size.jpg', 'carpet-cobalt-backing.jpg',
  'carpet-black-room.jpg', 'carpet-black-size.jpg', 'carpet-black-backing.jpg',
  'carpet-turquoise-room.jpg', 'carpet-turquoise-size.jpg', 'carpet-turquoise-backing.jpg',
  'carpet-maroon-room.jpg', 'carpet-maroon-size.jpg', 'carpet-maroon-backing.jpg',
  'doormat-charcoal-rose.jpg',
  'clean-premium-carpet-crimson.jpg', 'clean-premium-carpet-royal-gold.jpg', 'clean-premium-carpet-beige-foldable.jpg',
  'clean-premium-carpet-emerald.jpg', 'clean-floral-doormat-royal.jpg', 'clean-floral-doormat-rose.jpg',
  'clean-prayer-mat-emerald.jpg', 'clean-prayer-mat-crescent.jpg', 'clean-prayer-mat-ivory.jpg',
  'clean-kitchen-mat-2pc.jpg', 'clean-kitchen-mat-modern.jpg', 'clean-dining-runner-red.jpg',
  'clean-dining-runner-striped.jpg', 'clean-welcome-mat-tulip.jpg', 'clean-welcome-mat-solid.jpg',
  'clean-welcome-mat-velvet.jpg', 'lifestyle-carpet-blue.jpg', 'clean-bedside-runner.jpg',
  'round-table-mat-floral.jpg', 'clean-round-table-mat-woven.jpg'
];

async function ensureSeeded() {
  if (seededOnce) return;
  const users = await sb('mm_users?select=id&limit=1');
  if (!users || users.length === 0) {
    await sb('mm_users', {
      method: 'POST',
      body: [{ username: 'admin', display_name: 'Mat Mohol Admin', email: 'info.dkazad80@gmail.com', role: 'administrator', password_hash: hashPassword('matmohol2026') }],
      prefer: 'resolution=ignore-duplicates'
    });
  }
  const cats = await sb('mm_categories?select=id&limit=1');
  if (!cats || cats.length === 0) {
    await sb('mm_categories', { method: 'POST', body: SEED_CATEGORIES, prefer: 'resolution=ignore-duplicates' });
  }
  const prods = await sb('mm_products?select=id&limit=1');
  if (!prods || prods.length === 0) {
    await sb('mm_products', { method: 'POST', body: SEED_PRODUCTS, prefer: 'resolution=ignore-duplicates' });
  }
  const gws = await sb('mm_payment_gateways?select=id&limit=1');
  if (!gws || gws.length === 0) {
    await sb('mm_payment_gateways', { method: 'POST', body: SEED_GATEWAYS, prefer: 'resolution=ignore-duplicates' });
  }
  const cps = await sb('mm_coupons?select=code&limit=1');
  if (!cps || cps.length === 0) {
    await sb('mm_coupons', { method: 'POST', body: SEED_COUPONS, prefer: 'resolution=ignore-duplicates' });
  }
  const sets = await sb('mm_settings?select=key&limit=1');
  if (!sets || sets.length === 0) {
    await sb('mm_settings', { method: 'POST', body: SEED_SETTINGS, prefer: 'resolution=ignore-duplicates' });
  }
  const ords = await sb('mm_orders?select=id&limit=1');
  if (!ords || ords.length === 0) {
    await sb('mm_orders', { method: 'POST', body: SEED_ORDERS, prefer: 'resolution=ignore-duplicates' });
  }
  // One-time migration to the 8 official handwritten categories & real media pack (never overwrites admin edits)
  try {
    const migFlag = await sb('mm_settings?key=eq.cat_migration_v2_done&limit=1');
    const alreadyMigrated = migFlag && migFlag[0] && migFlag[0].value === '1';
    if (!alreadyMigrated) {
      const existingProds = await sb('mm_products?select=id,category');
      const existingProdIds = new Set((existingProds || []).map((p) => p.id));
      const missingProds = NEW_MEDIA_PRODUCTS.filter((p) => !existingProdIds.has(p.id));
      if (missingProds.length) {
        await sb('mm_products', { method: 'POST', body: missingProds });
      }

      const allCats = await sb('mm_categories?select=name,sort_order');
      const existingCatNames = new Set((allCats || []).map((c) => c.name));
      const oldCatNames = ['Premium Carpet', 'Floral Doormat', 'Dining Runner', 'Welcome Mat', 'Lifestyle Carpet', 'Round Table Mat Set'];

      for (const oldName of oldCatNames) {
        if (existingCatNames.has(oldName)) {
          await sb(`mm_categories?name=eq.${encodeURIComponent(oldName)}`, { method: 'DELETE' });
          existingCatNames.delete(oldName);
        }
      }

      const missingCats = SEED_CATEGORIES.filter((c) => !existingCatNames.has(c.name));
      if (missingCats.length) {
        await sb('mm_categories', { method: 'POST', body: missingCats });
      }

      for (const c of SEED_CATEGORIES) {
        await sb(`mm_categories?name=eq.${encodeURIComponent(c.name)}`, {
          method: 'PATCH',
          body: { sort_order: c.sort_order, subtitle: c.subtitle, image_url: c.image_url }
        });
      }

      const oldCatSet = new Set(oldCatNames);
      const hasOldProdCat = (existingProds || []).some((p) => oldCatSet.has(p.category));
      if (hasOldProdCat) {
        const prodCatGroups = {
          'Door Mat': ['mm-12', 'mm-13', 'mm-24'],
          'Flower Mat': ['mm-05', 'mm-06', 'mm-11'],
          'Floor Mat': ['mm-03', 'mm-14', 'mm-23'],
          'Bed Sheet Runner': ['mm-15', 'mm-20'],
          'Premium Carpets & Mats': ['mm-01', 'mm-02', 'mm-04', 'mm-21', 'mm-22'],
          'Dining Table Mat Set': ['mm-10', 'mm-16', 'mm-17'],
          'Kitchen Mat': ['mm-09', 'mm-19'],
          'Prayer Mat': ['mm-07', 'mm-08', 'mm-18']
        };
        for (const [newCat, ids] of Object.entries(prodCatGroups)) {
          await sb(`mm_products?id=in.(${ids.join(',')})`, { method: 'PATCH', body: { category: newCat } });
        }
        const fallbackMap = {
          'Premium Carpet': 'Premium Carpets & Mats',
          'Floral Doormat': 'Flower Mat',
          'Welcome Mat': 'Door Mat',
          'Lifestyle Carpet': 'Floor Mat',
          'Dining Runner': 'Dining Table Mat Set',
          'Round Table Mat Set': 'Dining Table Mat Set'
        };
        for (const [oldC, newC] of Object.entries(fallbackMap)) {
          await sb(`mm_products?category=eq.${encodeURIComponent(oldC)}`, { method: 'PATCH', body: { category: newC } });
        }
      }
      await sb('mm_settings', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: [{ key: 'cat_migration_v2_done', value: '1' }]
      });
    }
  } catch (err) {
    console.error('Category migration note:', err && err.message);
  }
  seededOnce = true;
}

/* ---------------- Serializers ---------------- */
function mapProduct(r) {
  return {
    id: r.id,
    name: r.name,
    shortName: r.short_name,
    badge: r.badge,
    tabs: Array.isArray(r.tabs_json) ? r.tabs_json : [],
    category: r.category,
    style: r.style,
    color: r.color,
    room: r.room,
    washable: Boolean(r.washable),
    rating: Number(r.rating || 4.9),
    reviews: Number(r.reviews || 0),
    minPrice: Number(r.min_price),
    maxPrice: Number(r.max_price),
    compareAt: r.compare_at ? Number(r.compare_at) : null,
    discountLabel: r.discount_label,
    thickness: r.thickness,
    weight: r.weight,
    material: r.material,
    origin: r.origin,
    imageUrl: r.image_url,
    roomImageUrl: r.room_image_url || r.image_url,
    sizes: Array.isArray(r.sizes_json) ? r.sizes_json : [],
    stock: Number(r.stock || 0),
    status: r.status || 'published',
    createdAt: (r.created_at || '').replace('T', ' ').slice(0, 19),
    updatedAt: (r.updated_at || '').replace('T', ' ').slice(0, 19)
  };
}

function mapOrder(r) {
  return {
    id: r.id,
    orderRef: r.order_ref,
    customerName: r.customer_name,
    phone: r.phone,
    email: r.email || '',
    address: r.address,
    district: r.district,
    items: Array.isArray(r.items_json) ? r.items_json : [],
    subtotal: Number(r.subtotal),
    discount: Number(r.discount || 0),
    promoCode: r.promo_code || '',
    deliveryFee: Number(r.delivery_fee || 0),
    total: Number(r.total),
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    transactionId: r.transaction_id || '',
    orderStatus: r.order_status,
    notes: r.notes || '',
    createdAt: (r.created_at || '').replace('T', ' ').slice(0, 19),
    updatedAt: (r.updated_at || '').replace('T', ' ').slice(0, 19)
  };
}

function mapGateway(r, includeSecrets = false) {
  let cfg = r.config_json || {};
  if (!includeSecrets) {
    const pub = {};
    for (const k of ['merchant_number', 'merchant_note', 'dhaka_fee', 'outside_dhaka_fee', 'advance_outside_dhaka', 'publishable_key']) {
      if (k in cfg) pub[k] = cfg[k];
    }
    cfg = pub;
  }
  return {
    id: r.id,
    name: r.name,
    badge: r.badge,
    color: r.color,
    enabled: Boolean(r.enabled),
    mode: r.mode,
    description: r.description,
    config: cfg,
    updatedAt: (r.updated_at || '').replace('T', ' ').slice(0, 19)
  };
}

async function getSettingsObj() {
  const rows = await sb('mm_settings?select=key,value');
  const out = {};
  for (const r of rows || []) out[r.key] = r.value;
  return out;
}

async function getJsonSetting(key) {
  try {
    const rows = await sb(`mm_settings?key=eq.${encodeURIComponent(key)}&limit=1`);
    if (rows && rows[0] && rows[0].value) return JSON.parse(rows[0].value) || {};
  } catch {}
  return {};
}

async function setJsonSetting(key, obj) {
  await sb('mm_settings', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: [{ key, value: JSON.stringify(obj || {}) }]
  });
}

const DEFAULT_PRODUCT_MEDIA = {
  'mm-01': {
    videoUrl: 'assets/videos/carpet-maroon-demo.mp4',
    gallery: [
      { label: 'Living Room View', src: 'assets/products/carpet-maroon-room.jpg' },
      { label: 'Size Chart (80×140cm)', src: 'assets/products/carpet-maroon-size.jpg' },
      { label: 'Anti-Slip Dot Backing', src: 'assets/products/carpet-maroon-backing.jpg' }
    ]
  },
  'mm-21': {
    videoUrl: 'assets/videos/carpet-navy-demo.mp4',
    gallery: [
      { label: 'Living Room View', src: 'assets/products/carpet-navy-room.jpg' },
      { label: 'Full Top View', src: 'assets/products/carpet-navy-flat.jpg' },
      { label: 'Anti-Slip Dot Backing', src: 'assets/products/carpet-navy-backing.jpg' }
    ]
  },
  'mm-14': {
    videoUrl: 'assets/videos/carpet-cobalt-demo.mp4',
    gallery: [
      { label: 'Living Room View', src: 'assets/products/carpet-cobalt-room.jpg' },
      { label: 'Size Chart (80×140cm)', src: 'assets/products/carpet-cobalt-size.jpg' },
      { label: 'Anti-Slip Dot Backing', src: 'assets/products/carpet-cobalt-backing.jpg' }
    ]
  },
  'mm-22': {
    videoUrl: 'assets/videos/carpet-black-demo.mp4',
    gallery: [
      { label: 'Living Room View', src: 'assets/products/carpet-black-room.jpg' },
      { label: 'Size Chart (80×140cm)', src: 'assets/products/carpet-black-size.jpg' },
      { label: 'Anti-Slip Dot Backing', src: 'assets/products/carpet-black-backing.jpg' }
    ]
  },
  'mm-23': {
    videoUrl: 'assets/videos/carpet-turquoise-demo.mp4',
    gallery: [
      { label: 'Living Room View', src: 'assets/products/carpet-turquoise-room.jpg' },
      { label: 'Size Chart (80×140cm)', src: 'assets/products/carpet-turquoise-size.jpg' },
      { label: 'Anti-Slip Dot Backing', src: 'assets/products/carpet-turquoise-backing.jpg' }
    ]
  },
  'mm-24': {
    videoUrl: '',
    gallery: [
      { label: 'Studio Top View', src: 'assets/products/doormat-charcoal-rose.jpg' },
      { label: 'Entryway Styling', src: 'assets/products/clean-floral-doormat-royal.jpg' }
    ]
  }
};

function attachMedia(prod, mediaMap) {
  const m = (mediaMap && mediaMap[prod.id]) || DEFAULT_PRODUCT_MEDIA[prod.id];
  if (m) {
    if (Array.isArray(m.gallery) && m.gallery.length) prod.gallery = m.gallery;
    if (m.videoUrl !== undefined) prod.videoUrl = m.videoUrl;
  }
  return prod;
}

async function nextOrderRef() {
  const settings = await getSettingsObj();
  let maxNum = Number(settings.order_seq_counter || 0);
  const rows = await sb('mm_orders?select=order_ref');
  for (const r of rows || []) {
    const m = String(r.order_ref || '').match(/^MM-(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum && n < 999999) maxNum = n;
    }
  }
  const next = maxNum + 1;
  await sb('mm_settings', { method: 'POST', prefer: 'resolution=merge-duplicates', body: [{ key: 'order_seq_counter', value: String(next) }] });
  return `MM-${String(next).padStart(4, '0')}`;
}

async function nextManualInvoiceNo(manualList, increment = false) {
  const settings = await getSettingsObj();
  let maxNum = Number(settings.manual_invoice_seq_counter || 0);
  for (const inv of manualList || []) {
    const m = String(inv.invoiceNo || '').match(/^INV-M-(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  if (increment) {
    await sb('mm_settings', { method: 'POST', prefer: 'resolution=merge-duplicates', body: [{ key: 'manual_invoice_seq_counter', value: String(next) }] });
  }
  return `INV-M-${String(next).padStart(4, '0')}`;
}

function formatAutoInvoiceNo(orderRef) {
  const m = String(orderRef || '').match(/^MM-(\d+)$/);
  return m ? `INV-${m[1].padStart(4, '0')}` : `INV-${orderRef}`;
}

const DEFAULT_COURIER_CONFIG = {
  autoSendEnabled: true,
  autoTrigger: 'on_checkout', // 'on_checkout' | 'on_confirm'
  defaultProvider: 'steadfast', // 'steadfast' | 'pathao' | 'redx' | 'webhook'
  providers: {
    steadfast: {
      name: 'Steadfast Courier',
      enabled: true,
      mode: 'sandbox', // 'sandbox' | 'live'
      baseUrl: 'https://portal.packzy.com/api/v1',
      apiKey: '',
      secretKey: ''
    },
    pathao: {
      name: 'Pathao Courier',
      enabled: false,
      mode: 'sandbox',
      liveBaseUrl: 'https://api-hermes.pathao.com',
      sandboxBaseUrl: 'https://courier-api-sandbox.pathao.com',
      clientId: '',
      clientSecret: '',
      username: '',
      password: '',
      storeId: ''
    },
    redx: {
      name: 'RedX Logistics',
      enabled: false,
      mode: 'sandbox',
      liveBaseUrl: 'https://openapi.redx.com.bd/v1.0.0-beta',
      sandboxBaseUrl: 'https://sandbox.redx.com.bd/v1.0.0-beta',
      accessToken: '',
      pickupStoreId: '',
      defaultAreaId: '1'
    },
    webhook: {
      name: 'Custom Courier / Webhook',
      enabled: false,
      mode: 'live',
      webhookUrl: '',
      authHeader: ''
    }
  }
};

function mergeCourierConfig(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const providers = {};
  for (const key of Object.keys(DEFAULT_COURIER_CONFIG.providers)) {
    providers[key] = { ...DEFAULT_COURIER_CONFIG.providers[key], ...((s.providers && s.providers[key]) || {}) };
  }
  return {
    autoSendEnabled: s.autoSendEnabled !== undefined ? Boolean(s.autoSendEnabled) : DEFAULT_COURIER_CONFIG.autoSendEnabled,
    autoTrigger: s.autoTrigger || DEFAULT_COURIER_CONFIG.autoTrigger,
    defaultProvider: s.defaultProvider || DEFAULT_COURIER_CONFIG.defaultProvider,
    providers
  };
}

async function getCourierConfig() {
  const saved = await getJsonSetting('courier_integrations_config');
  return mergeCourierConfig(saved);
}

function attachCourier(order, courierMap) {
  const c = courierMap && courierMap[order.orderRef];
  order.courierProvider = (c && c.courierProvider) || '';
  order.courierName = (c && c.courierName) || '';
  order.consignmentId = (c && c.consignmentId) || '';
  order.trackingCode = (c && c.trackingCode) || '';
  order.courierNote = (c && c.courierNote) || '';
  order.trackingUrl = (c && c.trackingUrl) || '';
  order.courierStatus = (c && c.courierStatus) || '';
  order.dispatchState = (c && c.dispatchState) || '';
  order.autoDispatched = Boolean(c && c.autoDispatched);
  order.dispatchedAt = (c && c.dispatchedAt) || '';
  order.lastSyncedAt = (c && c.lastSyncedAt) || '';
  order.dispatchError = (c && c.dispatchError) || '';
  return order;
}

function normalizeBdPhone(phone) {
  let d = String(phone || '').replace(/[^0-9]/g, '');
  if (d.startsWith('880') && d.length >= 13) d = '0' + d.slice(3);
  if (d.length === 10 && d.startsWith('1')) d = '0' + d;
  return d.slice(0, 11) || String(phone || '');
}

function buildTrackingUrl(providerId, code) {
  if (!code) return '';
  if (providerId === 'steadfast') return `https://steadfast.com.bd/t/${encodeURIComponent(code)}`;
  if (providerId === 'pathao') return `https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(code)}`;
  if (providerId === 'redx') return `https://redx.com.bd/track-global-parcel/?trackingId=${encodeURIComponent(code)}`;
  return '';
}

async function dispatchOrderToCourier(order, providerOverride = null, triggerSource = 'manual') {
  const cfg = await getCourierConfig();
  const providerId = providerOverride || cfg.defaultProvider || 'steadfast';
  const p = (cfg.providers && cfg.providers[providerId]) || cfg.providers.steadfast;
  const nowIso = new Date().toISOString();
  const codAmount = (order.paymentStatus === 'paid') ? 0 : Math.round(Number(order.total || 0));
  const itemSummary = (order.items || []).map((i) => `${i.name}${i.size ? ` (${i.size})` : ''} ×${i.qty || 1}`).join(', ').slice(0, 220) || 'Mat Mohol BD Parcel';
  const phone11 = normalizeBdPhone(order.phone);
  const fullAddr = [order.address, order.district].filter(Boolean).join(', ');

  let entry = {
    courierProvider: providerId,
    courierName: p.name || providerId,
    consignmentId: '',
    trackingCode: '',
    courierNote: order.notes || `${itemSummary} · Mat Mohol BD`,
    trackingUrl: '',
    courierStatus: 'in_review',
    dispatchState: 'sandbox_booked',
    autoDispatched: triggerSource.startsWith('auto'),
    triggerSource,
    dispatchedAt: nowIso,
    lastSyncedAt: nowIso,
    dispatchError: '',
    updatedAt: nowIso
  };

  try {
    if (providerId === 'steadfast' && p.mode === 'live' && p.apiKey && p.secretKey) {
      const base = (p.baseUrl || 'https://portal.packzy.com/api/v1').replace(/\/$/, '');
      const resp = await fetch(`${base}/create_order`, {
        method: 'POST',
        headers: {
          'Api-Key': p.apiKey,
          'Secret-Key': p.secretKey,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          invoice: order.orderRef,
          recipient_name: order.customerName,
          recipient_phone: phone11,
          recipient_address: fullAddr,
          cod_amount: codAmount,
          note: entry.courierNote
        })
      });
      const rawTxt = await resp.text();
      let data = {};
      try { data = JSON.parse(rawTxt); } catch {}
      if (resp.ok && data && (data.status === 200 || data.consignment)) {
        const c = data.consignment || data;
        entry.consignmentId = String(c.consignment_id || '');
        entry.trackingCode = String(c.tracking_code || c.consignment_id || '');
        entry.courierStatus = String(c.status || 'in_review');
        entry.trackingUrl = buildTrackingUrl('steadfast', entry.trackingCode);
        entry.dispatchState = 'live_booked';
      } else {
        entry.dispatchState = 'failed';
        let errDetail = data.message || (data.errors && JSON.stringify(data.errors)) || rawTxt.trim() || `Steadfast HTTP ${resp.status}`;
        if (/account is not active/i.test(errDetail)) {
          errDetail = 'Steadfast API: Account is not active! Please activate API Parcel Creation from Steadfast Support / Dashboard.';
        }
        entry.dispatchError = errDetail;
      }
    } else if (providerId === 'pathao' && p.mode === 'live' && p.clientId && p.clientSecret && p.username && p.password && p.storeId) {
      const base = (p.liveBaseUrl || 'https://api-hermes.pathao.com').replace(/\/$/, '');
      const tokResp = await fetch(`${base}/aladdin/api/v1/issue-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          client_id: p.clientId,
          client_secret: p.clientSecret,
          username: p.username,
          password: p.password,
          grant_type: 'password'
        })
      });
      const tokData = await tokResp.json().catch(() => ({}));
      if (!tokResp.ok || !tokData.access_token) {
        entry.dispatchState = 'failed';
        entry.dispatchError = tokData.message || `Pathao Auth HTTP ${tokResp.status}`;
      } else {
        const ordResp = await fetch(`${base}/aladdin/api/v1/orders`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${tokData.access_token}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            store_id: Number(p.storeId),
            merchant_order_id: order.orderRef,
            recipient_name: order.customerName,
            recipient_phone: phone11,
            recipient_address: fullAddr,
            delivery_type: 48,
            item_type: 2,
            special_instruction: entry.courierNote,
            item_quantity: Math.max(1, (order.items || []).reduce((s, i) => s + Number(i.qty || 1), 0)),
            item_weight: '1.0',
            item_description: itemSummary,
            amount_to_collect: codAmount
          })
        });
        const ordData = await ordResp.json().catch(() => ({}));
        const cid = ordData && ordData.data && ordData.data.consignment_id;
        if (ordResp.ok && cid) {
          entry.consignmentId = String(cid);
          entry.trackingCode = String(cid);
          entry.courierStatus = String(ordData.data.order_status || 'Pending');
          entry.trackingUrl = buildTrackingUrl('pathao', entry.trackingCode);
          entry.dispatchState = 'live_booked';
        } else {
          entry.dispatchState = 'failed';
          entry.dispatchError = ordData.message || `Pathao Order HTTP ${ordResp.status}`;
        }
      }
    } else if (providerId === 'redx' && p.mode === 'live' && p.accessToken) {
      const base = (p.liveBaseUrl || 'https://openapi.redx.com.bd/v1.0.0-beta').replace(/\/$/, '');
      const resp = await fetch(`${base}/parcel`, {
        method: 'POST',
        headers: {
          'API-ACCESS-TOKEN': `Bearer ${p.accessToken}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          customer_name: order.customerName,
          customer_phone: phone11,
          delivery_area: order.district || 'Dhaka',
          delivery_area_id: Number(p.defaultAreaId || 1),
          customer_address: fullAddr,
          merchant_invoice_id: order.orderRef,
          cash_collection_amount: codAmount,
          parcel_weight: 1000,
          instruction: entry.courierNote,
          ...(p.pickupStoreId ? { pickup_store_id: Number(p.pickupStoreId) } : {})
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data && data.tracking_id) {
        entry.consignmentId = String(data.tracking_id);
        entry.trackingCode = String(data.tracking_id);
        entry.courierStatus = 'parcel_created';
        entry.trackingUrl = buildTrackingUrl('redx', entry.trackingCode);
        entry.dispatchState = 'live_booked';
      } else {
        entry.dispatchState = 'failed';
        entry.dispatchError = data.message || `RedX HTTP ${resp.status}`;
      }
    } else if (providerId === 'webhook' && p.webhookUrl) {
      const headers = { 'Content-Type': 'application/json' };
      if (p.authHeader) headers['Authorization'] = p.authHeader;
      const resp = await fetch(p.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ event: 'order.courier_dispatch', store: 'Mat Mohol BD', codAmount, order })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok) {
        entry.consignmentId = String(data.consignment_id || data.id || `WH-${order.orderRef.replace(/[^A-Z0-9]/gi, '')}`);
        entry.trackingCode = String(data.tracking_code || data.trackingId || entry.consignmentId);
        entry.courierStatus = String(data.status || 'dispatched');
        entry.trackingUrl = String(data.tracking_url || '');
        entry.dispatchState = 'live_booked';
      } else {
        entry.dispatchState = 'failed';
        entry.dispatchError = data.message || `Webhook HTTP ${resp.status}`;
      }
    } else {
      // Sandbox / Auto-Queue Simulation (ready to go Live once API keys are saved)
      const prefix = providerId === 'pathao' ? 'PTH' : providerId === 'redx' ? 'RDX' : providerId === 'webhook' ? 'WHK' : 'SF';
      const rand = Math.floor(100000 + Math.random() * 899999);
      entry.consignmentId = `${prefix}${rand}`;
      entry.trackingCode = `${prefix}-${order.orderRef.replace('MM-', '')}${String(rand).slice(0, 3)}`;
      entry.trackingUrl = buildTrackingUrl(providerId, entry.trackingCode);
      entry.courierStatus = 'in_review';
      entry.dispatchState = 'sandbox_booked';
      entry.courierNote = `Auto-queued for ${p.name} (${p.mode === 'live' ? 'Add API Keys to send live' : 'Sandbox Test Mode'})`;
    }
  } catch (err) {
    entry.dispatchState = 'failed';
    entry.dispatchError = (err && err.message) || 'Courier API request failed.';
  }

  const courierMap = await getJsonSetting('order_courier_tracking');
  courierMap[order.orderRef] = entry;
  await setJsonSetting('order_courier_tracking', courierMap);
  return { entry, courierMap };
}

async function syncOrderCourierStatus(order) {
  const cfg = await getCourierConfig();
  const courierMap = await getJsonSetting('order_courier_tracking');
  const prev = courierMap[order.orderRef];
  if (!prev || !prev.trackingCode) {
    return { ok: false, error: 'Order has no courier tracking code yet. Send it to a courier first.' };
  }
  const providerId = prev.courierProvider || (prev.courierName.toLowerCase().includes('pathao') ? 'pathao' : prev.courierName.toLowerCase().includes('redx') ? 'redx' : 'steadfast');
  const p = (cfg.providers && cfg.providers[providerId]) || {};
  const nowIso = new Date().toISOString();
  let liveStatus = prev.courierStatus || 'in_review';
  let liveSource = 'cached';
  let note = prev.courierNote || '';

  try {
    if (providerId === 'steadfast' && p.apiKey && p.secretKey) {
      const base = (p.baseUrl || 'https://portal.packzy.com/api/v1').replace(/\/$/, '');
      const resp = await fetch(`${base}/status_by_trackingcode/${encodeURIComponent(prev.trackingCode)}`, {
        headers: { 'Api-Key': p.apiKey, 'Secret-Key': p.secretKey, 'Accept': 'application/json' }
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data && data.delivery_status) {
        liveStatus = String(data.delivery_status);
        liveSource = 'steadfast_live_api';
      }
    } else if (providerId === 'pathao' && p.clientId && p.clientSecret && p.username && p.password) {
      const base = (p.mode === 'live' ? p.liveBaseUrl : p.sandboxBaseUrl || 'https://api-hermes.pathao.com').replace(/\/$/, '');
      const tokResp = await fetch(`${base}/aladdin/api/v1/issue-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: p.clientId, client_secret: p.clientSecret, username: p.username, password: p.password, grant_type: 'password' })
      });
      const tokData = await tokResp.json().catch(() => ({}));
      if (tokData && tokData.access_token) {
        const stResp = await fetch(`${base}/aladdin/api/v1/orders/${encodeURIComponent(prev.consignmentId || prev.trackingCode)}/info`, {
          headers: { 'Authorization': `Bearer ${tokData.access_token}`, 'Accept': 'application/json' }
        });
        const stData = await stResp.json().catch(() => ({}));
        if (stResp.ok && stData && stData.data && stData.data.order_status) {
          liveStatus = String(stData.data.order_status);
          liveSource = 'pathao_live_api';
        }
      }
    } else if (providerId === 'redx' && p.accessToken) {
      const base = (p.mode === 'live' ? p.liveBaseUrl : p.sandboxBaseUrl || 'https://openapi.redx.com.bd/v1.0.0-beta').replace(/\/$/, '');
      const resp = await fetch(`${base}/parcel/track/${encodeURIComponent(prev.trackingCode)}`, {
        headers: { 'API-ACCESS-TOKEN': `Bearer ${p.accessToken}`, 'Accept': 'application/json' }
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data && Array.isArray(data.tracking) && data.tracking.length) {
        const latest = data.tracking[data.tracking.length - 1];
        liveStatus = String(latest.message_en || 'in_transit');
        note = latest.message_bn || latest.message_en || note;
        liveSource = 'redx_live_api';
      }
    } else {
      liveSource = 'sandbox_simulator';
      liveStatus = order.orderStatus === 'Delivered' ? 'delivered' : order.orderStatus === 'Shipped' ? 'in_transit' : 'pending_pickup';
    }
  } catch (err) {
    return { ok: false, error: (err && err.message) || 'Live sync failed.' };
  }

  courierMap[order.orderRef] = { ...prev, courierStatus: liveStatus, courierNote: note, lastSyncedAt: nowIso, updatedAt: nowIso };
  await setJsonSetting('order_courier_tracking', courierMap);

  const low = liveStatus.toLowerCase();
  if (low === 'delivered' && order.orderStatus !== 'Delivered') {
    await sb(`mm_orders?order_ref=eq.${encodeURIComponent(order.orderRef)}`, { method: 'PATCH', body: { order_status: 'Delivered', updated_at: nowIso } });
  } else if ((low.includes('transit') || low.includes('picked') || low.includes('dispatch')) && order.orderStatus !== 'Shipped' && order.orderStatus !== 'Delivered') {
    await sb(`mm_orders?order_ref=eq.${encodeURIComponent(order.orderRef)}`, { method: 'PATCH', body: { order_status: 'Shipped', updated_at: nowIso } });
  }
  return { ok: true, liveStatus, liveSource, tracking: courierMap[order.orderRef] };
}

async function getAuthUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const nowSec = Date.now() / 1000;
  const sessions = await sb(`mm_sessions?token=eq.${encodeURIComponent(token)}&expires_at=gt.${nowSec}&limit=1`);
  if (!sessions || !sessions.length) return null;
  const users = await sb(`mm_users?id=eq.${sessions[0].user_id}&limit=1`);
  return users && users[0] ? users[0] : null;
}

/* ---------------- Payment Initiation (Live API or Sandbox Fallback) ---------------- */
async function initiatePayment(gw, order, originUrl) {
  const gid = gw.id;
  const cfg = gw.config_json || {};
  if (gid === 'cod') return { flow: 'cod', status: 'confirmed' };

  if (gid === 'sslcommerz' && cfg.store_id && cfg.store_passwd) {
    const endpoint = gw.mode === 'live' ? cfg.live_base_url : cfg.sandbox_base_url;
    try {
      const params = new URLSearchParams({
        store_id: cfg.store_id,
        store_passwd: cfg.store_passwd,
        total_amount: String(order.total),
        currency: 'BDT',
        tran_id: order.orderRef,
        success_url: `${originUrl}/api/payments/callback/sslcommerz?status=success&ref=${order.orderRef}`,
        fail_url: `${originUrl}/api/payments/callback/sslcommerz?status=fail&ref=${order.orderRef}`,
        cancel_url: `${originUrl}/api/payments/callback/sslcommerz?status=cancel&ref=${order.orderRef}`,
        cus_name: order.customerName,
        cus_email: order.email || 'customer@matmoholbd.com',
        cus_add1: order.address,
        cus_city: order.district,
        cus_country: 'Bangladesh',
        cus_phone: order.phone,
        shipping_method: 'Courier',
        product_name: order.items.map((i) => i.name).join(', ').slice(0, 200),
        product_category: 'Home Decor',
        product_profile: 'physical-goods'
      });
      const r = await fetch(endpoint, { method: 'POST', body: params });
      const data = await r.json();
      if (data.status === 'SUCCESS' && data.GatewayPageURL) {
        return { flow: 'redirect', gatewayUrl: data.GatewayPageURL, provider: 'sslcommerz' };
      }
    } catch {}
  }

  if (gid === 'bkash' && cfg.app_key && cfg.app_secret && cfg.username && cfg.password) {
    const base = (gw.mode === 'live' ? cfg.live_base_url : cfg.sandbox_base_url).replace(/\/+$/, '');
    try {
      const gRes = await fetch(`${base}/tokenized/checkout/token/grant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', username: cfg.username, password: cfg.password },
        body: JSON.stringify({ app_key: cfg.app_key, app_secret: cfg.app_secret })
      });
      const gData = await gRes.json();
      if (gData.id_token) {
        const cRes = await fetch(`${base}/tokenized/checkout/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: gData.id_token, 'X-APP-Key': cfg.app_key },
          body: JSON.stringify({
            mode: '0011',
            payerReference: order.phone,
            callbackURL: `${originUrl}/api/payments/callback/bkash?ref=${order.orderRef}`,
            amount: String(order.total),
            currency: 'BDT',
            intent: 'sale',
            merchantInvoiceNumber: order.orderRef
          })
        });
        const cData = await cRes.json();
        if (cData.bkashURL) {
          return { flow: 'redirect', gatewayUrl: cData.bkashURL, provider: 'bkash' };
        }
      }
    } catch {}
  }

  return {
    flow: 'sandbox_modal',
    provider: gid,
    providerName: gw.name,
    mode: gw.mode,
    merchantNumber: cfg.merchant_number || '01406-188995'
  };
}

/* ---------------- Main Vercel Serverless Handler ---------------- */
module.exports = async function handler(req, res) {
  try {
    const urlObj = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
    const path = urlObj.pathname;
    const method = req.method.toUpperCase();
    const originUrl = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host || 'localhost'}`;

    if (method === 'OPTIONS') {
      res.statusCode = 204;
      return res.end();
    }

    await ensureSeeded();

    /* ---- PUBLIC ENDPOINTS ---- */
    if (method === 'GET' && path === '/api/storefront') {
      const [settings, cats, prods, gws, cps] = await Promise.all([
        getSettingsObj(),
        sb('mm_categories?select=*&order=sort_order.asc,id.asc'),
        sb('mm_products?select=*&status=eq.published&order=created_at.desc,id.asc'),
        sb('mm_payment_gateways?select=*&enabled=eq.true&order=id.asc'),
        sb('mm_coupons?select=*&active=eq.true')
      ]);
      let mediaMap = {};
      try { if (settings.product_media_overrides) mediaMap = JSON.parse(settings.product_media_overrides) || {}; } catch {}
      return sendJson(res, {
        settings,
        categories: (cats || []).map((c) => ({ id: c.id, name: c.name, slug: c.slug, subtitle: c.subtitle, imageUrl: c.image_url, sortOrder: c.sort_order })),
        products: (prods || []).map((r) => attachMedia(mapProduct(r), mediaMap)),
        paymentGateways: (gws || []).map((g) => mapGateway(g, false)),
        coupons: (cps || []).map((c) => ({ code: c.code, type: c.discount_type, amount: c.amount, minOrder: c.min_order, description: c.description }))
      });
    }

    if (method === 'GET' && path === '/api/orders/track') {
      const q = (urlObj.searchParams.get('q') || urlObj.searchParams.get('ref') || '').trim();
      if (!q) return sendJson(res, { error: 'Provide order reference, phone, or tracking ID.' }, 400);
      const courierMap = await getJsonSetting('order_courier_tracking');
      const matchedRefs = Object.entries(courierMap)
        .filter(([, c]) => c && c.trackingCode && c.trackingCode.toLowerCase().includes(q.toLowerCase()))
        .map(([ref]) => ref);
      let rows = await sb(`mm_orders?select=*&or=(order_ref.ilike.${encodeURIComponent(q)},phone.ilike.*${encodeURIComponent(q)}*)&order=id.desc&limit=5`);
      if ((!rows || !rows.length) && matchedRefs.length) {
        rows = await sb(`mm_orders?select=*&order_ref=in.(${matchedRefs.map(encodeURIComponent).join(',')})&order=id.desc&limit=5`);
      }
      return sendJson(res, { orders: (rows || []).map((r) => attachCourier(mapOrder(r), courierMap)) });
    }

    if (method === 'GET' && path.startsWith('/api/payments/callback/')) {
      const ref = (urlObj.searchParams.get('ref') || '').trim();
      const status = (urlObj.searchParams.get('status') || 'success').toLowerCase();
      if (ref && status === 'success') {
        await sb(`mm_orders?order_ref=eq.${encodeURIComponent(ref)}`, {
          method: 'PATCH',
          body: { payment_status: 'paid', order_status: 'Confirmed', updated_at: new Date().toISOString() }
        });
      }
      res.statusCode = 302;
      res.setHeader('Location', `/?order_paid=${encodeURIComponent(ref)}&status=${status}`);
      return res.end();
    }

    if (method === 'POST' && path === '/api/coupons/validate') {
      const body = await readBody(req);
      const code = (body.code || '').trim().toUpperCase();
      const subtotal = Number(body.subtotal || 0);
      const rows = await sb(`mm_coupons?code=eq.${encodeURIComponent(code)}&active=eq.true&limit=1`);
      if (!rows || !rows.length) return sendJson(res, { valid: false, error: 'Invalid or expired coupon code.' }, 400);
      const c = rows[0];
      if (subtotal < c.min_order) return sendJson(res, { valid: false, error: `Minimum order of ৳${c.min_order.toLocaleString()} required for ${c.code}.` }, 400);
      const discount = c.discount_type === 'percent' ? Math.round(subtotal * (c.amount / 100)) : Math.min(subtotal, c.amount);
      return sendJson(res, { valid: true, code: c.code, discountType: c.discount_type, amount: c.amount, discount, description: c.description });
    }

    if (method === 'POST' && path === '/api/orders') {
      const body = await readBody(req);
      const name = (body.customerName || '').trim();
      const phone = (body.phone || '').trim();
      const address = (body.address || '').trim();
      const district = (body.district || 'Dhaka Metro').trim();
      const email = (body.email || '').trim();
      const items = Array.isArray(body.items) ? body.items : [];
      let paymentMethod = (body.paymentMethod || 'cod').trim().toLowerCase();
      let promoCode = (body.promoCode || '').trim().toUpperCase();
      if (!name || !phone || !address || !items.length) {
        return sendJson(res, { error: 'Name, phone, address, and items are required.' }, 400);
      }

      const settings = await getSettingsObj();
      const subtotal = items.reduce((s, i) => s + Number(i.priceBdt || 0) * Number(i.qty || 1), 0);
      let discount = 0;
      if (promoCode) {
        const cps = await sb(`mm_coupons?code=eq.${encodeURIComponent(promoCode)}&active=eq.true&limit=1`);
        if (cps && cps.length && subtotal >= cps[0].min_order) {
          const c = cps[0];
          discount = c.discount_type === 'percent' ? Math.round(subtotal * (c.amount / 100)) : Math.min(subtotal, c.amount);
          await sb(`mm_coupons?code=eq.${encodeURIComponent(c.code)}`, { method: 'PATCH', body: { usage_count: (c.usage_count || 0) + 1 } });
        } else {
          promoCode = '';
        }
      }

      const freeMin = Number(settings.free_shipping_min || 5000);
      const isDhaka = district.toLowerCase().includes('dhaka');
      const deliveryFee = isDhaka && subtotal >= freeMin ? 0 : (isDhaka ? Number(settings.dhaka_delivery_fee || 80) : Number(settings.outside_dhaka_fee || 150));
      const total = Math.max(0, subtotal - discount + deliveryFee);
      const orderRef = await nextOrderRef();

      let gws = await sb(`mm_payment_gateways?id=eq.${encodeURIComponent(paymentMethod)}&limit=1`);
      if (!gws || !gws.length) {
        gws = await sb('mm_payment_gateways?id=eq.cod&limit=1');
        paymentMethod = 'cod';
      }
      const gw = gws[0];
      const orderStatus = paymentMethod === 'cod' ? 'Confirmed' : 'Pending';

      const inserted = await sb('mm_orders', {
        method: 'POST',
        prefer: 'return=representation',
        body: [{
          order_ref: orderRef,
          customer_name: name,
          phone,
          email,
          address,
          district,
          items_json: items,
          subtotal,
          discount,
          promo_code: promoCode,
          delivery_fee: deliveryFee,
          total,
          payment_method: paymentMethod,
          payment_status: 'unpaid',
          transaction_id: '',
          order_status: orderStatus,
          notes: (body.notes || '').trim()
        }]
      });

      let orderObj = mapOrder(inserted[0]);
      const payment = await initiatePayment(gw, orderObj, originUrl);

      // Auto-send order request to configured Bangladesh Courier API if enabled
      let courierDispatch = null;
      try {
        const cCfg = await getCourierConfig();
        if (cCfg.autoSendEnabled && cCfg.autoTrigger === 'on_checkout') {
          const disp = await dispatchOrderToCourier(orderObj, null, 'auto_checkout');
          orderObj = attachCourier(orderObj, disp.courierMap);
          courierDispatch = disp.entry;
        }
      } catch (e) {
        console.error('Auto courier dispatch note:', e && e.message);
      }

      return sendJson(res, { order: orderObj, payment, courierDispatch }, 201);
    }

    if (method === 'POST' && path === '/api/payments/confirm') {
      const body = await readBody(req);
      const orderRef = (body.orderRef || '').trim();
      if (!orderRef) return sendJson(res, { error: 'Missing orderRef.' }, 400);
      const rows = await sb(`mm_orders?order_ref=eq.${encodeURIComponent(orderRef)}&limit=1`);
      if (!rows || !rows.length) return sendJson(res, { error: 'Order not found.' }, 404);
      const row = rows[0];
      const trxId = (body.transactionId || '').trim() || `${row.payment_method.slice(0, 3).toUpperCase()}${Math.floor(1000000 + Math.random() * 8999999)}`;
      const payer = (body.payerNumber || '').trim();
      const notes = `${row.notes || ''}${payer ? ` | Paid via ${row.payment_method.toUpperCase()} (${payer})` : ''}`.replace(/^ \| /, '');
      const updated = await sb(`mm_orders?order_ref=eq.${encodeURIComponent(orderRef)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: { payment_status: 'paid', order_status: 'Confirmed', transaction_id: trxId, notes, updated_at: new Date().toISOString() }
      });
      let orderObj = mapOrder(updated[0]);
      try {
        const cCfg = await getCourierConfig();
        const cmap = await getJsonSetting('order_courier_tracking');
        if (cCfg.autoSendEnabled && cCfg.autoTrigger === 'on_confirm' && !(cmap[orderRef] && cmap[orderRef].trackingCode)) {
          const disp = await dispatchOrderToCourier(orderObj, null, 'auto_confirm');
          orderObj = attachCourier(orderObj, disp.courierMap);
        }
      } catch {}
      return sendJson(res, { ok: true, order: orderObj });
    }

    /* ---- ADMIN AUTH ---- */
    if (method === 'POST' && path === '/api/admin/login') {
      const body = await readBody(req);
      const username = (body.username || '').trim();
      const password = String(body.password || '');
      const users = await sb(`mm_users?or=(username.ilike.${encodeURIComponent(username)},email.ilike.${encodeURIComponent(username)})&limit=1`);
      const pwOk = users && users.length && (verifyPassword(password, users[0].password_hash) || (password.trim() !== password && verifyPassword(password.trim(), users[0].password_hash)));
      if (!pwOk) {
        return sendJson(res, { error: 'Invalid username or password.' }, 401);
      }
      const user = users[0];
      const token = crypto.randomBytes(32).toString('base64url');
      const expiresAt = Date.now() / 1000 + 7 * 86400;
      await sb('mm_sessions', { method: 'POST', body: [{ token, user_id: user.id, expires_at: expiresAt }] });
      return sendJson(res, {
        token,
        user: { id: user.id, username: user.username, displayName: user.display_name, email: user.email, role: user.role }
      });
    }

    if (method === 'POST' && path === '/api/admin/logout') {
      const auth = req.headers.authorization || '';
      if (auth.startsWith('Bearer ')) {
        await sb(`mm_sessions?token=eq.${encodeURIComponent(auth.slice(7).trim())}`, { method: 'DELETE' });
      }
      return sendJson(res, { ok: true });
    }

    /* ---- PROTECTED ADMIN ROUTES ---- */
    const adminUser = await getAuthUser(req);
    if (!adminUser) return sendJson(res, { error: 'Unauthorized. Please log in to Mat Mohol Admin.' }, 401);

    if (method === 'GET' && path === '/api/admin/me') {
      return sendJson(res, { user: { id: adminUser.id, username: adminUser.username, displayName: adminUser.display_name, email: adminUser.email, role: adminUser.role } });
    }

    if (method === 'GET' && path === '/api/admin/dashboard') {
      const [orderRows, prodRows] = await Promise.all([
        sb('mm_orders?select=*&order=id.desc'),
        sb('mm_products?select=*')
      ]);
      const orders = (orderRows || []).map(mapOrder);
      const products = (prodRows || []).map(mapProduct);
      const totalRevenue = orders.filter((o) => o.orderStatus !== 'Cancelled').reduce((s, o) => s + o.total, 0);
      const paidRevenue = orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.total, 0);
      const pendingOrders = orders.filter((o) => o.orderStatus === 'Pending' || o.orderStatus === 'Processing').length;
      const lowStock = products.filter((p) => p.stock <= 15);
      const uniqueCustomers = new Set(orders.map((o) => o.phone)).size;

      const daily = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        daily[d] = { date: d, revenue: 0, orders: 0 };
      }
      for (const o of orders) {
        const day = (o.createdAt || '').slice(0, 10);
        if (daily[day] && o.orderStatus !== 'Cancelled') {
          daily[day].revenue += o.total;
          daily[day].orders += 1;
        }
      }
      const categoryCounts = {};
      for (const p of products) categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;

      return sendJson(res, {
        kpis: { totalRevenue, paidRevenue, totalOrders: orders.length, pendingOrders, totalProducts: products.length, lowStockCount: lowStock.length, totalCustomers: uniqueCustomers },
        dailySales: Object.values(daily),
        categoryCounts,
        recentOrders: orders.slice(0, 8),
        lowStockProducts: lowStock.slice(0, 5)
      });
    }

    if (method === 'GET' && path === '/api/admin/products') {
      const [rows, mediaMap] = await Promise.all([
        sb('mm_products?select=*&order=updated_at.desc,id.asc'),
        getJsonSetting('product_media_overrides')
      ]);
      return sendJson(res, { products: (rows || []).map((r) => attachMedia(mapProduct(r), mediaMap)) });
    }

    if (method === 'POST' && path === '/api/admin/products') {
      const b = await readBody(req);
      const pid = (b.id || `mm-${crypto.randomBytes(3).toString('hex')}`).trim();
      const sizes = Array.isArray(b.sizes) && b.sizes.length ? b.sizes : [{ label: 'Standard', price: Number(b.minPrice || 500) }];
      const prices = sizes.map((s) => Number(s.price || 0)).filter((x) => x > 0);
      const inserted = await sb('mm_products', {
        method: 'POST',
        prefer: 'return=representation',
        body: [{
          id: pid,
          name: (b.name || 'Untitled Product').trim(),
          short_name: (b.shortName || b.name || 'Product').trim(),
          badge: b.badge || null,
          tabs_json: b.tabs || ['new'],
          category: b.category || 'Door Mat',
          style: b.style || 'Traditional',
          color: b.color || 'Multi',
          room: b.room || 'Living Room',
          washable: b.washable !== false,
          rating: Number(b.rating || 4.9),
          reviews: Number(b.reviews || 12),
          min_price: Math.min(...prices),
          max_price: Math.max(...prices),
          compare_at: b.compareAt ? Number(b.compareAt) : null,
          discount_label: b.discountLabel || null,
          thickness: b.thickness || '10mm',
          weight: b.weight || '1,500 gsm',
          material: b.material || 'Premium Velvet + Anti-Slip Base',
          origin: b.origin || 'Mat Mohol BD',
          image_url: b.imageUrl || 'assets/products/carpet-maroon-room.jpg',
          room_image_url: b.roomImageUrl || b.imageUrl || 'assets/products/carpet-navy-room.jpg',
          sizes_json: sizes,
          stock: Number(b.stock || 50),
          status: b.status || 'published'
        }]
      });
      const mediaMap = await getJsonSetting('product_media_overrides');
      if (Array.isArray(b.gallery) || b.videoUrl !== undefined) {
        mediaMap[pid] = { gallery: Array.isArray(b.gallery) ? b.gallery : [], videoUrl: b.videoUrl || '' };
        await setJsonSetting('product_media_overrides', mediaMap);
      }
      return sendJson(res, { product: attachMedia(mapProduct(inserted[0]), mediaMap) }, 201);
    }

    if (method === 'PUT' && path.startsWith('/api/admin/products/')) {
      const pid = decodeURIComponent(path.split('/api/admin/products/')[1]);
      const b = await readBody(req);
      const sizes = Array.isArray(b.sizes) && b.sizes.length ? b.sizes : undefined;
      const patch = {
        name: b.name,
        short_name: b.shortName,
        badge: b.badge,
        tabs_json: b.tabs,
        category: b.category,
        style: b.style,
        color: b.color,
        room: b.room,
        washable: b.washable,
        compare_at: b.compareAt ? Number(b.compareAt) : null,
        discount_label: b.discountLabel,
        material: b.material,
        image_url: b.imageUrl,
        room_image_url: b.roomImageUrl,
        stock: Number(b.stock),
        status: b.status,
        updated_at: new Date().toISOString()
      };
      if (sizes) {
        const prices = sizes.map((s) => Number(s.price || 0)).filter((x) => x > 0);
        patch.sizes_json = sizes;
        patch.min_price = Math.min(...prices);
        patch.max_price = Math.max(...prices);
      }
      Object.keys(patch).forEach((k) => patch[k] === undefined && delete patch[k]);
      const updated = await sb(`mm_products?id=eq.${encodeURIComponent(pid)}`, { method: 'PATCH', prefer: 'return=representation', body: patch });
      const mediaMap = await getJsonSetting('product_media_overrides');
      if (Array.isArray(b.gallery) || b.videoUrl !== undefined) {
        mediaMap[pid] = { gallery: Array.isArray(b.gallery) ? b.gallery : [], videoUrl: b.videoUrl || '' };
        await setJsonSetting('product_media_overrides', mediaMap);
      }
      return sendJson(res, { product: attachMedia(mapProduct(updated[0]), mediaMap) });
    }

    if (method === 'DELETE' && path.startsWith('/api/admin/products/')) {
      const pid = decodeURIComponent(path.split('/api/admin/products/')[1]);
      await sb(`mm_products?id=eq.${encodeURIComponent(pid)}`, { method: 'DELETE' });
      return sendJson(res, { ok: true });
    }

    if (method === 'GET' && path === '/api/admin/categories') {
      const [cats, prods] = await Promise.all([
        sb('mm_categories?select=*&order=sort_order.asc,id.asc'),
        sb('mm_products?select=category')
      ]);
      const counts = {};
      for (const p of prods || []) counts[p.category] = (counts[p.category] || 0) + 1;
      return sendJson(res, {
        categories: (cats || []).map((c) => ({ id: c.id, name: c.name, slug: c.slug, subtitle: c.subtitle, imageUrl: c.image_url, sortOrder: c.sort_order, productCount: counts[c.name] || 0 }))
      });
    }

    if (method === 'POST' && path === '/api/admin/categories') {
      const b = await readBody(req);
      const name = (b.name || '').trim();
      if (!name) return sendJson(res, { error: 'Category name is required.' }, 400);
      await sb('mm_categories', { method: 'POST', body: [{ name, slug: name, subtitle: b.subtitle || '', image_url: b.imageUrl || 'assets/products/carpet-navy-room.jpg', sort_order: Number(b.sortOrder || 99) }] });
      return sendJson(res, { ok: true, name }, 201);
    }

    if (method === 'PUT' && path.startsWith('/api/admin/categories/')) {
      const cid = path.split('/api/admin/categories/')[1];
      const b = await readBody(req);
      const name = (b.name || '').trim();
      if (!name) return sendJson(res, { error: 'Category name is required.' }, 400);
      const existing = await sb(`mm_categories?id=eq.${encodeURIComponent(cid)}&limit=1`);
      if (!existing || !existing.length) return sendJson(res, { error: 'Category not found.' }, 404);
      const oldName = existing[0].name;
      const patch = {
        name,
        slug: name,
        subtitle: b.subtitle !== undefined ? b.subtitle : existing[0].subtitle,
        image_url: b.imageUrl !== undefined ? b.imageUrl : existing[0].image_url,
        sort_order: b.sortOrder !== undefined ? Number(b.sortOrder) : existing[0].sort_order
      };
      const updated = await sb(`mm_categories?id=eq.${encodeURIComponent(cid)}`, { method: 'PATCH', prefer: 'return=representation', body: patch });
      if (oldName && oldName !== name) {
        await sb(`mm_products?category=eq.${encodeURIComponent(oldName)}`, { method: 'PATCH', body: { category: name } });
      }
      return sendJson(res, { ok: true, category: updated[0] });
    }

    if (method === 'DELETE' && path.startsWith('/api/admin/categories/')) {
      const cid = path.split('/api/admin/categories/')[1];
      await sb(`mm_categories?id=eq.${encodeURIComponent(cid)}`, { method: 'DELETE' });
      return sendJson(res, { ok: true });
    }

    if (method === 'GET' && path === '/api/admin/orders') {
      const [rows, courierMap] = await Promise.all([
        sb('mm_orders?select=*&order=id.desc'),
        getJsonSetting('order_courier_tracking')
      ]);
      return sendJson(res, { orders: (rows || []).map((r) => attachCourier(mapOrder(r), courierMap)) });
    }

    if (method === 'PUT' && path.startsWith('/api/admin/orders/')) {
      const oid = decodeURIComponent(path.split('/api/admin/orders/')[1]);
      const b = await readBody(req);
      const patch = { updated_at: new Date().toISOString() };
      if (b.orderStatus !== undefined) patch.order_status = b.orderStatus;
      if (b.paymentStatus !== undefined) patch.payment_status = b.paymentStatus;
      if (b.transactionId !== undefined) patch.transaction_id = b.transactionId;
      if (b.notes !== undefined) patch.notes = b.notes;
      const updated = await sb(`mm_orders?order_ref=eq.${encodeURIComponent(oid)}`, { method: 'PATCH', prefer: 'return=representation', body: patch });
      let courierMap = await getJsonSetting('order_courier_tracking');
      if (b.courierName !== undefined || b.trackingCode !== undefined || b.courierNote !== undefined || b.trackingUrl !== undefined) {
        const prev = courierMap[oid] || {};
        courierMap[oid] = {
          ...prev,
          courierName: (b.courierName ?? prev.courierName ?? '').trim(),
          trackingCode: (b.trackingCode ?? prev.trackingCode ?? '').trim(),
          courierNote: (b.courierNote ?? prev.courierNote ?? '').trim(),
          trackingUrl: (b.trackingUrl ?? prev.trackingUrl ?? '').trim(),
          dispatchState: prev.dispatchState || ((b.trackingCode || '').trim() ? 'manual_booked' : ''),
          updatedAt: new Date().toISOString()
        };
        await setJsonSetting('order_courier_tracking', courierMap);
      }
      // Auto-send to courier when Admin confirms order (if trigger = 'on_confirm')
      if (b.orderStatus === 'Confirmed' && !(courierMap[oid] && courierMap[oid].trackingCode)) {
        try {
          const cCfg = await getCourierConfig();
          if (cCfg.autoSendEnabled && cCfg.autoTrigger === 'on_confirm') {
            const disp = await dispatchOrderToCourier(mapOrder(updated[0]), null, 'auto_confirm');
            courierMap = disp.courierMap;
          }
        } catch {}
      }
      return sendJson(res, { order: attachCourier(mapOrder(updated[0]), courierMap) });
    }

    if (method === 'DELETE' && path.startsWith('/api/admin/orders/')) {
      const oid = decodeURIComponent(path.split('/api/admin/orders/')[1]);
      await sb(`mm_orders?order_ref=eq.${encodeURIComponent(oid)}`, { method: 'DELETE' });
      return sendJson(res, { ok: true });
    }

    /* ---- ADMIN COURIER AUTOMATION & LIVE TRACKING ---- */
    if (method === 'GET' && path === '/api/admin/couriers') {
      const [config, rows, courierMap] = await Promise.all([
        getCourierConfig(),
        sb('mm_orders?select=*&order=id.desc'),
        getJsonSetting('order_courier_tracking')
      ]);
      const orders = (rows || []).map((r) => attachCourier(mapOrder(r), courierMap));
      const bookedCount = orders.filter((o) => o.trackingCode).length;
      const autoCount = orders.filter((o) => o.autoDispatched).length;
      const pendingDispatch = orders.filter((o) => !o.trackingCode && o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Delivered').length;
      return sendJson(res, { config, orders, stats: { totalOrders: orders.length, bookedCount, autoCount, pendingDispatch } });
    }

    if (method === 'PUT' && path === '/api/admin/couriers/config') {
      const b = await readBody(req);
      const current = await getCourierConfig();
      const next = mergeCourierConfig({
        autoSendEnabled: b.autoSendEnabled !== undefined ? Boolean(b.autoSendEnabled) : current.autoSendEnabled,
        autoTrigger: b.autoTrigger || current.autoTrigger,
        defaultProvider: b.defaultProvider || current.defaultProvider,
        providers: {
          steadfast: { ...current.providers.steadfast, ...((b.providers && b.providers.steadfast) || {}) },
          pathao: { ...current.providers.pathao, ...((b.providers && b.providers.pathao) || {}) },
          redx: { ...current.providers.redx, ...((b.providers && b.providers.redx) || {}) },
          webhook: { ...current.providers.webhook, ...((b.providers && b.providers.webhook) || {}) }
        }
      });
      await setJsonSetting('courier_integrations_config', next);
      return sendJson(res, { ok: true, config: next });
    }

    if (method === 'POST' && path === '/api/admin/couriers/test') {
      const b = await readBody(req);
      const pid = (b.providerId || 'steadfast').toLowerCase();
      const cfg = await getCourierConfig();
      const p = cfg.providers[pid];
      if (!p) return sendJson(res, { error: 'Unknown courier provider.' }, 404);
      if (pid === 'steadfast') {
        if (!p.apiKey || !p.secretKey) {
          return sendJson(res, { ok: true, message: 'Steadfast Auto-Booking Sandbox Ready! Paste your Api-Key & Secret-Key from portal.packzy.com and set Live mode to send real parcels.' });
        }
        try {
          const base = (p.baseUrl || 'https://portal.packzy.com/api/v1').replace(/\/$/, '');
          const r = await fetch(`${base}/get_balance`, { headers: { 'Api-Key': p.apiKey, 'Secret-Key': p.secretKey, 'Accept': 'application/json' } });
          const d = await r.json().catch(() => ({}));
          if (r.ok && d && (d.status === 200 || d.current_balance !== undefined)) {
            const bal = Number(d.current_balance || 0).toLocaleString();
            const pr = await fetch(`${base}/create_order`, {
              method: 'POST',
              headers: { 'Api-Key': p.apiKey, 'Secret-Key': p.secretKey, 'Content-Type': 'application/json', 'Accept': 'application/json' },
              body: '{}'
            });
            const pTxt = (await pr.text()).trim();
            if (pr.status === 401 || /not active/i.test(pTxt)) {
              return sendJson(res, { ok: false, message: `Steadfast Keys Valid (Balance: ৳${bal}), BUT Steadfast returned: "${pTxt}". Contact Steadfast Support to activate API order creation for your account.` }, 400);
            }
            return sendJson(res, { ok: true, message: `Steadfast Live Connected & Active for Auto-Booking! Balance: ৳${bal}` });
          }
          return sendJson(res, { ok: false, message: d.message || `Steadfast rejected credentials (HTTP ${r.status}).` }, 400);
        } catch (e) {
          return sendJson(res, { ok: false, message: e.message }, 500);
        }
      }
      if (pid === 'pathao') {
        if (!p.clientId || !p.clientSecret || !p.username || !p.password) {
          return sendJson(res, { ok: true, message: 'Pathao Auto-Booking Sandbox Ready! Add Client ID, Client Secret, Email, Password & Store ID for Live API.' });
        }
        try {
          const base = (p.mode === 'live' ? p.liveBaseUrl : p.sandboxBaseUrl).replace(/\/$/, '');
          const r = await fetch(`${base}/aladdin/api/v1/issue-token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id: p.clientId, client_secret: p.clientSecret, username: p.username, password: p.password, grant_type: 'password' })
          });
          const d = await r.json().catch(() => ({}));
          if (r.ok && d.access_token) return sendJson(res, { ok: true, message: `Pathao (${p.mode.toUpperCase()}) OAuth Token Verified! Ready for auto-booking.` });
          return sendJson(res, { ok: false, message: d.message || `Pathao Auth failed (HTTP ${r.status}).` }, 400);
        } catch (e) {
          return sendJson(res, { ok: false, message: e.message }, 500);
        }
      }
      if (pid === 'redx') {
        if (!p.accessToken) return sendJson(res, { ok: true, message: 'RedX Auto-Booking Sandbox Ready! Paste your API Access Token from RedX Merchant Dashboard for Live API.' });
        return sendJson(res, { ok: true, message: `RedX (${p.mode.toUpperCase()}) API Token saved & ready for auto-dispatch.` });
      }
      if (pid === 'webhook') {
        if (!p.webhookUrl) return sendJson(res, { ok: false, message: 'Enter a Webhook URL first.' }, 400);
        return sendJson(res, { ok: true, message: `Webhook endpoint configured: ${p.webhookUrl}` });
      }
      return sendJson(res, { ok: true, message: 'Courier verified.' });
    }

    if (method === 'POST' && path === '/api/admin/couriers/dispatch') {
      const b = await readBody(req);
      const orderRef = (b.orderRef || '').trim();
      if (!orderRef) return sendJson(res, { error: 'orderRef is required.' }, 400);
      const rows = await sb(`mm_orders?order_ref=eq.${encodeURIComponent(orderRef)}&limit=1`);
      if (!rows || !rows.length) return sendJson(res, { error: 'Order not found.' }, 404);
      const orderObj = mapOrder(rows[0]);
      const disp = await dispatchOrderToCourier(orderObj, b.providerId || null, 'manual_admin');
      return sendJson(res, { ok: disp.entry.dispatchState !== 'failed', order: attachCourier(orderObj, disp.courierMap), dispatch: disp.entry });
    }

    if (method === 'POST' && path === '/api/admin/couriers/sync') {
      const b = await readBody(req);
      const orderRef = (b.orderRef || '').trim();
      if (!orderRef) return sendJson(res, { error: 'orderRef is required.' }, 400);
      const rows = await sb(`mm_orders?order_ref=eq.${encodeURIComponent(orderRef)}&limit=1`);
      if (!rows || !rows.length) return sendJson(res, { error: 'Order not found.' }, 404);
      const resSync = await syncOrderCourierStatus(mapOrder(rows[0]));
      if (!resSync.ok) return sendJson(res, resSync, 400);
      return sendJson(res, resSync);
    }

    if (method === 'GET' && path === '/api/admin/couriers/track') {
      const q = (urlObj.searchParams.get('q') || '').trim();
      if (!q) return sendJson(res, { error: 'Provide Order Ref, Phone, Tracking Code, or Consignment ID.' }, 400);
      const courierMap = await getJsonSetting('order_courier_tracking');
      const ql = q.toLowerCase();
      const matchedRefs = Object.entries(courierMap)
        .filter(([, c]) => c && ((c.trackingCode && c.trackingCode.toLowerCase().includes(ql)) || (c.consignmentId && c.consignmentId.toLowerCase().includes(ql))))
        .map(([ref]) => ref);
      let rows = await sb(`mm_orders?select=*&or=(order_ref.ilike.*${encodeURIComponent(q)}*,phone.ilike.*${encodeURIComponent(q)}*,customer_name.ilike.*${encodeURIComponent(q)}*)&order=id.desc&limit=10`);
      if (matchedRefs.length) {
        const extra = await sb(`mm_orders?select=*&order_ref=in.(${matchedRefs.map(encodeURIComponent).join(',')})&order=id.desc&limit=10`);
        const seen = new Set((rows || []).map((r) => r.order_ref));
        for (const r of extra || []) if (!seen.has(r.order_ref)) { (rows = rows || []).push(r); seen.add(r.order_ref); }
      }
      return sendJson(res, { orders: (rows || []).map((r) => attachCourier(mapOrder(r), courierMap)) });
    }

    /* ---- ADMIN INVOICE SYSTEM (AUTO ORDER INVOICES + MANUAL INVOICES) ---- */
    if (method === 'GET' && path === '/api/admin/invoices') {
      const [rows, courierMap, manualWrap] = await Promise.all([
        sb('mm_orders?select=*&order=id.desc'),
        getJsonSetting('order_courier_tracking'),
        getJsonSetting('manual_invoices_list')
      ]);
      const manualList = Array.isArray(manualWrap.items) ? manualWrap.items : [];
      const autoInvoices = (rows || []).map((r) => {
        const o = attachCourier(mapOrder(r), courierMap);
        const paid = o.paymentStatus === 'paid';
        const total = Number(o.total || 0);
        return {
          id: `auto-${o.orderRef}`,
          invoiceNo: formatAutoInvoiceNo(o.orderRef),
          type: 'auto',
          orderRef: o.orderRef,
          issueDate: String(o.createdAt || '').slice(0, 10),
          dueDate: String(o.createdAt || '').slice(0, 10),
          customerName: o.customerName,
          phone: o.phone,
          email: o.email,
          address: o.address,
          district: o.district,
          items: (o.items || []).map((i) => ({ name: i.name || 'Item', size: i.size || '', qty: Math.max(1, Number(i.qty || 1)), unitPrice: Number(i.priceBdt || i.unitPrice || 0) })),
          subtotal: Number(o.subtotal || 0),
          discount: Number(o.discount || 0),
          promoCode: o.promoCode || '',
          deliveryFee: Number(o.deliveryFee || 0),
          total,
          advancePaid: paid ? total : 0,
          balanceDue: paid ? 0 : total,
          paymentMethod: String(o.paymentMethod || 'COD').toUpperCase(),
          paymentStatus: paid ? 'paid' : 'unpaid',
          transactionId: o.transactionId || '',
          orderStatus: o.orderStatus || 'Pending',
          courierName: o.courierName || '',
          trackingCode: o.trackingCode || '',
          notes: o.notes || '',
          createdAt: o.createdAt || '',
          sortId: Number(o.id || 0)
        };
      });
      const all = [...manualList, ...autoInvoices].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || (Number(b.sortId || 0) - Number(a.sortId || 0)));
      let totalBilled = 0, totalPaid = 0, totalDue = 0;
      for (const inv of all) {
        if (inv.orderStatus === 'Cancelled') continue;
        totalBilled += Number(inv.total || 0);
        totalPaid += Number(inv.advancePaid || 0);
        totalDue += Number(inv.balanceDue || 0);
      }
      return sendJson(res, {
        invoices: all,
        nextManualInvoiceNo: await nextManualInvoiceNo(manualList, false),
        stats: { totalCount: all.length, autoCount: autoInvoices.length, manualCount: manualList.length, totalBilled, totalPaid, totalDue }
      });
    }

    if (method === 'POST' && path === '/api/admin/invoices') {
      const b = await readBody(req);
      const name = (b.customerName || '').trim();
      const rawItems = Array.isArray(b.items) ? b.items : [];
      if (!name || !rawItems.length) return sendJson(res, { error: 'Customer name and at least 1 item are required.' }, 400);
      const cleanItems = rawItems
        .map((it) => ({ name: (it.name || '').trim(), size: (it.size || '').trim(), qty: Math.max(1, Number(it.qty || 1)), unitPrice: Math.max(0, Number(it.unitPrice ?? it.priceBdt ?? 0)) }))
        .filter((it) => it.name);
      if (!cleanItems.length) return sendJson(res, { error: 'Add at least one valid item.' }, 400);
      const subtotal = cleanItems.reduce((s, i) => s + i.qty * i.unitPrice, 0);
      const discount = Math.max(0, Number(b.discount || 0));
      const deliveryFee = Math.max(0, Number(b.deliveryFee || 0));
      const total = Math.max(0, subtotal - discount + deliveryFee);
      let payStatus = String(b.paymentStatus || 'unpaid').toLowerCase().trim();
      const advance = payStatus === 'paid' ? total : Math.min(total, Math.max(0, Number(b.advancePaid || 0)));
      const due = Math.max(0, total - advance);
      if (advance >= total && total > 0) payStatus = 'paid';
      else if (advance > 0 && due > 0) payStatus = 'partial';
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const wrap = await getJsonSetting('manual_invoices_list');
      const list = Array.isArray(wrap.items) ? wrap.items : [];
      const autoNo = await nextManualInvoiceNo(list, true);
      const inv = {
        id: `man-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
        invoiceNo: (b.invoiceNo || '').trim() || autoNo,
        type: 'manual',
        orderRef: (b.orderRef || '').trim(),
        issueDate: (b.issueDate || '').trim() || now.slice(0, 10),
        dueDate: (b.dueDate || '').trim() || now.slice(0, 10),
        customerName: name,
        phone: (b.phone || '').trim(),
        email: (b.email || '').trim(),
        address: (b.address || '').trim(),
        district: (b.district || 'Dhaka Metro').trim(),
        items: cleanItems,
        subtotal,
        discount,
        promoCode: (b.promoCode || '').trim(),
        deliveryFee,
        total,
        advancePaid: advance,
        balanceDue: due,
        paymentMethod: (b.paymentMethod || 'Cash on Delivery').trim(),
        paymentStatus: payStatus,
        transactionId: (b.transactionId || '').trim(),
        orderStatus: payStatus === 'paid' ? 'Confirmed' : 'Pending',
        courierName: (b.courierName || '').trim(),
        trackingCode: (b.trackingCode || '').trim(),
        notes: (b.notes || 'Thank you for shopping with Mat Mohol BD!').trim(),
        createdAt: now
      };
      list.unshift(inv);
      await setJsonSetting('manual_invoices_list', { items: list });
      return sendJson(res, { ok: true, invoice: inv }, 201);
    }

    if (method === 'PUT' && path.startsWith('/api/admin/invoices/')) {
      const invId = decodeURIComponent(path.split('/api/admin/invoices/')[1]);
      const b = await readBody(req);
      const wrap = await getJsonSetting('manual_invoices_list');
      const list = Array.isArray(wrap.items) ? wrap.items : [];
      const idx = list.findIndex((x) => x.id === invId);
      if (idx === -1) return sendJson(res, { error: 'Manual invoice not found.' }, 404);
      const old = list[idx];
      const rawItems = Array.isArray(b.items) ? b.items : (old.items || []);
      const cleanItems = rawItems
        .map((it) => ({ name: (it.name || '').trim(), size: (it.size || '').trim(), qty: Math.max(1, Number(it.qty || 1)), unitPrice: Math.max(0, Number(it.unitPrice ?? it.priceBdt ?? 0)) }))
        .filter((it) => it.name);
      const subtotal = cleanItems.reduce((s, i) => s + i.qty * i.unitPrice, 0);
      const discount = Math.max(0, Number(b.discount ?? old.discount ?? 0));
      const deliveryFee = Math.max(0, Number(b.deliveryFee ?? old.deliveryFee ?? 0));
      const total = Math.max(0, subtotal - discount + deliveryFee);
      let payStatus = String(b.paymentStatus ?? old.paymentStatus ?? 'unpaid').toLowerCase().trim();
      const advance = payStatus === 'paid' ? total : Math.min(total, Math.max(0, Number(b.advancePaid ?? old.advancePaid ?? 0)));
      const due = Math.max(0, total - advance);
      if (advance >= total && total > 0) payStatus = 'paid';
      else if (advance > 0 && due > 0) payStatus = 'partial';
      list[idx] = {
        ...old,
        invoiceNo: (b.invoiceNo ?? old.invoiceNo).trim(),
        issueDate: (b.issueDate ?? old.issueDate).trim(),
        dueDate: (b.dueDate ?? old.dueDate).trim(),
        customerName: (b.customerName ?? old.customerName).trim(),
        phone: (b.phone ?? old.phone).trim(),
        email: (b.email ?? old.email).trim(),
        address: (b.address ?? old.address).trim(),
        district: (b.district ?? old.district).trim(),
        items: cleanItems,
        subtotal,
        discount,
        deliveryFee,
        total,
        advancePaid: advance,
        balanceDue: due,
        paymentMethod: (b.paymentMethod ?? old.paymentMethod).trim(),
        paymentStatus: payStatus,
        transactionId: (b.transactionId ?? old.transactionId).trim(),
        courierName: (b.courierName ?? old.courierName).trim(),
        trackingCode: (b.trackingCode ?? old.trackingCode).trim(),
        notes: (b.notes ?? old.notes).trim()
      };
      await setJsonSetting('manual_invoices_list', { items: list });
      return sendJson(res, { ok: true, invoice: list[idx] });
    }

    if (method === 'DELETE' && path.startsWith('/api/admin/invoices/')) {
      const invId = decodeURIComponent(path.split('/api/admin/invoices/')[1]);
      const wrap = await getJsonSetting('manual_invoices_list');
      const list = (Array.isArray(wrap.items) ? wrap.items : []).filter((x) => x.id !== invId);
      await setJsonSetting('manual_invoices_list', { items: list });
      return sendJson(res, { ok: true });
    }

    if (method === 'GET' && path === '/api/admin/payments') {
      const rows = await sb('mm_payment_gateways?select=*&order=id.asc');
      return sendJson(res, { gateways: (rows || []).map((g) => mapGateway(g, true)) });
    }

    if (method === 'PUT' && path.startsWith('/api/admin/payments/')) {
      const gid = decodeURIComponent(path.split('/api/admin/payments/')[1]);
      const b = await readBody(req);
      const existing = await sb(`mm_payment_gateways?id=eq.${encodeURIComponent(gid)}&limit=1`);
      if (!existing || !existing.length) return sendJson(res, { error: 'Gateway not found.' }, 404);
      const mergedCfg = { ...(existing[0].config_json || {}), ...(b.config || {}) };
      const updated = await sb(`mm_payment_gateways?id=eq.${encodeURIComponent(gid)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: { enabled: Boolean(b.enabled), mode: b.mode || existing[0].mode, config_json: mergedCfg, updated_at: new Date().toISOString() }
      });
      return sendJson(res, { gateway: mapGateway(updated[0], true) });
    }

    if (method === 'POST' && path === '/api/admin/payments/test') {
      const b = await readBody(req);
      const gid = (b.id || '').trim();
      const rows = await sb(`mm_payment_gateways?id=eq.${encodeURIComponent(gid)}&limit=1`);
      if (!rows || !rows.length) return sendJson(res, { error: 'Gateway not found.' }, 404);
      const gw = rows[0];
      const cfg = gw.config_json || {};
      if (gid === 'cod') return sendJson(res, { ok: true, message: 'Cash on Delivery is active and ready.' });
      if (gid === 'bkash') {
        const missing = ['app_key', 'app_secret', 'username', 'password'].filter((k) => !cfg[k]);
        return sendJson(res, { ok: true, message: missing.length ? `Sandbox Simulator Ready. Add ${missing.join(', ')} for live bKash API.` : `bKash (${gw.mode.toUpperCase()}) credentials saved & ready.` });
      }
      if (gid === 'sslcommerz') {
        return sendJson(res, { ok: true, message: (!cfg.store_id || !cfg.store_passwd) ? 'Sandbox Simulator Ready. Add Store ID & Password for live SSLCommerz.' : `SSLCommerz (${gw.mode.toUpperCase()}) Store '${cfg.store_id}' ready.` });
      }
      if (gid === 'nagad') {
        return sendJson(res, { ok: true, message: (!cfg.merchant_id || !cfg.private_key) ? 'Sandbox Simulator Ready. Add Merchant ID & RSA Keys for live Nagad.' : `Nagad (${gw.mode.toUpperCase()}) Merchant '${cfg.merchant_id}' configured.` });
      }
      if (gid === 'stripe') {
        return sendJson(res, { ok: true, message: (!cfg.publishable_key || !cfg.secret_key) ? 'Sandbox Simulator Ready. Add pk_/sk_ keys for live Stripe.' : `Stripe (${gw.mode.toUpperCase()}) keys configured.` });
      }
      return sendJson(res, { ok: true, message: 'Gateway verified.' });
    }

    if (method === 'GET' && path === '/api/admin/coupons') {
      const rows = await sb('mm_coupons?select=*&order=code.asc');
      return sendJson(res, {
        coupons: (rows || []).map((c) => ({ code: c.code, discountType: c.discount_type, amount: c.amount, minOrder: c.min_order, active: Boolean(c.active), usageCount: c.usage_count, description: c.description }))
      });
    }

    if (method === 'POST' && path === '/api/admin/coupons') {
      const b = await readBody(req);
      const code = (b.code || '').trim().toUpperCase();
      if (!code) return sendJson(res, { error: 'Code required.' }, 400);
      await sb('mm_coupons', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: [{ code, discount_type: b.discountType || 'percent', amount: Number(b.amount || 10), min_order: Number(b.minOrder || 0), active: b.active !== false, description: b.description || '' }]
      });
      return sendJson(res, { ok: true, code }, 201);
    }

    if (method === 'DELETE' && path.startsWith('/api/admin/coupons/')) {
      const code = decodeURIComponent(path.split('/api/admin/coupons/')[1]).toUpperCase();
      await sb(`mm_coupons?code=eq.${encodeURIComponent(code)}`, { method: 'DELETE' });
      return sendJson(res, { ok: true });
    }

    if (method === 'GET' && path === '/api/admin/customers') {
      const rows = await sb('mm_orders?select=*&order=id.desc');
      const map = {};
      for (const r of rows || []) {
        const k = (r.phone || '').trim();
        if (!map[k]) {
          map[k] = { name: r.customer_name, phone: r.phone, email: r.email || '', address: r.address, district: r.district, orderCount: 0, totalSpent: 0, lastOrder: r.created_at };
        }
        map[k].orderCount += 1;
        if (r.order_status !== 'Cancelled') map[k].totalSpent += Number(r.total || 0);
      }
      return sendJson(res, { customers: Object.values(map) });
    }

    if (method === 'GET' && path === '/api/admin/media') {
      const media = STATIC_CATALOG_MEDIA.map((name) => ({ name, url: `assets/products/${name}`, source: 'catalog' }));
      try {
        const listRes = await fetch(`${SUPABASE_URL}/storage/v1/object/list/mm-media`, {
          method: 'POST',
          headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ limit: 100, offset: 0, sortBy: { column: 'created_at', order: 'desc' } })
        });
        const uploaded = await listRes.json();
        if (Array.isArray(uploaded)) {
          for (const f of uploaded) {
            if (f.name && !f.name.startsWith('.')) {
              media.unshift({ name: f.name, url: `${SUPABASE_URL}/storage/v1/object/public/mm-media/${encodeURIComponent(f.name)}`, source: 'uploads' });
            }
          }
        }
      } catch {}
      return sendJson(res, { media });
    }

    if (method === 'POST' && path === '/api/admin/media/sign-upload') {
      const b = await readBody(req);
      const safe = (b.filename || `vid_${Date.now()}.mp4`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const uniqueName = `${Date.now()}_${safe}`;
      const signRes = await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/mm-media/${encodeURIComponent(uniqueName)}`, {
        method: 'POST',
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', 'x-upsert': 'true' },
        body: JSON.stringify({})
      });
      const signData = await signRes.json().catch(() => ({}));
      if (!signRes.ok || !signData.url) {
        return sendJson(res, { error: signData.message || signData.error || 'Could not create signed upload URL.' }, 500);
      }
      const signedPath = signData.url.startsWith('/storage/v1/') ? signData.url : `/storage/v1${signData.url.startsWith('/') ? '' : '/'}${signData.url}`;
      const signedUrl = signData.url.startsWith('http') ? signData.url : `${SUPABASE_URL}${signedPath}`;
      return sendJson(res, {
        ok: true,
        name: uniqueName,
        signedUrl,
        publicUrl: `${SUPABASE_URL}/storage/v1/object/public/mm-media/${encodeURIComponent(uniqueName)}`
      });
    }

    if (method === 'POST' && path === '/api/admin/media/upload') {
      const b = await readBody(req);
      const safe = (b.filename || `img_${Date.now()}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const uniqueName = `${Date.now()}_${safe}`;
      const dataUrl = b.dataUrl || '';
      const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/);
      const contentType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const rawB64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const buf = Buffer.from(rawB64, 'base64');
      const upRes = await fetch(`${SUPABASE_URL}/storage/v1/object/mm-media/${encodeURIComponent(uniqueName)}`, {
        method: 'POST',
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': contentType, 'x-upsert': 'true' },
        body: buf
      });
      if (!upRes.ok) return sendJson(res, { error: 'Supabase Storage upload failed.' }, 500);
      return sendJson(res, { ok: true, name: uniqueName, url: `${SUPABASE_URL}/storage/v1/object/public/mm-media/${encodeURIComponent(uniqueName)}` }, 201);
    }

    if (method === 'DELETE' && path.startsWith('/api/admin/media/')) {
      const fname = decodeURIComponent(path.split('/api/admin/media/')[1]);
      await fetch(`${SUPABASE_URL}/storage/v1/object/mm-media/${encodeURIComponent(fname)}`, {
        method: 'DELETE',
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }
      });
      return sendJson(res, { ok: true });
    }

    if (method === 'GET' && path === '/api/admin/settings') {
      return sendJson(res, { settings: await getSettingsObj() });
    }

    if (method === 'PUT' && path === '/api/admin/settings') {
      const b = await readBody(req);
      const rows = Object.entries(b).map(([key, value]) => ({ key: String(key), value: String(value) }));
      await sb('mm_settings', { method: 'POST', prefer: 'resolution=merge-duplicates', body: rows });
      return sendJson(res, { settings: await getSettingsObj() });
    }

    if (method === 'POST' && path === '/api/admin/password') {
      const b = await readBody(req);
      if (!verifyPassword(b.currentPassword || '', adminUser.password_hash)) {
        return sendJson(res, { error: 'Current password is incorrect.' }, 400);
      }
      if ((b.newPassword || '').length < 6) return sendJson(res, { error: 'New password must be at least 6 characters.' }, 400);
      await sb(`mm_users?id=eq.${adminUser.id}`, { method: 'PATCH', body: { password_hash: hashPassword(b.newPassword) } });
      return sendJson(res, { ok: true, message: 'Admin password updated in Supabase!' });
    }

    return sendJson(res, { error: 'API route not found.' }, 404);
  } catch (err) {
    console.error('[MatMohol API Error]', err);
    return sendJson(res, { error: err.message || 'Internal server error' }, 500);
  }
};
