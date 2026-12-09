// The eight checks. Session names + clip URLs are PLACEHOLDERS until they are rebuilt
// from the past Social Media Summit recordings (Jaideep's Airtable base appf3Molaaw26nIH8).
export type CheckId = "bio" | "name" | "link" | "highlights" | "grid" | "hooks" | "cta" | "proof";

export interface Check {
  id: CheckId;
  name: string;
  session: string;
  clipUrl: string | null; // 30–60s speaker clip, null until cut + contract-cleared
  good: string; // what good looks like (fed to the model)
  bad: string; // what bad looks like (fed to the model)
}

export const CHECKS: Check[] = [
  { id: "bio", name: "Your bio says who you help", session: "Positioning: your bio in one line", clipUrl: null,
    good: "Names a specific person and the result they get, in plain words.", bad: "Lists titles, vague inspiration, or emojis with no clear who or what." },
  { id: "name", name: "Your name field is searchable", session: "Get found in Instagram search", clipUrl: null,
    good: "Name field holds a keyword people search for, e.g. 'Sarah | Money Coach'.", bad: "Only a personal name, or a repeat of the handle." },
  { id: "link", name: "Your link leads to one free offer", session: "Lead magnets that fill your calendar", clipUrl: null,
    good: "One link to one free thing that captures an email.", bad: "No link, a homepage, or a link tree with many equal choices." },
  { id: "highlights", name: "Your highlights walk people to buy", session: "Turn highlights into a sales page", clipUrl: null,
    good: "Highlights like Start here / Results / Work with me, in a buying order.", bad: "No highlights, or travel/random highlights with no path." },
  { id: "grid", name: "Your grid shows clear content themes", session: "Content pillars that build trust", clipUrl: null,
    good: "2–4 recognisable themes a new visitor gets in 5 seconds.", bad: "Random mix with no visible theme tied to what they sell." },
  { id: "hooks", name: "Your first line stops the scroll", session: "Hooks: the first three seconds", clipUrl: null,
    good: "First caption line is a specific, curious or bold claim.", bad: "Starts with 'Happy Monday', hashtags, or a long warm-up." },
  { id: "cta", name: "Your posts ask for one clear action", session: "Calls to action that get DMs", clipUrl: null,
    good: "Each post ends with one action, e.g. 'DM me PLAN'.", bad: "No ask, or several asks at once." },
  { id: "proof", name: "You show proof that you get results", session: "Social proof without bragging", clipUrl: null,
    good: "Client wins, numbers, screenshots, testimonials visible.", bad: "No sign anyone has got a result." },
];

export const CHECK_IDS = CHECKS.map((c) => c.id);
