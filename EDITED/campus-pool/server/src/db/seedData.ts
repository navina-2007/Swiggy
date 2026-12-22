import type { RegionTag } from '../../../shared/constants';
import type { MenuItemOptionGroup } from '../../../shared/types';

export const SPICE_OPTIONS: MenuItemOptionGroup = {
  name: 'Spice Level',
  required: true,
  multiSelect: false,
  choices: [
    { label: 'Mild', priceDelta: 0 },
    { label: 'Medium (Recommended)', priceDelta: 0 },
    { label: 'Hostel Spicy', priceDelta: 0 },
  ],
};

export const PORTION_OPTIONS: MenuItemOptionGroup = {
  name: 'Portion Size',
  required: true,
  multiSelect: false,
  choices: [
    { label: 'Regular', priceDelta: 0 },
    { label: 'Jumbo', priceDelta: 55 },
  ],
};

export const ADDON_OPTIONS: MenuItemOptionGroup = {
  name: 'Add-ons',
  required: false,
  multiSelect: true,
  choices: [
    { label: 'Extra Raita / Salna', priceDelta: 20 },
    { label: 'Ghee Topping', priceDelta: 25 },
    { label: 'Madras Filter Coffee', priceDelta: 35 },
  ],
};

export interface CampusSeed {
  id: string;
  name: string;
  shortName: string;
  city: string;
  distanceKm: number;
  lat: number;
  lng: number;
  mainGateName: string;
}

/**
 * 5 strictly fictional replica colleges around the Chennai outskirts (15–30 km from city food hub).
 * Each has exactly ONE delivery point: "<Campus name> Main Gate".
 */
export const CAMPUS_SEEDS: CampusSeed[] = [
  {
    id: 'campus-1',
    name: 'Sri Marutham Institute of Engineering & Technology',
    shortName: 'SMIET',
    city: 'Sriperumbudur Rd, Chennai West',
    distanceKm: 24,
    lat: 12.969,
    lng: 80.009,
    mainGateName: 'Sri Marutham Institute of Engineering & Technology Main Gate',
  },
  {
    id: 'campus-2',
    name: 'Vellaru Arts & Science College',
    shortName: 'VASC',
    city: 'Maraimalai Nagar, Chennai South',
    distanceKm: 21,
    lat: 12.796,
    lng: 80.025,
    mainGateName: 'Vellaru Arts & Science College Main Gate',
  },
  {
    id: 'campus-3',
    name: 'Kurinji College of Engineering & Computing',
    shortName: 'KCEC',
    city: 'Thiruvallur Corridor, Chennai NW',
    distanceKm: 27,
    lat: 13.118,
    lng: 79.963,
    mainGateName: 'Kurinji College of Engineering & Computing Main Gate',
  },
  {
    id: 'campus-4',
    name: 'Mullai Institute of Technology & Management',
    shortName: 'MITM',
    city: 'Ponneri Highway, Chennai North',
    distanceKm: 23,
    lat: 13.268,
    lng: 80.185,
    mainGateName: 'Mullai Institute of Technology & Management Main Gate',
  },
  {
    id: 'campus-5',
    name: 'Neithal College of Science & Humanities',
    shortName: 'NCSH',
    city: 'Kelambakkam Outer, Chennai SE',
    distanceKm: 18,
    lat: 12.785,
    lng: 80.225,
    mainGateName: 'Neithal College of Science & Humanities Main Gate',
  },
];

export interface DishSeed {
  cat: string;
  region: RegionTag;
  name: string;
  desc: string;
  price: number;
  veg: number;
  img: string;
  pop?: number;
}

export interface RestaurantSeed {
  id: string;
  name: string;
  citySet: 'chennai' | 'trichy';
  region: RegionTag;
  cuisines: string[];
  priceRange: string;
  rating: number;
  reviewCount: number;
  lat: number;
  lng: number;
  prep: number;
  veg: number;
  dishes: DishSeed[];
}

const d = (
  cat: string,
  region: RegionTag,
  name: string,
  desc: string,
  price: number,
  veg: number,
  imgSlug: string,
  pop = 0,
): DishSeed => ({
  cat,
  region,
  name,
  desc,
  price,
  veg,
  img: `/images/dishes/${imgSlug}.webp`,
  pop,
});

/**
 * 10 fictional restaurants/cafes/bakeries in the Chennai set
 * + 6 fictional restaurants/cafes/bakeries in the Trichy set.
 */
export const RESTAURANT_SEEDS: RestaurantSeed[] = [
  // ================= CHENNAI SET (10) =================
  {
    id: 'rest-ch-1',
    name: 'Palar Leaf Ambur Biryani',
    citySet: 'chennai',
    region: 'Arcot / Ambur',
    cuisines: ['Biryani', 'Parotta & Gravies'],
    priceRange: '₹120–₹290',
    rating: 4.7,
    reviewCount: 412,
    lat: 12.9965,
    lng: 80.1945,
    prep: 18,
    veg: 0,
    dishes: [
      d('Ambur Specials', 'Arcot / Ambur', 'Ambur Star Chicken Biryani', 'Seeraga samba dum biryani cooked with red chilli paste, served with dalcha & onion raita.', 219, 0, 'ambur-biryani', 1),
      d('Ambur Specials', 'Arcot / Ambur', 'Ambur Mutton Dum Biryani', 'Tender goat pieces layered in fragrant jeera samba rice with slow-infused spices.', 289, 0, 'mutton-biryani', 1),
      d('Ambur Specials', 'Arcot / Ambur', 'Egg Kuska & Dalcha Box', 'Spiced aromatic biryani rice paired with two boiled eggs and brinjal dalcha.', 149, 0, 'egg-biryani'),
      d('Ambur Specials', 'Arcot / Ambur', 'Subz Ambur Veg Biryani', 'Mixed veggies, paneer cubes and fried onions in traditional Ambur spice masala.', 169, 1, 'veg-biryani'),
      d('Sides & Curries', 'Arcot / Ambur', 'Arcot Brinjal Dalcha', 'Tangy lentil and roasted eggplant stew — authentic biryani companion.', 89, 1, 'brinjal-dalcha'),
      d('Sides & Curries', 'Chettinad', 'Pepper Chicken Roast', 'Cracked black pepper dry fry with shallots and crispy curry leaves.', 189, 0, 'pepper-chicken'),
      d('Sweets', 'Arcot / Ambur', 'Arcot Makkan Peda (2 pcs)', 'Syrup-soaked khoya sweet stuffed with raisins, cashews and saffron.', 95, 1, 'makkan-peda', 1),
      d('Beverages', 'Chennai', 'Madras Filter Coffee Flask', 'Strong brass-frothed filter coffee in a spill-proof student flask.', 49, 1, 'filter-coffee'),
    ],
  },
  {
    id: 'rest-ch-2',
    name: 'Kovai Hearth Kongu Kitchen',
    citySet: 'chennai',
    region: 'Kongu',
    cuisines: ['South Indian', 'Parotta & Gravies'],
    priceRange: '₹99–₹270',
    rating: 4.6,
    reviewCount: 288,
    lat: 12.999,
    lng: 80.201,
    prep: 17,
    veg: 0,
    dishes: [
      d('Kongu Signatures', 'Kongu', 'Kongu Mutton Chukka', 'Dry roasted mutton tossed with hand-ground shallots, black pepper and curry leaves.', 269, 0, 'mutton-chukka', 1),
      d('Kongu Signatures', 'Kongu', 'Arisi Paruppu Sadam', 'Comforting Coimbatore rice & toor dal hotpot finished with pure ghee and appalam.', 129, 1, 'arisi-paruppu', 1),
      d('Kongu Signatures', 'Kongu', 'Ragi Kali & Kozhi Kuzhambu', 'Two soft finger-millet balls paired with rustic Kongu country chicken gravy.', 189, 0, 'ragi-kali', 1),
      d('Kongu Signatures', 'Kongu', 'Kongu Kola Urundai (5 pcs)', 'Crisp spiced minced mutton meatballs fried golden with fennel and garlic.', 219, 0, 'kola-urundai'),
      d('Rice & Meals', 'Kongu', 'Ghee Arisi Paruppu Veg Bowl', 'Homestyle lentil rice with crispy papad and roasted peanut pickle.', 109, 1, 'arisi-paruppu'),
      d('Starters', 'Chettinad', 'Chicken Pepper Dry', 'Boneless chicken tossed in Tellicherry pepper and roasted red chilli flakes.', 179, 0, 'pepper-chicken'),
      d('Tiffin', 'Chennai', 'Idli Vada Duo', 'Two soft idlis with one crispy medu vada, sambar and twin chutneys.', 79, 1, 'idli-vada'),
      d('Drinks', 'Madurai', 'Mini Jigarthanda Cup', 'Chilled almond gum, thickened milk and rose-scented sweet treat.', 89, 1, 'jigarthanda'),
    ],
  },
  {
    id: 'rest-ch-3',
    name: 'Aachi Courtyard Chettinad',
    citySet: 'chennai',
    region: 'Chettinad',
    cuisines: ['South Indian', 'Parotta & Gravies'],
    priceRange: '₹90–₹280',
    rating: 4.8,
    reviewCount: 356,
    lat: 12.992,
    lng: 80.196,
    prep: 19,
    veg: 0,
    dishes: [
      d('Chettinad Curries', 'Chettinad', 'Chicken Chettinad Masala', 'Aromatic Karaikudi chicken gravy roasted with star anise, kalpasi and fennel.', 229, 0, 'chicken-chettinad', 1),
      d('Chettinad Curries', 'Chettinad', 'Chettinad Mutton Kuzhambu', 'Slow-simmered bone-in mutton curry in traditional earthen spice paste.', 279, 0, 'mutton-kuzhambu', 1),
      d('Starters', 'Chettinad', 'Chettinad Pepper Chicken', 'Fiery peppercorn tossed chicken bites with crisp curry leaves.', 199, 0, 'pepper-chicken', 1),
      d('Tiffin', 'Chettinad', 'Kuzhi Paniyaram (6 pcs)', 'Golden crisp fermented rice-lentil dumplings with spicy kara & coconut chutneys.', 95, 1, 'kuzhi-paniyaram', 1),
      d('Tiffin', 'Chettinad', 'Sweet Vellam Paniyaram (6 pcs)', 'Soft jaggery-cardamom paniyarams drizzled with warm ghee.', 99, 1, 'kuzhi-paniyaram'),
      d('Combos', 'Madurai', 'Parotta & Chicken Chettinad', 'Two flaky parottas served with signature Chicken Chettinad gravy.', 189, 0, 'madurai-parotta'),
      d('Meals', 'Chennai', 'Banana Leaf Veg Meals', 'Rice, sambar, rasam, poriyal, kootu, appalam, curd and sweet payasam.', 149, 1, 'south-meals'),
      d('Beverages', 'Chennai', 'Degree Filter Coffee', 'Freshly brewed Kumbakonam-style decoction coffee with creamy froth.', 45, 1, 'filter-coffee'),
    ],
  },
  {
    id: 'rest-ch-4',
    name: 'Vaigai Night Parotta Club',
    citySet: 'chennai',
    region: 'Madurai',
    cuisines: ['Parotta & Gravies', 'Street Food & Tiffin'],
    priceRange: '₹79–₹220',
    rating: 4.6,
    reviewCount: 510,
    lat: 13.001,
    lng: 80.1975,
    prep: 14,
    veg: 0,
    dishes: [
      d('Madurai Specials', 'Madurai', 'Madurai Bun Parotta + Salna', 'Two thick flaky coin/bun parottas served with rich slow-simmered empty salna.', 99, 1, 'madurai-parotta', 1),
      d('Madurai Specials', 'Madurai', 'Madurai Kari Dosai (Mutton)', 'Signature thick triple-layer dosa topped with spiced egg and minced mutton.', 219, 0, 'kari-dosai', 1),
      d('Madurai Specials', 'Madurai', 'Madurai Special Jigarthanda', 'Authentic chilled almond gum, nannari syrup, basundi milk and ice cream.', 119, 1, 'jigarthanda', 1),
      d('Madurai Specials', 'Madurai', 'Chicken Kari Dosai', 'Soft thick dosa glazed with egg masala and peppery minced chicken.', 189, 0, 'kari-dosai'),
      d('Parotta Varieties', 'Nellai', 'Nellai Egg Kothu Parotta', 'Sizzling iron-tawa chopped parotta tossed with scrambled egg, onions & salna.', 139, 0, 'kothu-parotta', 1),
      d('Parotta Varieties', 'Nellai', 'Veg Kothu Parotta', 'Flaky parotta chopped with veggies, green chillies and spiced kurma.', 119, 1, 'kothu-parotta'),
      d('Dosas', 'Chennai', 'Ghee Roast Masala Dosa', 'Crisp golden crepe with spiced potato masala, sambar and 3 chutneys.', 115, 1, 'masala-dosa'),
      d('Desserts', 'Nellai', 'Mini Tirunelveli Halwa Bowl', 'Warm glossy wheat halwa studded with roasted golden cashews.', 79, 1, 'tirunelveli-halwa'),
    ],
  },
  {
    id: 'rest-ch-5',
    name: 'Thamirabarani Tiffin & Halwa',
    citySet: 'chennai',
    region: 'Nellai',
    cuisines: ['Street Food & Tiffin', 'Bakery & Desserts'],
    priceRange: '₹69–₹190',
    rating: 4.7,
    reviewCount: 244,
    lat: 12.9945,
    lng: 80.203,
    prep: 13,
    veg: 1,
    dishes: [
      d('Nellai Specials', 'Nellai', 'Tirunelveli Ghee Halwa (200g)', 'Slow-cooked glossy amber wheat halwa rich with pure ghee and cashews.', 139, 1, 'tirunelveli-halwa', 1),
      d('Nellai Specials', 'Nellai', 'Idiyappam with Nellai Sothi', 'Four lacy steamed string hoppers with mild golden coconut-moong sothi stew.', 119, 1, 'idiyappam-sothi', 1),
      d('Nellai Specials', 'Nellai', 'Nellai Veg Kothu Parotta', 'Hearty chopped parotta tossed in Tirunelveli veg kurma & roasted spices.', 125, 1, 'kothu-parotta', 1),
      d('Nellai Specials', 'Nellai', 'Coconut Milk Idiyappam', 'Soft string hoppers topped with sweetened cardamom coconut milk.', 99, 1, 'idiyappam-sothi'),
      d('Tiffin', 'Chennai', 'Steamed Idli Vada Plate', 'Two fluffy idlis, one crispy medu vada, hot sambar & coconut chutney.', 79, 1, 'idli-vada', 1),
      d('Tiffin', 'Chennai', 'Ghee Masala Dosa', 'Golden roasted dosa folded over spiced potato-onion masala.', 109, 1, 'masala-dosa'),
      d('Evening Snacks', 'Chennai', 'Marina Chana Sundal', 'Warm chickpea sundal tempered with mustard, coconut and curry leaves.', 59, 1, 'sundal-snack'),
      d('Beverages', 'Chennai', 'Brass Davara Filter Coffee', 'Classic Madras filter coffee brewed strong and frothy.', 45, 1, 'filter-coffee'),
    ],
  },
  {
    id: 'rest-ch-6',
    name: 'Mylai Morning Coffee House',
    citySet: 'chennai',
    region: 'Chennai',
    cuisines: ['Street Food & Tiffin', 'Cafe & Beverages'],
    priceRange: '₹45–₹165',
    rating: 4.8,
    reviewCount: 478,
    lat: 12.9975,
    lng: 80.199,
    prep: 10,
    veg: 1,
    dishes: [
      d('Chennai Classics', 'Chennai', 'Mini Tiffin (Idli + Vada + Dosa)', 'Student favourite platter with 1 idli, 1 vada, mini masala dosa & coffee.', 129, 1, 'idli-vada', 1),
      d('Chennai Classics', 'Chennai', 'South Indian Full Veg Meals', 'Homestyle rice, sambar, rasam, vatha kuzhambu, poriyal, appalam & curd.', 139, 1, 'south-meals', 1),
      d('Chennai Classics', 'Chennai', 'Madras Filter Coffee (2 Cups)', 'Insulated flask serving two authentic frothy brass-tumbler coffees.', 75, 1, 'filter-coffee', 1),
      d('Chennai Classics', 'Chennai', 'Beachside Chickpea Sundal', 'Freshly tempered chana sundal tossed with raw mango & grated coconut.', 55, 1, 'sundal-snack', 1),
      d('Dosas', 'Chennai', 'Crisp Ghee Roast Masala Dosa', 'Paper-thin ghee dosa with classic yellow potato masala and chutneys.', 110, 1, 'masala-dosa', 1),
      d('Dosas', 'Chettinad', 'Chettinad Kuzhi Paniyaram (6 pcs)', 'Crisp golden savoury paniyarams with fiery tomato-garlic chutney.', 89, 1, 'kuzhi-paniyaram'),
      d('Sweet Bites', 'Arcot / Ambur', 'Arcot Makkan Peda (2 pcs)', 'Soft syrupy sweet stuffed with cardamom nuts.', 85, 1, 'makkan-peda'),
      d('Cold Drinks', 'Madurai', 'Madurai Jigarthanda Mini', 'Cool almond-gum sweet milk drink with ice cream.', 95, 1, 'jigarthanda'),
    ],
  },
  {
    id: 'rest-ch-7',
    name: 'Copper Tandoor & Naan Co.',
    citySet: 'chennai',
    region: 'Multi-cuisine',
    cuisines: ['North Indian', 'Biryani'],
    priceRange: '₹120–₹290',
    rating: 4.5,
    reviewCount: 302,
    lat: 13.003,
    lng: 80.205,
    prep: 20,
    veg: 0,
    dishes: [
      d('North Indian Mains', 'Multi-cuisine', 'Butter Chicken & Garlic Naan', 'Creamy tomato-makhani chicken curry with 2 buttered garlic naans.', 249, 0, 'butter-chicken', 1),
      d('North Indian Mains', 'Multi-cuisine', 'Paneer Butter Masala Bowl', 'Rich cashew-tomato gravy with soft paneer cubes & 2 phulkas.', 199, 1, 'paneer-butter', 1),
      d('North Indian Mains', 'Multi-cuisine', 'Kadai Paneer & Jeera Rice', 'Bell-pepper spiced cottage cheese curry paired with fragrant rice.', 189, 1, 'paneer-butter'),
      d('Breads & Curries', 'Multi-cuisine', 'Smoky Chicken Tikka Masala', 'Charred boneless chicken simmered in spiced onion-tomato gravy.', 239, 0, 'butter-chicken'),
      d('Rice Bowls', 'Arcot / Ambur', 'Student Chicken Dum Biryani', 'Single-serve fragrant biryani bowl with raita and salna.', 189, 0, 'ambur-biryani'),
      d('Sides', 'Multi-cuisine', 'Tandoori Garlic Naan (2 pcs)', 'Blistered soft naans brushed with garlic herb butter.', 79, 1, 'garlic-naan'),
      d('Desserts', 'Multi-cuisine', 'Fudgy Choco Brownie', 'Warm rich dark chocolate square with ganache drizzle.', 89, 1, 'chocolate-brownie'),
      d('Drinks', 'Multi-cuisine', 'Iced Cafe Cold Coffee', 'Creamy blended iced coffee topped with cocoa dust.', 95, 1, 'cold-coffee'),
    ],
  },
  {
    id: 'rest-ch-8',
    name: 'WokStreet Express Noodles',
    citySet: 'chennai',
    region: 'Multi-cuisine',
    cuisines: ['Chinese & Noodles', 'Street Food & Tiffin'],
    priceRange: '₹99–₹240',
    rating: 4.4,
    reviewCount: 267,
    lat: 12.9905,
    lng: 80.193,
    prep: 15,
    veg: 0,
    dishes: [
      d('Wok Noodles', 'Multi-cuisine', 'Veg Hakka Noodles', 'Smoky wok-tossed noodles with crisp bell peppers, cabbage and soy garlic.', 139, 1, 'hakka-noodles', 1),
      d('Wok Noodles', 'Multi-cuisine', 'Schezwan Chicken Noodles', 'Spicy red-chilli tossed noodles loaded with tender chicken strips.', 179, 0, 'hakka-noodles', 1),
      d('Fried Rice', 'Multi-cuisine', 'Chicken Fried Rice & Manchurian', 'Classic street fried rice paired with 3 saucy Manchurian balls.', 189, 0, 'chicken-fried-rice', 1),
      d('Fried Rice', 'Multi-cuisine', 'Classic Veg Fried Rice', 'Fluffy jasmine rice tossed with carrots, beans, spring onions & pepper.', 129, 1, 'veg-fried-rice'),
      d('Starters', 'Multi-cuisine', 'Crispy Chilli Chicken Dry', 'Crunchy fried chicken tossed in glossy sweet-spicy garlic sauce.', 185, 0, 'chilli-chicken'),
      d('Starters', 'Multi-cuisine', 'Gobi Manchurian Gravy Bowl', 'Golden cauliflower florets coated in tangy Indo-Chinese glaze.', 145, 1, 'gobi-manchurian'),
      d('Combos', 'Multi-cuisine', 'Budget Noodles Mini Bowl', 'Student-sized veg hakka noodles with chilli vinegar dip.', 95, 1, 'hakka-noodles'),
      d('Beverages', 'Multi-cuisine', 'Iced Cold Coffee', 'Chilled frothy espresso milk shake in a sealed cup.', 99, 1, 'cold-coffee'),
    ],
  },
  {
    id: 'rest-ch-9',
    name: 'Corner Oven Bakery & Puffs',
    citySet: 'chennai',
    region: 'Multi-cuisine',
    cuisines: ['Bakery & Desserts', 'Cafe & Beverages'],
    priceRange: '₹49–₹180',
    rating: 4.7,
    reviewCount: 389,
    lat: 12.9985,
    lng: 80.1955,
    prep: 9,
    veg: 0,
    dishes: [
      d('Hot Bakery Puffs', 'Multi-cuisine', 'Classic Egg Puff (2 pcs)', 'Golden flaky bakery pastry stuffed with spiced half-boiled egg masala.', 79, 0, 'bakery-puffs', 1),
      d('Hot Bakery Puffs', 'Multi-cuisine', 'Crispy Veg Puff (2 pcs)', 'Buttery layered puff pastry packed with peppered potato-pea filling.', 65, 1, 'bakery-puffs', 1),
      d('Hot Bakery Puffs', 'Multi-cuisine', 'Chicken Pepper Puff (2 pcs)', 'Warm flaky puff with shredded Chettinad pepper chicken filling.', 95, 0, 'bakery-puffs'),
      d('Brownies & Cakes', 'Multi-cuisine', 'Warm Dark Choco Brownie', 'Crackled-top fudgy chocolate brownie served with drizzle sauce.', 89, 1, 'chocolate-brownie', 1),
      d('Brownies & Cakes', 'Multi-cuisine', 'Brownie + Cold Coffee Duo', 'Late-study treat pairing fudgy brownie and chilled iced coffee.', 169, 1, 'brownie-cold-coffee', 1),
      d('Cold Beverages', 'Multi-cuisine', 'Classic Thick Cold Coffee', 'Velvety blended cold coffee finished with cocoa powder.', 99, 1, 'cold-coffee', 1),
      d('Traditional Sweets', 'Nellai', 'Tirunelveli Halwa Pack (100g)', 'Fresh ghee-rich wheat halwa gift box.', 85, 1, 'tirunelveli-halwa'),
      d('Hot Beverages', 'Chennai', 'Filter Coffee Cup', 'Fresh Madras decoction filter coffee.', 45, 1, 'filter-coffee'),
    ],
  },
  {
    id: 'rest-ch-10',
    name: 'Filter & Froth Campus Cafe',
    citySet: 'chennai',
    region: 'Multi-cuisine',
    cuisines: ['Cafe & Beverages', 'Bakery & Desserts'],
    priceRange: '₹55–₹199',
    rating: 4.6,
    reviewCount: 215,
    lat: 12.9958,
    lng: 80.2005,
    prep: 10,
    veg: 1,
    dishes: [
      d('Signature Brews', 'Multi-cuisine', 'Creamy Iced Cold Coffee', 'Double-shot iced coffee blended silky smooth with chilled milk.', 95, 1, 'cold-coffee', 1),
      d('Signature Brews', 'Chennai', 'Brass Tumbler Filter Coffee', 'Authentic strong Chennai filter coffee served piping hot.', 49, 1, 'filter-coffee', 1),
      d('Cafe Snacks', 'Multi-cuisine', 'Cheese Veg Puff Duo', 'Crispy puff pastry filled with melted cheese and spiced corn.', 79, 1, 'bakery-puffs', 1),
      d('Cafe Snacks', 'Chennai', 'Spiced Evening Sundal Cup', 'Healthy protein-rich chickpea sundal with coconut garnish.', 59, 1, 'sundal-snack'),
      d('Sweet Treats', 'Multi-cuisine', 'Triple Fudge Brownie', 'Dense molten chocolate brownie square — hostel favorite.', 99, 1, 'chocolate-brownie', 1),
      d('Sweet Treats', 'Arcot / Ambur', 'Arcot Makkan Peda Box', 'Two rich dry-fruit stuffed syrupy pedas.', 89, 1, 'makkan-peda'),
      d('Special Drinks', 'Madurai', 'Cafe Jigarthanda Glass', 'Creamy chilled Madurai jigarthanda topped with vanilla scoop.', 129, 1, 'jigarthanda', 1),
      d('Quick Bites', 'Chennai', 'Mini Idli Sambar Dippers', 'Bite-sized soft idlis dunked in aromatic ghee sambar.', 85, 1, 'idli-vada'),
    ],
  },

  // ================= TRICHY SET (6) =================
  {
    id: 'rest-tr-1',
    name: 'Rockfort Seeraga Biryani',
    citySet: 'trichy',
    region: 'Arcot / Ambur',
    cuisines: ['Biryani', 'Parotta & Gravies'],
    priceRange: '₹110–₹280',
    rating: 4.7,
    reviewCount: 230,
    lat: 10.818,
    lng: 78.696,
    prep: 18,
    veg: 0,
    dishes: [
      d('Biryani', 'Arcot / Ambur', 'Ambur Style Chicken Biryani', 'Fragrant jeera samba chicken biryani with brinjal dalcha & raita.', 209, 0, 'ambur-biryani', 1),
      d('Biryani', 'Arcot / Ambur', 'Trichy Mutton Dum Biryani', 'Slow-cooked mutton biryani sealed with saffron aroma.', 279, 0, 'mutton-biryani', 1),
      d('Sides', 'Arcot / Ambur', 'Tangy Brinjal Dalcha', 'Classic lentil eggplant curry for biryani lovers.', 79, 1, 'brinjal-dalcha'),
      d('Starters', 'Chettinad', 'Pepper Chicken Roast', 'Bold black pepper dry fry with shallots.', 179, 0, 'pepper-chicken'),
      d('Sweets', 'Arcot / Ambur', 'Makkan Peda (2 pcs)', 'Soft syrupy Arcot sweet with pistachios.', 89, 1, 'makkan-peda'),
      d('Breads', 'Madurai', 'Parotta & Salna Plate', 'Two flaky parottas with hot salna.', 89, 1, 'madurai-parotta'),
      d('Combos', 'Arcot / Ambur', 'Egg Biryani Mini Box', 'Budget biryani rice with boiled egg and raita.', 129, 0, 'egg-biryani'),
      d('Drinks', 'Chennai', 'Madras Filter Coffee', 'Strong frothed filter coffee.', 45, 1, 'filter-coffee'),
    ],
  },
  {
    id: 'rest-tr-2',
    name: 'Cauvery Bank Tiffin Hall',
    citySet: 'trichy',
    region: 'Chennai',
    cuisines: ['Street Food & Tiffin', 'South Indian'],
    priceRange: '₹50–₹150',
    rating: 4.8,
    reviewCount: 312,
    lat: 10.822,
    lng: 78.689,
    prep: 11,
    veg: 1,
    dishes: [
      d('Tiffin', 'Chennai', 'Idli Vada Combo', '2 idlis + 1 crispy medu vada with sambar & chutneys.', 75, 1, 'idli-vada', 1),
      d('Tiffin', 'Chennai', 'Ghee Masala Dosa', 'Golden roast crepe with spiced potato masala.', 105, 1, 'masala-dosa', 1),
      d('Meals', 'Chennai', 'Traditional Banana Leaf Meals', 'Full South Indian veg lunch with payasam.', 135, 1, 'south-meals', 1),
      d('Snacks', 'Chennai', 'Hot Chickpea Sundal', 'Freshly tempered chana sundal.', 49, 1, 'sundal-snack'),
      d('Tiffin', 'Chettinad', 'Kuzhi Paniyaram (6 pcs)', 'Crisp savoury paniyarams with kara chutney.', 85, 1, 'kuzhi-paniyaram'),
      d('Specials', 'Nellai', 'Idiyappam & Sothi', 'Soft string hoppers with coconut sothi.', 109, 1, 'idiyappam-sothi'),
      d('Drinks', 'Chennai', 'Filter Coffee Tumbler', 'Authentic decoction coffee.', 40, 1, 'filter-coffee'),
      d('Sweets', 'Nellai', 'Tirunelveli Halwa Slice', 'Glossy ghee wheat halwa.', 79, 1, 'tirunelveli-halwa'),
    ],
  },
  {
    id: 'rest-tr-3',
    name: 'Srirangam Spice Chettinad',
    citySet: 'trichy',
    region: 'Chettinad',
    cuisines: ['South Indian', 'Parotta & Gravies'],
    priceRange: '₹95–₹275',
    rating: 4.6,
    reviewCount: 198,
    lat: 10.856,
    lng: 78.693,
    prep: 18,
    veg: 0,
    dishes: [
      d('Chettinad', 'Chettinad', 'Chicken Chettinad Curry', 'Rich roasted masala chicken curry.', 219, 0, 'chicken-chettinad', 1),
      d('Chettinad', 'Chettinad', 'Mutton Kuzhambu Claypot', 'Spicy bone-in Chettinad mutton gravy.', 269, 0, 'mutton-kuzhambu', 1),
      d('Starters', 'Chettinad', 'Black Pepper Chicken Fry', 'Crisp peppery chicken starter.', 189, 0, 'pepper-chicken'),
      d('Tiffin', 'Chettinad', 'Crispy Kuzhi Paniyaram', 'Golden fermented rice dumplings.', 89, 1, 'kuzhi-paniyaram'),
      d('Kongu', 'Kongu', 'Mutton Chukka Fry', 'Dry tossed shallot-pepper mutton.', 259, 0, 'mutton-chukka'),
      d('Kongu', 'Kongu', 'Kola Urundai (4 pcs)', 'Crisp spiced mutton balls.', 199, 0, 'kola-urundai'),
      d('Parotta', 'Madurai', 'Madurai Parotta + Salna', 'Flaky layered parottas with salna.', 95, 1, 'madurai-parotta'),
      d('Meals', 'Kongu', 'Arisi Paruppu Sadam', 'Comforting lentil rice with ghee.', 119, 1, 'arisi-paruppu'),
    ],
  },
  {
    id: 'rest-tr-4',
    name: 'Uraiyur Kothu & Jigarthanda',
    citySet: 'trichy',
    region: 'Madurai',
    cuisines: ['Parotta & Gravies', 'Street Food & Tiffin'],
    priceRange: '₹79–₹215',
    rating: 4.5,
    reviewCount: 254,
    lat: 10.828,
    lng: 78.678,
    prep: 14,
    veg: 0,
    dishes: [
      d('Madurai', 'Madurai', 'Madurai Bun Parotta Duo', 'Flaky thick parottas with salna.', 95, 1, 'madurai-parotta', 1),
      d('Madurai', 'Madurai', 'Classic Madurai Jigarthanda', 'Thick milk, almond gum & ice cream.', 115, 1, 'jigarthanda', 1),
      d('Madurai', 'Madurai', 'Mutton Kari Dosai', 'Triple-layer savoury minced mutton dosa.', 209, 0, 'kari-dosai', 1),
      d('Nellai', 'Nellai', 'Egg Kothu Parotta', 'Tawa-chopped spicy egg parotta.', 135, 0, 'kothu-parotta'),
      d('Nellai', 'Nellai', 'Nellai Veg Kothu Parotta', 'Spicy vegetable chopped parotta.', 115, 1, 'kothu-parotta'),
      d('Dosas', 'Chennai', 'Crisp Masala Dosa', 'Roasted dosa with potato filling.', 99, 1, 'masala-dosa'),
      d('Sweets', 'Nellai', 'Tirunelveli Wheat Halwa', 'Rich glossy ghee halwa.', 85, 1, 'tirunelveli-halwa'),
      d('Drinks', 'Chennai', 'Madras Filter Coffee', 'Hot frothed brass-davara coffee.', 45, 1, 'filter-coffee'),
    ],
  },
  {
    id: 'rest-tr-5',
    name: 'Thillai Multi-Cuisine Hub',
    citySet: 'trichy',
    region: 'Multi-cuisine',
    cuisines: ['North Indian', 'Chinese & Noodles'],
    priceRange: '₹115–₹260',
    rating: 4.4,
    reviewCount: 175,
    lat: 10.819,
    lng: 78.685,
    prep: 18,
    veg: 0,
    dishes: [
      d('North Indian', 'Multi-cuisine', 'Butter Chicken & Naan', 'Creamy butter chicken with 2 garlic naans.', 239, 0, 'butter-chicken', 1),
      d('North Indian', 'Multi-cuisine', 'Paneer Butter Masala', 'Silky cottage cheese curry with roti.', 189, 1, 'paneer-butter', 1),
      d('Chinese', 'Multi-cuisine', 'Veg Hakka Noodles', 'Smoky wok-tossed street noodles.', 129, 1, 'hakka-noodles', 1),
      d('Chinese', 'Multi-cuisine', 'Chicken Fried Rice', 'Savory chicken fried rice with Manchurian.', 179, 0, 'chicken-fried-rice'),
      d('Snacks', 'Multi-cuisine', 'Spicy Chilli Chicken', 'Crispy Indo-Chinese chicken starter.', 175, 0, 'chilli-chicken'),
      d('Desserts', 'Multi-cuisine', 'Choco Brownie Square', 'Warm fudgy brownie with ganache.', 85, 1, 'chocolate-brownie'),
      d('Drinks', 'Multi-cuisine', 'Iced Cold Coffee', 'Tall creamy cold coffee.', 89, 1, 'cold-coffee'),
      d('Snacks', 'Multi-cuisine', 'Crispy Veg Puffs (2 pcs)', 'Golden bakery puffs.', 65, 1, 'bakery-puffs'),
    ],
  },
  {
    id: 'rest-tr-6',
    name: 'BHEL Road Artisan Bakery',
    citySet: 'trichy',
    region: 'Multi-cuisine',
    cuisines: ['Bakery & Desserts', 'Cafe & Beverages'],
    priceRange: '₹49–₹169',
    rating: 4.7,
    reviewCount: 142,
    lat: 10.801,
    lng: 78.732,
    prep: 9,
    veg: 0,
    dishes: [
      d('Bakery', 'Multi-cuisine', 'Golden Egg Puff Duo', 'Warm flaky egg puffs from the oven.', 75, 0, 'bakery-puffs', 1),
      d('Bakery', 'Multi-cuisine', 'Classic Veg Puff Duo', 'Crisp savoury potato-pea puffs.', 59, 1, 'bakery-puffs', 1),
      d('Desserts', 'Multi-cuisine', 'Dark Chocolate Brownie', 'Dense crackled-top brownie square.', 85, 1, 'chocolate-brownie', 1),
      d('Cafe', 'Multi-cuisine', 'Velvet Cold Coffee', 'Chilled espresso milk blend.', 92, 1, 'cold-coffee', 1),
      d('Cafe', 'Chennai', 'Madras Filter Coffee', 'Strong frothed hot coffee.', 45, 1, 'filter-coffee'),
      d('Sweets', 'Nellai', 'Mini Halwa Cup', 'Tirunelveli ghee halwa.', 79, 1, 'tirunelveli-halwa'),
      d('Sweets', 'Arcot / Ambur', 'Arcot Makkan Peda', 'Stuffed dry-fruit peda duo.', 89, 1, 'makkan-peda'),
      d('Snacks', 'Chennai', 'Evening Chana Sundal', 'Tempered chickpea sundal.', 55, 1, 'sundal-snack'),
    ],
  },
];

export interface ComboSeed {
  id: string;
  restaurantId: string;
  region: RegionTag;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  tierCap: 99 | 149 | 199;
  isVeg: number;
  img: string;
  itemIndices: number[]; // indices inside that restaurant's dishes
}

export const COMBO_SEEDS: ComboSeed[] = [
  {
    id: 'combo-99-1',
    restaurantId: 'rest-ch-6',
    region: 'Chennai',
    title: 'Idli + Vada + Filter Coffee',
    description: 'Classic Chennai breakfast & evening box: fluffy idli, crispy vada & frothy coffee.',
    price: 89,
    originalPrice: 125,
    tierCap: 99,
    isVeg: 1,
    img: '/images/dishes/idli-vada.webp',
    itemIndices: [0, 2],
  },
  {
    id: 'combo-99-2',
    restaurantId: 'rest-ch-4',
    region: 'Madurai',
    title: 'Madurai Parotta + Salna Saver',
    description: 'Two flaky bun parottas with hot salna + chilled mini drink value pack.',
    price: 95,
    originalPrice: 130,
    tierCap: 99,
    isVeg: 1,
    img: '/images/dishes/madurai-parotta.webp',
    itemIndices: [0],
  },
  {
    id: 'combo-99-3',
    restaurantId: 'rest-ch-9',
    region: 'Multi-cuisine',
    title: 'Egg Puff Duo + Filter Coffee',
    description: 'Late-lab snack combo straight from the bakery oven.',
    price: 99,
    originalPrice: 124,
    tierCap: 99,
    isVeg: 0,
    img: '/images/dishes/bakery-puffs.webp',
    itemIndices: [0, 7],
  },
  {
    id: 'combo-149-1',
    restaurantId: 'rest-ch-6',
    region: 'Chennai',
    title: 'Full Veg Meals + Sundal',
    description: 'Traditional banana-leaf veg meals with spiced beachside sundal.',
    price: 145,
    originalPrice: 194,
    tierCap: 149,
    isVeg: 1,
    img: '/images/dishes/south-meals.webp',
    itemIndices: [1, 3],
  },
  {
    id: 'combo-149-2',
    restaurantId: 'rest-ch-5',
    region: 'Nellai',
    title: 'Idiyappam Sothi + Mini Halwa',
    description: 'Soft Nellai string hoppers with creamy sothi & sweet Tirunelveli halwa.',
    price: 149,
    originalPrice: 205,
    tierCap: 149,
    isVeg: 1,
    img: '/images/dishes/idiyappam-sothi.webp',
    itemIndices: [1, 0],
  },
  {
    id: 'combo-149-3',
    restaurantId: 'rest-ch-2',
    region: 'Kongu',
    title: 'Arisi Paruppu Sadam + Coffee',
    description: 'Hearty Kongu ghee rice-dal comfort bowl with hot Madras filter coffee.',
    price: 139,
    originalPrice: 175,
    tierCap: 149,
    isVeg: 1,
    img: '/images/dishes/arisi-paruppu.webp',
    itemIndices: [1, 6],
  },
  {
    id: 'combo-199-1',
    restaurantId: 'rest-ch-1',
    region: 'Arcot / Ambur',
    title: 'Ambur Chicken Biryani + Dalcha',
    description: 'Authentic Ambur star biryani served with brinjal dalcha & raita.',
    price: 199,
    originalPrice: 268,
    tierCap: 199,
    isVeg: 0,
    img: '/images/dishes/ambur-biryani.webp',
    itemIndices: [0, 4],
  },
  {
    id: 'combo-199-2',
    restaurantId: 'rest-ch-3',
    region: 'Chettinad',
    title: 'Parotta + Chicken Chettinad + Coffee',
    description: 'Two flaky parottas paired with spicy Chettinad curry & filter coffee.',
    price: 199,
    originalPrice: 254,
    tierCap: 199,
    isVeg: 0,
    img: '/images/dishes/chicken-chettinad.webp',
    itemIndices: [5, 7],
  },
  {
    id: 'combo-199-3',
    restaurantId: 'rest-ch-8',
    region: 'Multi-cuisine',
    title: 'Veg Hakka Noodles + Cold Coffee',
    description: 'Smoky wok-tossed noodles with chilled cafe cold coffee.',
    price: 189,
    originalPrice: 238,
    tierCap: 199,
    isVeg: 1,
    img: '/images/dishes/hakka-noodles.webp',
    itemIndices: [0, 7],
  },
];
