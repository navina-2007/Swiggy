import bcrypt from 'bcrypt';
import type Database from 'better-sqlite3';
import { ALGO_CONSTANTS, SLOT_TIMES } from '../../../shared/constants';
import type { MenuItemOptionGroup } from '../../../shared/types';
import { computeBatchCloseTime } from '../algorithms/batching';
import { getDynamicFee } from '../algorithms/pricing';
import { optimiseRoute } from '../algorithms/routing';

const STUDENT_NAMES = [
  'Aarav Sharma',
  'Priya Nair',
  'Rohan Deshmukh',
  'Ananya Kulkarni',
  'Vikram Patel',
  'Sneha Iyer',
  'Kabir Verma',
  'Diya Menon',
  'Arjun Reddy',
  'Meera Joshi',
  'Siddharth Rao',
  'Tanvi Gupta',
  'Aditya Singh',
  'Kavya Shetty',
  'Nikhil Kapoor',
  'Rhea Chatterjee',
  'Pranav Kulkarni',
  'Ishita Bansal',
  'Devansh Mehta',
  'Pooja Hegde',
  'Yashwant Pawar',
  'Shruti Gokhale',
  'Karan Malhotra',
  'Nandini Krishnan',
  'Omkar Shinde',
  'Aditi Saxena',
  'Harshvardhan Tiwari',
  'Swati Bhosale',
  'Rishabh Jain',
  'Neha Choudhary',
  'Varun Kulkarni',
  'Sakshi Agarwal',
  'Mayank Mishra',
  'Anjali Pillai',
  'Tushar Kadam',
  'Bhavna Patil',
  'Gaurav Sen',
  'Zoya Khan',
  'Saurabh Kulkarni',
];

const HOSTELS = ['Sahyadri Hostel A', 'Vindhya Block B', 'Satpura Hall C', 'Nilgiri Girls Hostel', 'Aravalli Tower D'];

const SPICE_OPTIONS: MenuItemOptionGroup = {
  name: 'Spice Level',
  required: true,
  multiSelect: false,
  choices: [
    { label: 'Mild', priceDelta: 0 },
    { label: 'Medium (Recommended)', priceDelta: 0 },
    { label: 'Hostel Spicy 🔥', priceDelta: 0 },
  ],
};

const PORTION_OPTIONS: MenuItemOptionGroup = {
  name: 'Portion Size',
  required: true,
  multiSelect: false,
  choices: [
    { label: 'Regular', priceDelta: 0 },
    { label: 'Jumbo', priceDelta: 55 },
  ],
};

const ADDON_OPTIONS: MenuItemOptionGroup = {
  name: 'Add-ons',
  required: false,
  multiSelect: true,
  choices: [
    { label: 'Extra Raita / Chutney', priceDelta: 20 },
    { label: 'Butter Topping', priceDelta: 25 },
    { label: 'Masala Chaas (250ml)', priceDelta: 35 },
  ],
};

export function seedDatabaseIfEmpty(db: Database.Database, force = false): void {
  const existingCount = (db.prepare('SELECT COUNT(*) as c FROM campuses').get() as { c: number }).c;
  if (existingCount > 0 && !force) return;

  if (force) {
    db.exec(`
      DELETE FROM saved_searches;
      DELETE FROM reviews;
      DELETE FROM notifications;
      DELETE FROM rewards;
      DELETE FROM group_cart_items;
      DELETE FROM group_carts;
      DELETE FROM payments;
      DELETE FROM order_items;
      DELETE FROM orders;
      DELETE FROM routes;
      DELETE FROM batches;
      DELETE FROM simulated_riders;
      DELETE FROM menu_items;
      DELETE FROM restaurants;
      DELETE FROM student_profiles;
      DELETE FROM drop_points;
      DELETE FROM campuses;
      DELETE FROM users;
      DELETE FROM sim_state;
    `);
  }

  const demoPasswordHash = bcrypt.hashSync('demo1234', 10);
  const now = new Date();

  const insertAll = db.transaction(() => {
    // 1. Campuses (15-30 km from Pune city center)
    const campuses = [
      {
        id: 'campus-1',
        name: 'Sahyadri Institute of Technology',
        shortName: 'SIT Valley',
        city: 'Pune Outskirts',
        distanceKm: 24,
        lat: 18.5105,
        lng: 73.7120,
      },
      {
        id: 'campus-2',
        name: 'Deccan Valley Engineering College',
        shortName: 'DVEC Hills',
        city: 'Lavale, Pune',
        distanceKm: 19,
        lat: 18.5360,
        lng: 73.7380,
      },
      {
        id: 'campus-3',
        name: 'Indrayani Science & Arts Campus',
        shortName: 'ISAC Ridge',
        city: 'Talegaon, Pune',
        distanceKm: 28,
        lat: 18.6750,
        lng: 73.6810,
      },
      {
        id: 'campus-4',
        name: 'Kaveri National Law & Mgmt Univ',
        shortName: 'KNLMU',
        city: 'Pirangut, Pune',
        distanceKm: 21,
        lat: 18.5040,
        lng: 73.6790,
      },
    ];

    const insertCampus = db.prepare(`
      INSERT INTO campuses (id, name, short_name, city, distance_from_city_km, lat, lng, slot_times_json, batch_capacity, batch_window_min)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertDrop = db.prepare(`
      INSERT INTO drop_points (id, campus_id, name, landmark, lat, lng, discount)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const c of campuses) {
      insertCampus.run(
        c.id,
        c.name,
        c.shortName,
        c.city,
        c.distanceKm,
        c.lat,
        c.lng,
        JSON.stringify(SLOT_TIMES),
        ALGO_CONSTANTS.BATCH_CAPACITY,
        ALGO_CONSTANTS.BATCH_WINDOW_MIN,
      );
      insertDrop.run(`dp-${c.id}-1`, c.id, 'Main Hostel Gate', 'Near Security Booth & Cycle Stand', c.lat + 0.0012, c.lng - 0.0009, 5);
      insertDrop.run(`dp-${c.id}-2`, c.id, 'Central Library Plaza', 'Reading Hall Porch', c.lat - 0.0008, c.lng + 0.0014, 5);
      insertDrop.run(`dp-${c.id}-3`, c.id, 'Student Canteen Block', 'Quad Steps & ATM', c.lat + 0.0004, c.lng + 0.0006, 5);
    }

    // 2. Restaurants (14 realistic Indian restaurants in nearby food clusters)
    const restaurantSeeds = [
      { id: 'rest-1', name: 'Nizam Shahi Biryani House', cuisines: ['Biryani', 'North Indian'], rating: 4.6, lat: 18.5450, lng: 73.7760, prep: 18, veg: 0, slug: 'biryani-royal' },
      { id: 'rest-2', name: 'Udupi Darshini Express', cuisines: ['South Indian', 'Cafe & Beverages'], rating: 4.5, lat: 18.5480, lng: 73.7790, prep: 12, veg: 1, slug: 'dosa-udupi' },
      { id: 'rest-3', name: 'Kathi Junction & Rolls', cuisines: ['Rolls & Wraps', 'North Indian'], rating: 4.4, lat: 18.5425, lng: 73.7735, prep: 14, veg: 0, slug: 'roll-kathi' },
      { id: 'rest-4', name: 'Himalayan Momo Shack', cuisines: ['Chinese & Momos'], rating: 4.5, lat: 18.5510, lng: 73.7820, prep: 15, veg: 0, slug: 'momos-shack' },
      { id: 'rest-5', name: 'Annapurna Ghar Ka Thali', cuisines: ['North Indian', 'South Indian'], rating: 4.7, lat: 18.5462, lng: 73.7745, prep: 16, veg: 1, slug: 'thali-annapurna' },
      { id: 'rest-6', name: 'Bombay Chowpatty Chaat', cuisines: ['Street Food & Chaat', 'Desserts & Mithai'], rating: 4.3, lat: 18.5535, lng: 73.7850, prep: 10, veg: 1, slug: 'chaat-bombay' },
      { id: 'rest-7', name: 'Kumbakonam Filter Coffee Co.', cuisines: ['Cafe & Beverages', 'South Indian'], rating: 4.8, lat: 18.5495, lng: 73.7775, prep: 9, veg: 1, slug: 'coffee-filter' },
      { id: 'rest-8', name: 'Punjabi Tadka Dhaba', cuisines: ['North Indian', 'Biryani'], rating: 4.4, lat: 18.5620, lng: 73.7910, prep: 20, veg: 0, slug: 'curry-dhaba' },
      { id: 'rest-9', name: 'Wok & Bowl Express', cuisines: ['Chinese & Momos'], rating: 4.2, lat: 18.5645, lng: 73.7945, prep: 16, veg: 0, slug: 'noodles-wok' },
      { id: 'rest-10', name: 'Mithai Mahal & Lassi Bar', cuisines: ['Desserts & Mithai', 'Cafe & Beverages'], rating: 4.6, lat: 18.5550, lng: 73.7880, prep: 10, veg: 1, slug: 'dessert-mithai' },
      { id: 'rest-11', name: 'Deccan Spice Kitchen', cuisines: ['Biryani', 'South Indian'], rating: 4.5, lat: 18.5310, lng: 73.7610, prep: 17, veg: 0, slug: 'biryani-deccan' },
      { id: 'rest-12', name: 'Satvik Pure Veg Rasoi', cuisines: ['North Indian', 'Street Food & Chaat'], rating: 4.6, lat: 18.5335, lng: 73.7640, prep: 14, veg: 1, slug: 'thali-satvik' },
      { id: 'rest-13', name: 'Midnight Chai & Bun Maska', cuisines: ['Cafe & Beverages', 'Rolls & Wraps'], rating: 4.7, lat: 18.5350, lng: 73.7670, prep: 8, veg: 1, slug: 'coffee-chai' },
      { id: 'rest-14', name: 'Tandoor Nights Express', cuisines: ['North Indian', 'Rolls & Wraps'], rating: 4.3, lat: 18.5590, lng: 73.7890, prep: 19, veg: 0, slug: 'roll-tandoor' },
    ];

    const insertRest = db.prepare(`
      INSERT INTO restaurants (id, name, cuisines_json, rating, review_count, lat, lng, prep_time_min, cover_url, is_veg)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMenu = db.prepare(`
      INSERT INTO menu_items (id, restaurant_id, category, name, description, price, is_veg, image_url, options_json, is_popular)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const menuTemplates: Record<string, Array<{ cat: string; name: string; desc: string; price: number; veg: number; slug: string; pop?: number }>> = {
      'rest-1': [
        { cat: 'Biryani Specials', name: 'Hyderabadi Chicken Dum Biryani', desc: 'Slow-cooked basmati rice layered with spiced chicken, saffron & mirchi ka salan.', price: 249, veg: 0, slug: 'biryani-chicken', pop: 1 },
        { cat: 'Biryani Specials', name: 'Subz Nizami Veg Biryani', desc: 'Aromatic long-grain rice with paneer, beans, carrots & roasted cashews.', price: 199, veg: 1, slug: 'biryani-veg', pop: 1 },
        { cat: 'Biryani Specials', name: 'Egg Masala Dum Biryani', desc: 'Two boiled masala eggs nestled in fragrant saffron dum rice.', price: 209, veg: 0, slug: 'biryani-egg' },
        { cat: 'Biryani Specials', name: 'Boneless Chicken 65 Biryani', desc: 'Crispy spicy Chicken 65 tossed over flavoured biryani rice.', price: 269, veg: 0, slug: 'biryani-65' },
        { cat: 'Kebabs & Starters', name: 'Paneer Tikka Seekh', desc: 'Char-grilled cottage cheese skewers with mint chutney.', price: 179, veg: 1, slug: 'curry-paneer' },
        { cat: 'Kebabs & Starters', name: 'Chicken Reshmi Kebab', desc: 'Melt-in-mouth creamy marinated chicken kebabs (6 pcs).', price: 229, veg: 0, slug: 'curry-kebab' },
        { cat: 'Beverages & Sides', name: 'Burani Garlic Raita', desc: 'Chilled curd tempered with roasted cumin and garlic.', price: 49, veg: 1, slug: 'chaat-raita' },
        { cat: 'Desserts', name: 'Double Ka Meetha', desc: 'Rich saffron bread pudding topped with pistachios.', price: 99, veg: 1, slug: 'dessert-meetha' },
      ],
      'rest-2': [
        { cat: 'Crispy Dosas', name: 'Ghee Roast Masala Dosa', desc: 'Golden crisp crepe roasted in pure ghee with spiced potato masala & 3 chutneys.', price: 119, veg: 1, slug: 'dosa-masala', pop: 1 },
        { cat: 'Crispy Dosas', name: 'Mysore Cheese Masala Dosa', desc: 'Fiery red Mysore garlic spread with melted cheese and potato filling.', price: 149, veg: 1, slug: 'dosa-mysore', pop: 1 },
        { cat: 'Crispy Dosas', name: 'Onion Rava Dosa', desc: 'Lacy semolina crepe studded with caramelized onions & curry leaves.', price: 129, veg: 1, slug: 'dosa-rava' },
        { cat: 'Idli & Vada', name: 'Steamed Idli Vada Combo', desc: '2 fluffy steamed idlis and 1 crispy medu vada with hot sambar.', price: 89, veg: 1, slug: 'dosa-idli' },
        { cat: 'Idli & Vada', name: 'Thatte Ghee Podi Idli', desc: 'Plate-sized soft idli drenched in gunpowder spice and melted ghee.', price: 109, veg: 1, slug: 'dosa-podi' },
        { cat: 'Rice Bowls', name: 'Bisi Bele Bath Bowl', desc: 'Comforting Karnataka spiced lentil & rice hotpot with boondi.', price: 135, veg: 1, slug: 'thali-bisi' },
        { cat: 'Beverages', name: 'Madras Filter Coffee', desc: 'Authentic brass-frothed decoction coffee in a spill-proof flask.', price: 45, veg: 1, slug: 'coffee-madras', pop: 1 },
        { cat: 'Desserts', name: 'Pineapple Kesari Bath', desc: 'Warm saffron semolina halwa with cashews.', price: 65, veg: 1, slug: 'dessert-kesari' },
      ],
      'rest-3': [
        { cat: 'Signature Rolls', name: 'Double Paneer Tikka Roll', desc: 'Smoky tandoori paneer wrapped in flaky laccha paratha with mint mayo.', price: 149, veg: 1, slug: 'roll-paneer', pop: 1 },
        { cat: 'Signature Rolls', name: 'Kolkata Double Egg Chicken Roll', desc: 'Street-style paratha layered with omelette, spiced chicken & pickled onions.', price: 169, veg: 0, slug: 'roll-chicken', pop: 1 },
        { cat: 'Signature Rolls', name: 'Crispy Aloo Achari Roll', desc: 'Tangy pickle-spiced potato fingers wrapped with crunchy slaw.', price: 109, veg: 1, slug: 'roll-aloo' },
        { cat: 'Signature Rolls', name: 'Mutton Seekh Kathi Roll', desc: 'Juicy minced mutton seekh rolled with green chutney and chaat masala.', price: 219, veg: 0, slug: 'roll-mutton' },
        { cat: 'Loaded Bowls', name: 'Peri Peri Paneer Rice Box', desc: 'Herb rice topped with smoky peri-peri paneer cubes and garlic dip.', price: 189, veg: 1, slug: 'curry-bowl' },
        { cat: 'Sides', name: 'Masala Fries', desc: 'Crisp skin-on fries dusted with tangy chaat spice.', price: 89, veg: 1, slug: 'chaat-fries' },
        { cat: 'Beverages', name: 'Nimbu Pudina Shikanji', desc: 'Zesty fresh lime cooler with mint and black salt.', price: 55, veg: 1, slug: 'coffee-shikanji' },
        { cat: 'Desserts', name: 'Choco Lava Brownie', desc: 'Warm fudgy chocolate brownie square.', price: 89, veg: 1, slug: 'dessert-brownie' },
      ],
      'rest-4': [
        { cat: 'Steamed Momos', name: 'Classic Veg Steamed Momos (8 pcs)', desc: 'Delicate wrappers stuffed with finely minced cabbage, carrot & ginger.', price: 119, veg: 1, slug: 'momos-veg', pop: 1 },
        { cat: 'Steamed Momos', name: 'Juicy Chicken Steamed Momos (8 pcs)', desc: 'Tender minced chicken & scallion dumplings with fiery red chilli garlic dip.', price: 139, veg: 0, slug: 'momos-chicken', pop: 1 },
        { cat: 'Tandoori & Kurkure', name: 'Kurkure Paneer Momos (6 pcs)', desc: 'Crunchy panko-crusted paneer momos with schezwan mayo.', price: 159, veg: 1, slug: 'momos-kurkure' },
        { cat: 'Tandoori & Kurkure', name: 'Afghani Malai Chicken Momos', desc: 'Creamy cashew-charred momos tossed with butter and coriander.', price: 179, veg: 0, slug: 'momos-malai' },
        { cat: 'Noodles & Soups', name: 'Veg Thukpa Noodle Soup', desc: 'Warm Himalayan broth packed with noodles and seasonal greens.', price: 149, veg: 1, slug: 'noodles-thukpa' },
        { cat: 'Noodles & Soups', name: 'Schezwan Hakka Noodles', desc: 'Wok-tossed smoky street noodles with bell peppers.', price: 159, veg: 1, slug: 'noodles-hakka' },
        { cat: 'Sides', name: 'Chilli Potato Fingers', desc: 'Crispy honey-chilli glazed potato strips with sesame.', price: 129, veg: 1, slug: 'noodles-chilli' },
        { cat: 'Beverages', name: 'Peach Iced Tea', desc: 'Chilled brewed black tea infused with ripe peach.', price: 69, veg: 1, slug: 'coffee-icedtea' },
      ],
      'rest-5': [
        { cat: 'Complete Thalis', name: 'Homestyle Mini Veg Thali', desc: '2 rotis, dal tadka, paneer sabzi, jeera rice, salad & pickle.', price: 159, veg: 1, slug: 'thali-mini', pop: 1 },
        { cat: 'Complete Thalis', name: 'Maharaja Special Veg Thali', desc: '3 butter rotis, dal makhani, kadai paneer, veg pulao, raita & gulab jamun.', price: 229, veg: 1, slug: 'thali-maharaja', pop: 1 },
        { cat: 'Complete Thalis', name: 'Jain Satvik Thali (No Onion/Garlic)', desc: 'Freshly prepared pure Jain meal with 3 phulkas, yellow dal, paneer & rice.', price: 189, veg: 1, slug: 'thali-jain' },
        { cat: 'Rice Combos', name: 'Rajma Chawal Comfort Bowl', desc: 'Slow-simmered Kashmiri rajma over steamed basmati rice with kachumber.', price: 139, veg: 1, slug: 'curry-rajma' },
        { cat: 'Rice Combos', name: 'Dal Makhani & Garlic Naan Combo', desc: 'Creamy black lentils with 2 buttered garlic naans.', price: 179, veg: 1, slug: 'curry-dal' },
        { cat: 'Breads', name: 'Aloo Paratha (2 pcs) with Curd', desc: 'Stuffed whole-wheat parathas with white butter, curd & pickle.', price: 119, veg: 1, slug: 'dosa-paratha' },
        { cat: 'Beverages', name: 'Patiala Sweet Lassi', desc: 'Thick churned yogurt topped with malai and rose petals.', price: 75, veg: 1, slug: 'coffee-lassi' },
        { cat: 'Desserts', name: 'Warm Gulab Jamun (2 pcs)', desc: 'Soft khoya dumplings soaked in cardamom sugar syrup.', price: 59, veg: 1, slug: 'dessert-jamun', pop: 1 },
      ],
    };

    const fallbackItems = (r: (typeof restaurantSeeds)[number]) => [
      { cat: 'Campus Favourites', name: `${r.name.split(' ')[0]} Special Combo`, desc: 'Generous student-portion signature meal packed spill-proof for campus delivery.', price: 169, veg: r.veg, slug: r.slug, pop: 1 },
      { cat: 'Campus Favourites', name: 'Classic Paneer Masala Bowl', desc: 'Rich tomato-cashew gravy with fragrant cumin rice.', price: 179, veg: 1, slug: 'curry-paneer', pop: 1 },
      { cat: 'Mains', name: r.veg ? 'Chole Bhature Plate (2 pcs)' : 'Butter Chicken & Naan Box', desc: 'Hearty hostel dinner favourite served hot with pickled onions.', price: r.veg ? 139 : 229, veg: r.veg, slug: r.slug },
      { cat: 'Mains', name: 'Veg Pulao & Raita Box', desc: 'Light spiced vegetable pulao with fresh mint raita.', price: 149, veg: 1, slug: 'biryani-pulao' },
      { cat: 'Snacks & Chaat', name: r.slug.includes('chaat') ? 'Mumbai Pav Bhaji' : 'Crispy Samosa Chaat', desc: 'Tangy tamarind, mint chutney, sev & spiced masala.', price: 99, veg: 1, slug: 'chaat-snack' },
      { cat: 'Snacks & Chaat', name: 'Cheese Corn Grilled Sandwich', desc: 'Toasted 3-layer club sandwich with sweet corn & herbs.', price: 115, veg: 1, slug: 'roll-sandwich' },
      { cat: 'Beverages', name: 'Adrak Masala Chai Flask (2 Cups)', desc: 'Hot ginger-cardamom chai in an insulated travel pouch.', price: 65, veg: 1, slug: 'coffee-chai' },
      { cat: 'Desserts', name: 'Kesar Rasmalai (2 pcs)', desc: 'Chilled saffron-cardamom milk dumplings with almonds.', price: 89, veg: 1, slug: 'dessert-rasmalai' },
    ];

    const allMenuItems: Array<{ id: string; restaurantId: string; name: string; price: number; isVeg: number; prepTimeMin: number; restaurantName: string; lat: number; lng: number }> = [];

    for (const r of restaurantSeeds) {
      insertRest.run(
        r.id,
        r.name,
        JSON.stringify(r.cuisines),
        r.rating,
        85 + Math.floor(Math.random() * 400),
        r.lat,
        r.lng,
        r.prep,
        `/api/art/restaurant/${r.slug}.svg`,
        r.veg,
      );

      const items = menuTemplates[r.id] || fallbackItems(r);
      items.forEach((item, idx) => {
        const itemId = `${r.id}-item-${idx + 1}`;
        const opts: MenuItemOptionGroup[] = [PORTION_OPTIONS];
        if (!item.cat.includes('Beverage') && !item.cat.includes('Dessert')) {
          opts.push(SPICE_OPTIONS, ADDON_OPTIONS);
        }
        insertMenu.run(
          itemId,
          r.id,
          item.cat,
          item.name,
          item.desc,
          item.price,
          item.veg,
          `/api/art/dish/${item.slug}.svg`,
          JSON.stringify(opts),
          item.pop ? 1 : 0,
        );
        allMenuItems.push({
          id: itemId,
          restaurantId: r.id,
          name: item.name,
          price: item.price,
          isVeg: item.veg,
          prepTimeMin: r.prep,
          restaurantName: r.name,
          lat: r.lat,
          lng: r.lng,
        });
      });
    }

    // 3. 40 Demo Students (student@demo.com + 39 peers)
    const insertUser = db.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertProfile = db.prepare(`
      INSERT INTO student_profiles (user_id, campus_id, hostel, room, diet, budget_min, budget_max, cuisines_json, points, tier, onboarded, notify_batch_closing, notify_fee_drop, notify_rider_updates, referral_code)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?)
    `);

    const demoCreatedAt = new Date(now.getTime() - 14 * 86400_000).toISOString();
    insertUser.run(
      'user-demo',
      'Rohan Kulkarni',
      'student@demo.com',
      '9876543210',
      demoPasswordHash,
      '/api/art/avatar/rohan-kulkarni.svg',
      demoCreatedAt,
    );
    insertProfile.run(
      'user-demo',
      'campus-1',
      'Sahyadri Hostel A',
      '304',
      'veg',
      100,
      300,
      JSON.stringify(['Biryani', 'South Indian', 'Street Food & Chaat']),
      420,
      'Silver',
      1,
      'ROHAN420',
    );

    const peerIds: string[] = [];
    STUDENT_NAMES.forEach((name, idx) => {
      const uid = `user-peer-${idx + 1}`;
      peerIds.push(uid);
      const slug = name.toLowerCase().replace(/\s+/g, '-');
      const email = `${slug.replace(/[^a-z-]/g, '')}@college.edu.in`;
      const phone = `98${String(10000000 + idx * 123457).slice(0, 8)}`;
      const campusId = campuses[idx % campuses.length].id;
      const hostel = HOSTELS[idx % HOSTELS.length];
      const points = 120 + ((idx * 73) % 950);
      const tier = points >= 750 ? 'Gold' : points >= 300 ? 'Silver' : 'Bronze';
      insertUser.run(uid, name, email, phone, demoPasswordHash, `/api/art/avatar/${slug}.svg`, demoCreatedAt);
      insertProfile.run(
        uid,
        campusId,
        hostel,
        String(101 + ((idx * 17) % 300)),
        idx % 3 === 0 ? 'non-veg' : 'veg',
        90,
        280,
        JSON.stringify(['Biryani', 'Chinese & Momos', 'Rolls & Wraps']),
        points,
        tier,
        1,
        `POOL${100 + idx}`,
      );
    });

    // 4. 8 Virtual Riders
    const riders = [
      { id: 'rider-1', name: 'Mahesh Bhosale', rating: 4.9, vehicle: 'MH-12 EV 4821', phone: '9822011223', lat: 18.5440, lng: 73.7750 },
      { id: 'rider-2', name: 'Suresh Yadav', rating: 4.8, vehicle: 'MH-12 CP 1904', phone: '9822011224', lat: 18.5490, lng: 73.7810 },
      { id: 'rider-3', name: 'Vikash Kumar', rating: 4.7, vehicle: 'MH-14 EV 7732', phone: '9822011225', lat: 18.5320, lng: 73.7630 },
      { id: 'rider-4', name: 'Imran Shaikh', rating: 4.9, vehicle: 'MH-12 CP 5510', phone: '9822011226', lat: 18.5600, lng: 73.7890 },
      { id: 'rider-5', name: 'Deepak Pawar', rating: 4.6, vehicle: 'MH-12 EV 3098', phone: '9822011227', lat: 18.5460, lng: 73.7780 },
      { id: 'rider-6', name: 'Ramesh Nair', rating: 4.8, vehicle: 'MH-14 CP 8842', phone: '9822011228', lat: 18.5250, lng: 73.7500 },
      { id: 'rider-7', name: 'Santosh More', rating: 4.7, vehicle: 'MH-12 EV 6214', phone: '9822011229', lat: 18.5540, lng: 73.7860 },
      { id: 'rider-8', name: 'Akash Jadhav', rating: 4.9, vehicle: 'MH-12 CP 9103', phone: '9822011230', lat: 18.5380, lng: 73.7700 },
    ];
    const insertRider = db.prepare(`
      INSERT INTO simulated_riders (id, name, rating, vehicle, avatar_url, phone, status, current_lat, current_lng)
      VALUES (?, ?, ?, ?, ?, ?, 'IDLE', ?, ?)
    `);
    for (const rd of riders) {
      insertRider.run(
        rd.id,
        rd.name,
        rd.rating,
        rd.vehicle,
        `/api/art/avatar/${rd.name.toLowerCase().replace(/\s+/g, '-')}.svg`,
        rd.phone,
        rd.lat,
        rd.lng,
      );
    }

    // 5. Open live batches on campus-1..4 so Home carousel immediately has active filling batches
    const insertBatch = db.prepare(`
      INSERT INTO batches (id, campus_id, slot_time, status, capacity, closes_at, fee_tier, route_id, rider_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrder = db.prepare(`
      INSERT INTO orders (id, user_id, batch_id, mode, status, subtotal, tax, delivery_fee, discount, total, drop_point_id, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (id, order_id, menu_item_id, qty, options_json, price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertPayment = db.prepare(`
      INSERT INTO payments (id, order_id, method, status, amount, split_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertRoute = db.prepare(`
      INSERT INTO routes (id, batch_id, stops_json, polyline_json, distance_km, eta_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const openBatches = [
      { id: 'batch-live-1', campusId: 'campus-1', slot: '8:00 PM', count: 6, minsLeft: 14 },
      { id: 'batch-live-2', campusId: 'campus-1', slot: '10:30 PM', count: 4, minsLeft: 18 },
      { id: 'batch-live-3', campusId: 'campus-2', slot: '8:00 PM', count: 5, minsLeft: 16 },
      { id: 'batch-live-4', campusId: 'campus-3', slot: '8:00 PM', count: 3, minsLeft: 19 },
      { id: 'batch-live-5', campusId: 'campus-4', slot: '8:00 PM', count: 7, minsLeft: 11 },
    ];

    let orderSeq = 1;
    for (const b of openBatches) {
      const closesAt = computeBatchCloseTime(now, b.minsLeft);
      const fee = getDynamicFee(b.count, ALGO_CONSTANTS.BATCH_CAPACITY);
      insertBatch.run(b.id, b.campusId, b.slot, 'OPEN', ALGO_CONSTANTS.BATCH_CAPACITY, closesAt, fee, null, null, now.toISOString());

      // Populate peer student orders into this open batch (restaurants 1..3 for cluster tight demo)
      for (let i = 0; i < b.count; i++) {
        const uid = peerIds[(orderSeq + i * 3) % peerIds.length];
        const menuItem = allMenuItems[(i * 7) % 24]; // first 3 restaurants
        const oid = `ord-live-${orderSeq++}`;
        const sub = menuItem.price;
        const tax = Math.round(sub * ALGO_CONSTANTS.TAX_RATE);
        const delFee = Math.max(0, fee - 5);
        const total = sub + tax + delFee;
        const dpId = `dp-${b.campusId}-${(i % 3) + 1}`;
        insertOrder.run(oid, uid, b.id, 'POOL', 'PLACED', sub, tax, delFee, 5, total, dpId, null, now.toISOString());
        insertOrderItem.run(`oi-${oid}`, oid, menuItem.id, 1, '{}', menuItem.price);
        insertPayment.run(`pay-${oid}`, oid, 'UPI', 'PAID', total, '[]');
      }
    }

    // 6. One week of historical DELIVERED batches & orders (including 4 for student@demo.com)
    const insertReview = db.prepare(`
      INSERT INTO reviews (id, order_id, food_rating, rider_rating, tags_json, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (let day = 1; day <= 6; day++) {
      const pastDate = new Date(now.getTime() - day * 86400_000);
      const batchId = `batch-past-${day}`;
      const routeId = `route-past-${day}`;
      const riderId = riders[day % riders.length].id;
      const campusId = day <= 4 ? 'campus-1' : campuses[day % campuses.length].id;
      const batchSize = 7 + (day % 3); // 7-9 students -> ₹19 or ₹9 tier
      const feeTier = getDynamicFee(batchSize, 10);

      insertBatch.run(
        batchId,
        campusId,
        SLOT_TIMES[day % SLOT_TIMES.length],
        'DELIVERED',
        10,
        pastDate.toISOString(),
        feeTier,
        routeId,
        riderId,
        pastDate.toISOString(),
      );

      const routeInputs: Parameters<typeof optimiseRoute>[0] = [];
      for (let j = 0; j < batchSize; j++) {
        const isDemoUser = day <= 4 && j === 0;
        const uid = isDemoUser ? 'user-demo' : peerIds[(day * 5 + j) % peerIds.length];
        const menuItem = allMenuItems[(day * 4 + (j % 3) * 8) % allMenuItems.length];
        const oid = `ord-past-${day}-${j}`;
        const qty = isDemoUser ? 2 : 1;
        const sub = menuItem.price * qty;
        const tax = Math.round(sub * ALGO_CONSTANTS.TAX_RATE);
        const delFee = Math.max(0, feeTier - 5);
        const total = sub + tax + delFee;
        const dpId = `dp-${campusId}-${(j % 3) + 1}`;
        const dpLat = campuses.find((c) => c.id === campusId)!.lat;
        const dpLng = campuses.find((c) => c.id === campusId)!.lng;

        insertOrder.run(oid, uid, batchId, 'POOL', 'DELIVERED', sub, tax, delFee, 5, total, dpId, 'Call at gate', pastDate.toISOString());
        insertOrderItem.run(`oi-${oid}`, oid, menuItem.id, qty, JSON.stringify({ 'Portion Size': ['Regular'] }), menuItem.price);
        insertPayment.run(`pay-${oid}`, oid, isDemoUser ? 'UPI' : 'WALLET', 'PAID', total, '[]');

        if (isDemoUser && day <= 2) {
          insertReview.run(
            `rev-${oid}`,
            oid,
            5,
            5,
            JSON.stringify(['Hot food', 'On-time', 'Great savings']),
            'Super fresh biryani and saved ₹65 on delivery!',
            pastDate.toISOString(),
          );
        }

        routeInputs.push({
          orderId: oid,
          restaurantId: menuItem.restaurantId,
          restaurantName: menuItem.restaurantName,
          restaurantLat: menuItem.lat,
          restaurantLng: menuItem.lng,
          prepTimeMin: menuItem.prepTimeMin,
          dropPointId: dpId,
          dropPointName: 'Main Hostel Gate',
          dropLat: dpLat,
          dropLng: dpLng,
        });
      }

      const opt = optimiseRoute(routeInputs);
      insertRoute.run(
        routeId,
        batchId,
        JSON.stringify(opt.stops),
        JSON.stringify(opt.polyline),
        opt.distanceKm,
        JSON.stringify(opt.etaMinutes),
      );
    }

    // 7. Rewards history for demo user
    const insertReward = db.prepare(`
      INSERT INTO rewards (id, user_id, type, points, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertReward.run('rew-1', 'user-demo', 'BONUS', 150, 'Welcome to Campus Pool bonus', new Date(now.getTime() - 6 * 86400_000).toISOString());
    insertReward.run('rew-2', 'user-demo', 'EARN', 90, 'Pooled order #ord-past-4-0 (9 students joined)', new Date(now.getTime() - 4 * 86400_000).toISOString());
    insertReward.run('rew-3', 'user-demo', 'EARN', 80, 'Pooled order #ord-past-3-0 (7 students joined)', new Date(now.getTime() - 3 * 86400_000).toISOString());
    insertReward.run('rew-4', 'user-demo', 'EARN', 100, '3-day Campus Pool streak bonus 🔥', new Date(now.getTime() - 1 * 86400_000).toISOString());

    // 8. Notifications for demo user
    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, body, read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotif.run(
      'notif-1',
      'user-demo',
      'FEE_DROP',
      '8:00 PM Batch hit ₹19 tier!',
      '6 students from SIT Valley joined the 8:00 PM pool. 2 more to unlock ₹9 delivery!',
      0,
      new Date(now.getTime() - 15 * 60_000).toISOString(),
    );
    insertNotif.run(
      'notif-2',
      'user-demo',
      'REWARD',
      'You reached Silver Tier!',
      'Congrats Rohan! You unlocked Silver tier perks and saved ₹264 this week.',
      1,
      new Date(now.getTime() - 86400_000).toISOString(),
    );

    // 9. Sample Group Cart
    db.prepare(`
      INSERT INTO group_carts (id, host_id, campus_id, title, occasion, slot_time, invite_code, status, order_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', NULL, ?)
    `).run('gc-demo-1', 'user-demo', 'campus-1', 'Hostel A Exam Night Feast', 'Exam Night', '10:30 PM', 'EXAM1030', now.toISOString());

    db.prepare(`
      INSERT INTO group_cart_items (id, group_cart_id, user_id, menu_item_id, qty, options_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('gci-1', 'gc-demo-1', 'user-demo', 'rest-1-item-2', 1, '{}');

    db.prepare(`
      INSERT INTO group_cart_items (id, group_cart_id, user_id, menu_item_id, qty, options_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('gci-2', 'gc-demo-1', peerIds[0], 'rest-2-item-1', 2, '{}');

    db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES ('time_factor', '1')`).run();
  });

  insertAll();
}
