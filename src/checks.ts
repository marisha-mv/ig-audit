// The eight checks. Sessions = real talks from the Jan 2026 Summit agenda (mindvalley.com/summit/socialmedia);
// swap for the Jan 2027 lineup when confirmed. Clip URLs + good/bad criteria still to be rebuilt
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
  { id: "bio", name: "Your bio says who you help", session: "From Likes to Legacy: 9 Steps to Build an Iconic Personal Brand · Prince EA", clipUrl: null, speaker: "Prince EA", cred: "Viral creator & international keynote speaker", photo: "https://storyblok-cdn.mindvalley.com/f/60579/416x416/53b06a7ef1/agenda_prince-ea.webp",
    good: "Names a specific person and the result they get, in plain words.", bad: "Lists titles, vague inspiration, or emojis with no clear who or what." },
  { id: "name", name: "Your name field is searchable", session: "The 5 Biggest Lies in Social Media · Brendan Kane", clipUrl: null, speaker: "Brendan Kane", cred: "Author of Hook Point", photo: "https://storyblok-cdn.mindvalley.com/f/60579/416x416/9acff36b3e/agenda_brendan-kane.webp",
    good: "Name field holds a keyword people search for, e.g. 'Sarah | Money Coach'.", bad: "Only a personal name, or a repeat of the handle." },
  { id: "link", name: "Your link leads to one free offer", session: "The Million Dollar Social Sales Funnel · Natalie Ellis", clipUrl: null, speaker: "Natalie Ellis", cred: "Founder of BossBabe · $100M+ combined creator revenue with John Lee", photo: "https://storyblok-cdn.mindvalley.com/f/60579/416x416/437245cad5/agenda_natalie-ellis.webp",
    good: "One link to one free thing that captures an email.", bad: "No link, a homepage, or a link tree with many equal choices." },
  { id: "highlights", name: "Your highlights walk people to buy", session: "The Million Dollar Social Sales Funnel · Natalie Ellis", clipUrl: null, speaker: "Natalie Ellis", cred: "Founder of BossBabe · $100M+ combined creator revenue with John Lee", photo: "https://storyblok-cdn.mindvalley.com/f/60579/416x416/437245cad5/agenda_natalie-ellis.webp",
    good: "Highlights like Start here / Results / Work with me, in a buying order.", bad: "No highlights, or travel/random highlights with no path." },
  { id: "grid", name: "Your grid shows clear content themes", session: "The Art of Magnetic Influence · Marie Forleo & Vishen", clipUrl: null, speaker: "Marie Forleo", cred: "Author of the #1 NYT bestseller Everything is Figureoutable", photo: "https://storyblok-cdn.mindvalley.com/f/60579/416x416/fe535f0536/agenda_marie-forleo.webp",
    good: "2–4 recognisable themes a new visitor gets in 5 seconds.", bad: "Random mix with no visible theme tied to what they sell." },
  { id: "hooks", name: "Your first line stops the scroll", session: "Anyone Can Go Viral: The Proven 5-Step System · Brendan Kane", clipUrl: null, speaker: "Brendan Kane", cred: "Author of Hook Point", photo: "https://storyblok-cdn.mindvalley.com/f/60579/416x416/9acff36b3e/agenda_brendan-kane.webp",
    good: "First caption line is a specific, curious or bold claim.", bad: "Starts with 'Happy Monday', hashtags, or a long warm-up." },
  { id: "cta", name: "Your posts ask for one clear action", session: "How to Make $1,000,000 From Social Media and AI · John Lee", clipUrl: null, speaker: "John Lee", cred: "Entrepreneur & author · $100M+ combined creator revenue with Natalie Ellis", photo: "https://storyblok-cdn.mindvalley.com/f/60579/416x416/f7190db80e/agenda_john-lee.webp",
    good: "Each post ends with one action, e.g. 'DM me PLAN'.", bad: "No ask, or several asks at once." },
  { id: "proof", name: "You show proof that you get results", session: "From Unseen to Unstoppable · Vishen", clipUrl: null, speaker: "Vishen", cred: "Founder of Mindvalley", photo: "https://storyblok-cdn.mindvalley.com/f/60579/212x212/ebad46a333/sc_agendaspeaker_vishen.jpg",
    good: "Client wins, numbers, screenshots, testimonials visible.", bad: "No sign anyone has got a result." },
];

export const CHECK_IDS = CHECKS.map((c) => c.id);
