// The eight checks. Sessions = real talks from the Jan 2026 Summit agenda (mindvalley.com/summit/socialmedia);
// swap for the Jan 2027 lineup when confirmed. Clip URLs + good/bad criteria still to be rebuilt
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
  { id: "bio", name: "Your bio says who you help", session: "From Likes to Legacy: 9 Steps to Build an Iconic Personal Brand · Prince EA", clipUrl: null,
    good: "Names a specific person and the result they get, in plain words.", bad: "Lists titles, vague inspiration, or emojis with no clear who or what." },
  { id: "name", name: "Your name field is searchable", session: "The 5 Biggest Lies in Social Media · Brendan Kane", clipUrl: null,
    good: "Name field holds a keyword people search for, e.g. 'Sarah | Money Coach'.", bad: "Only a personal name, or a repeat of the handle." },
  { id: "link", name: "Your link leads to one free offer", session: "The Million Dollar Social Sales Funnel · Natalie Ellis", clipUrl: null,
    good: "One link to one free thing that captures an email.", bad: "No link, a homepage, or a link tree with many equal choices." },
  { id: "highlights", name: "Your highlights walk people to buy", session: "The Million Dollar Social Sales Funnel · Natalie Ellis", clipUrl: null,
    good: "Highlights like Start here / Results / Work with me, in a buying order.", bad: "No highlights, or travel/random highlights with no path." },
  { id: "grid", name: "Your grid shows clear content themes", session: "The Art of Magnetic Influence · Marie Forleo & Vishen", clipUrl: null,
    good: "2–4 recognisable themes a new visitor gets in 5 seconds.", bad: "Random mix with no visible theme tied to what they sell." },
  { id: "hooks", name: "Your first line stops the scroll", session: "Anyone Can Go Viral: The Proven 5-Step System · Brendan Kane", clipUrl: null,
    good: "First caption line is a specific, curious or bold claim.", bad: "Starts with 'Happy Monday', hashtags, or a long warm-up." },
  { id: "cta", name: "Your posts ask for one clear action", session: "How to Make $1,000,000 From Social Media and AI · John Lee", clipUrl: null,
    good: "Each post ends with one action, e.g. 'DM me PLAN'.", bad: "No ask, or several asks at once." },
  { id: "proof", name: "You show proof that you get results", session: "From Unseen to Unstoppable · Vishen", clipUrl: null,
    good: "Client wins, numbers, screenshots, testimonials visible.", bad: "No sign anyone has got a result." },
];

export const CHECK_IDS = CHECKS.map((c) => c.id);
