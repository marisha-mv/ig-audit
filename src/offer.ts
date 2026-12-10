// The one paid offer: The 7-Figure Creator (John Lee), $99 lifetime for a real 48h window per person,
// then the normal $299. Testimonials are real students from mindvalley.com/stories/creator
// (name + photo + quote from the same card only; never edit the quotes).
const IMG = "https://storage.googleapis.com/mv-stories/thumbs/w1200/";

export const TESTIMONIALS = [
  { quote: "I knew nothing about business but just managed to make my first £100K", name: "Elham Payhoon", role: "Business Owner", photo: IMG + "d342e06c1e32de0fcc26ab6ca1627bd0.webp" },
  { quote: "We've already secured six good clients by using the strategies that John's teaching us", name: "Emma", role: "Co-founder · Cyprus", photo: IMG + "20a4d2a2da4b09a8bb42cbfb7d9ba51f.webp" },
  { quote: "I launched a challenge and within just a few days, over 200 people had subscribed!", name: "Monica Ducu", role: "Transformation Coach · Sibiu, Romania", photo: IMG + "4309f54a6c7eca4b82c47922e4bf9e15.webp" },
  { quote: "I learned how to turn content and engagement into actual revenue without millions of followers", name: "Quinn St Juste", role: "Journalist · Castries, Saint Lucia", photo: IMG + "21807899f298f5f409c8d68288e305d1.webp" },
];

const HOURS = Number(process.env.OFFER_HOURS || 48);

// Returns null until the $99 checkout link exists (OFFER_URL_99), so nothing half-built ever shows.
export function offerFor(createdAtMs: number | null | undefined) {
  const discounted = process.env.OFFER_URL_99, full = process.env.OFFER_URL_FULL;
  if (!discounted || !createdAtMs) return null;
  const deadline = createdAtMs + HOURS * 3.6e6;
  const active = Date.now() < deadline;
  if (!active && !full) return null;
  return {
    product: "The 7-Figure Creator",
    teacher: "John Lee",
    price: active ? 99 : 299,
    fullPrice: 299,
    lifetime: true,
    active,
    deadline,
    url: active ? discounted : full,
    testimonials: TESTIMONIALS,
  };
}
