// The eight checks, each matched to a CONFIRMED Social Media Summit 2027 speaker (8–10 Jan, virtual;
// Mastery Management base appWFG9DBFoWF3jky › Speaker Engagements, Status=Confirmed) by their expertise.
// 2027 session titles aren't published yet, so we never name a talk. Clip URLs + good/bad criteria still to be rebuilt
// from the past Social Media Summit recordings (Jaideep's Airtable base appf3Molaaw26nIH8).
export type CheckId = "bio" | "name" | "link" | "highlights" | "grid" | "hooks" | "cta" | "proof";

export interface Check {
  id: CheckId;
  name: string;
  session: string;
  clipUrl: string | null; // 30–60s speaker clip, null until cut + contract-cleared
  speaker: string;
  cred: string; // credential exactly as the Summit page states it
  photo: string;
  good: string; // what good looks like (fed to the model)
  bad: string; // what bad looks like (fed to the model)
}

export const CHECKS: Check[] = [
  { id: "bio", name: "Your bio says who you help", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Vanessa Van Edwards", cred: "Bestselling author of Captivate · Founder of Science of People", photo: "/speakers/vanessa-van-edwards.jpg",
    good: "Names a specific person and the result they get, in plain words.", bad: "Lists titles, vague inspiration, or emojis with no clear who or what." },
  { id: "name", name: "Your name field is searchable", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Adley Kinsman", cred: "Digital content creator & viral marketing strategist", photo: "/speakers/adley-kinsman.jpg",
    good: "Name field holds a keyword people search for, e.g. 'Sarah | Money Coach'.", bad: "Only a personal name, or a repeat of the handle." },
  { id: "link", name: "Your link leads to one free offer", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Daniel Priestley", cred: "Entrepreneur & author of Key Person of Influence", photo: "/speakers/daniel-priestley.jpg",
    good: "One link to one free thing that captures an email.", bad: "No link, a homepage, or a link tree with many equal choices." },
  { id: "highlights", name: "Your highlights walk people to buy", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Daniel Priestley", cred: "Entrepreneur & author of Key Person of Influence", photo: "/speakers/daniel-priestley.jpg",
    good: "Highlights like Start here / Results / Work with me, in a buying order.", bad: "No highlights, or travel/random highlights with no path." },
  { id: "grid", name: "Your grid shows clear content themes", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Prince EA", cred: "Viral creator & international keynote speaker", photo: "/speakers/prince-ea.jpg",
    good: "2–4 recognisable themes a new visitor gets in 5 seconds.", bad: "Random mix with no visible theme tied to what they sell." },
  { id: "hooks", name: "Your first line stops the scroll", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Adley Kinsman", cred: "Digital content creator & viral marketing strategist", photo: "/speakers/adley-kinsman.jpg",
    good: "First caption line is a specific, curious or bold claim.", bad: "Starts with 'Happy Monday', hashtags, or a long warm-up." },
  { id: "cta", name: "Your posts ask for one clear action", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Jason Goldberg", cred: "Award-winning entrepreneur, keynote speaker & leadership coach", photo: "/speakers/jason-goldberg.jpg",
    good: "Each post ends with one action, e.g. 'DM me PLAN'.", bad: "No ask, or several asks at once." },
  { id: "proof", name: "You show proof that you get results", session: "Social Media Summit · 8–10 Jan · Virtual", clipUrl: null, speaker: "Vishen Lakhiani", cred: "Founder of Mindvalley", photo: "/speakers/vishen-lakhiani.jpg",
    good: "Client wins, numbers, screenshots, testimonials visible.", bad: "No sign anyone has got a result." },
];

export const CHECK_IDS = CHECKS.map((c) => c.id);
