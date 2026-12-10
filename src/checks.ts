// The eight checks, each matched to a CONFIRMED Social Media Summit 2027 speaker (8–10 Jan, virtual;
// Mastery Management base appWFG9DBFoWF3jky › Speaker Engagements, Status=Confirmed) by their expertise.
// Sessions = CONFIRMED rows of the 2027 Summit Agenda (base appf3Molaaw26nIH8 › 🎪 Summit Agenda, Year=2027).
// Skip Host, Offer, VIP Q&A and Unconfirmed rows. Titles may still be tweaked by the team; re-sync before launch. Clip URLs + good/bad criteria still to be rebuilt
// from the past Social Media Summit recordings (Jaideep's Airtable base appf3Molaaw26nIH8).
export type CheckId = "bio" | "name" | "link" | "highlights" | "grid" | "hooks" | "cta" | "proof";

export interface Check {
  id: CheckId;
  name: string;
  session: string;
  clipUrl: string | null; // 30–60s speaker clip, null until cut + contract-cleared
  speaker: string;
  day: string; // e.g. "Day 3 · Sun 10 Jan"
  cred: string; // credential exactly as the Summit page states it
  photo: string;
  good: string; // what good looks like (fed to the model)
  bad: string; // what bad looks like (fed to the model)
}

export const CHECKS: Check[] = [
  { id: "bio", name: "Your bio says who you help", session: "Become the Go-To Expert: Turn Your Influence Into Clients Without Millions of Followers", clipUrl: null, speaker: "Daniel Priestley", cred: "Author of Key Person of Influence", photo: "/speakers/daniel-priestley.jpg", day: "Day 3 · Sun 10 Jan",
    good: "Names a specific person and the result they get, in plain words.", bad: "Lists titles, vague inspiration, or emojis with no clear who or what." },
  { id: "name", name: "Your name field is searchable", session: "The Future of Influence: How to Get Seen When Everyone Has AI", clipUrl: null, speaker: "Vishen Lakhiani", cred: "Founder of Mindvalley", photo: "/speakers/vishen-lakhiani.jpg", day: "Day 1 · Fri 8 Jan",
    good: "Name field holds a keyword people search for, e.g. 'Sarah | Money Coach'.", bad: "Only a personal name, or a repeat of the handle." },
  { id: "link", name: "Your link leads to one free offer", session: "Rent the Reach, Own the Audience: Turn Views Into a Business That's Yours", clipUrl: null, speaker: "Adley Kinsman", cred: "Viral marketing strategist", photo: "/speakers/adley-kinsman.jpg", day: "Day 3 · Sun 10 Jan",
    good: "One link to one free thing that captures an email.", bad: "No link, a homepage, or a link tree with many equal choices." },
  { id: "highlights", name: "Your highlights walk people to buy", session: "The AI Makeover: Watch Three Real Businesses Transform Their Social Media Live", clipUrl: null, speaker: "Vishen Lakhiani & Gareth Winter", cred: "Live hot seats", photo: "/speakers/gareth-winter.jpg", day: "Day 3 · Sun 10 Jan",
    good: "Highlights like Start here / Results / Work with me, in a buying order.", bad: "No highlights, or travel/random highlights with no path." },
  { id: "grid", name: "Your grid shows clear content themes", session: "Record Once, Post All Month: Turn One Video Into Weeks of Content With AI", clipUrl: null, speaker: "Gareth Winter", cred: "Live AI masterclass", photo: "/speakers/gareth-winter.jpg", day: "Day 2 · Sat 9 Jan",
    good: "2–4 recognisable themes a new visitor gets in 5 seconds.", bad: "Random mix with no visible theme tied to what they sell." },
  { id: "hooks", name: "Your first line stops the scroll", session: "The Billion View Formula: How Ordinary Videos Reach Millions", clipUrl: null, speaker: "Adley Kinsman", cred: "Viral marketing strategist", photo: "/speakers/adley-kinsman.jpg", day: "Day 2 · Sat 9 Jan",
    good: "First caption line is a specific, curious or bold claim.", bad: "Starts with 'Happy Monday', hashtags, or a long warm-up." },
  { id: "cta", name: "Your posts ask for one clear action", session: "Your Business, Amplified: An AI Social Media Team That Works Around the Clock", clipUrl: null, speaker: "Vishen Lakhiani", cred: "Founder of Mindvalley", photo: "/speakers/vishen-lakhiani.jpg", day: "Day 3 · Sun 10 Jan",
    good: "Each post ends with one action, e.g. 'DM me PLAN'.", bad: "No ask, or several asks at once." },
  { id: "proof", name: "You show proof that you get results", session: "Captivate in Seconds: How to Be Confident and Magnetic on Camera", clipUrl: null, speaker: "Vanessa Van Edwards", cred: "Author of Captivate", photo: "/speakers/vanessa-van-edwards.jpg", day: "Day 1 · Fri 8 Jan",
    good: "Client wins, numbers, screenshots, testimonials visible.", bad: "No sign anyone has got a result." },
];

export const CHECK_IDS = CHECKS.map((c) => c.id);
