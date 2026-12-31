// The customer pays the delivery charge for a prize. Claims from the form pay it
// online (SSLCommerz) at submit; older claims are paid to the courier as COD.
// Prize delivery has its own fixed charges, separate from the website's.
const DELIVERY_AREAS = ["inside", "outside"];
const DELIVERY_CHARGES = { inside: 100, outside: 150 };
const DHAKA_DISTRICT = "Dhaka";

// Same 64 districts as the storefront checkout (English names, as saved on the claim).
const DISTRICTS = [
  "Bagerhat", "Bandarban", "Barguna", "Barishal", "Bhola", "Bogura", "Brahmanbaria", "Chandpur",
  "Chapai Nawabganj", "Chattogram", "Chuadanga", "Cox's Bazar", "Cumilla", "Dhaka", "Dinajpur",
  "Faridpur", "Feni", "Gaibandha", "Gazipur", "Gopalganj", "Habiganj", "Jamalpur", "Jashore",
  "Jhalokati", "Jhenaidah", "Joypurhat", "Khagrachhari", "Khulna", "Kishoreganj", "Kurigram",
  "Kushtia", "Lakshmipur", "Lalmonirhat", "Madaripur", "Magura", "Manikganj", "Meherpur",
  "Moulvibazar", "Munshiganj", "Mymensingh", "Naogaon", "Narail", "Narayanganj", "Narsingdi",
  "Natore", "Netrokona", "Nilphamari", "Noakhali", "Pabna", "Panchagarh", "Patuakhali", "Pirojpur",
  "Rajbari", "Rajshahi", "Rangamati", "Rangpur", "Satkhira", "Shariatpur", "Sherpur", "Sirajganj",
  "Sunamganj", "Sylhet", "Tangail", "Thakurgaon",
];

const isDistrict = (value) => DISTRICTS.includes(value);

// Dhaka district pays the inside charge, every other district the outside charge.
const areaForDistrict = (district) => (district === DHAKA_DISTRICT ? "inside" : "outside");
const deliveryChargeForDistrict = (district) => DELIVERY_CHARGES[areaForDistrict(district)];

// Claims made before the district field have only a free-text address, so Dhaka
// anywhere in it counts as inside Dhaka. An admin can override a wrong guess per
// card (deliveryArea).
const DHAKA_PATTERN = /dhaka|ঢাকা/i;
const detectArea = (address) => (DHAKA_PATTERN.test(String(address || "")) ? "inside" : "outside");

const effectiveArea = (card) => {
  if (DELIVERY_AREAS.includes(card.deliveryArea)) return card.deliveryArea;
  if (card.district) return areaForDistrict(card.district);
  return detectArea(card.address);
};

// Async so callers don't change if the charges move to settings later.
const getDeliveryCharges = async () => ({ ...DELIVERY_CHARGES });

// codAmount stores the delivery charge (including legacy sent cards).
// courierCodAmount separately stores the total sent to the courier.
// A card whose delivery charge was paid online has nothing left to collect for it.
const chargeFor = (card, charges) => {
  if (card.paymentStatus === "paid") return 0;
  return card.codAmount != null ? Number(card.codAmount) : charges[effectiveArea(card)];
};

module.exports = {
  DELIVERY_AREAS, DISTRICTS, DHAKA_DISTRICT, isDistrict, deliveryChargeForDistrict,
  effectiveArea, getDeliveryCharges, chargeFor,
};
