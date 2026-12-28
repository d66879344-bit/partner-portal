// Academy (video lessons). The table is created on first use, and the
// built-in lessons are added to it once, so there is nothing to run in D1 by hand.
//
// A lesson's video is either a file that ships with the site (video_url, for
// example /assets/academy/video-1.mp4) or a file uploaded to R2 from the
// Academy admin page (video_key). video_key wins when both are set.

export const DEFAULT_LESSONS = [
  {
    slug: "register-documents", section: "Getting started", order: 10,
    title: "Register and upload documents",
    description: "Create your account, open the Company tab and upload the documents we need.",
    steps: [
      "Open the registration page and enter your company name, email, phone number and a password.",
      "Choose your country, your city and the airports you serve, then press Create account.",
      "Press Go to sign in, sign in and open the Company tab.",
      "Click a document box, choose the file on your computer and the document is uploaded. Click the box again to replace it.",
      "Watch the status next to each document. When our team approves it, the status turns green.",
      "You can use the dashboard while we check, but orders start only after our team activates your account."
    ],
    video: "video-1.mp4", poster: "video-1.jpg", duration: 54
  },
  {
    slug: "drivers-vehicles", section: "Getting started", order: 20,
    title: "Add drivers and vehicles",
    description: "Add your vehicles and drivers in the Fleet tab and keep their documents up to date.",
    steps: [
      "Open the Fleet tab. You see two lists: vehicles and drivers.",
      "To add a vehicle, press the plus card. Enter the plate number and the make, press Create vehicle, then upload a photo and the vehicle documents.",
      "To add a driver, press the plus card in the drivers list. Enter the full name, phone number and language, press Create driver, then upload the driver's documents.",
      "Pending means we are checking the documents. Approved means everything is fine.",
      "If a document is rejected, read the note, upload a new file and we will check it again.",
      "Keep the cards up to date when a driver or a vehicle changes."
    ],
    video: "video-2.mp4", poster: "video-2.jpg", duration: 53
  },
  {
    slug: "price-list", section: "Getting started", order: 30,
    title: "Upload your price list",
    description: "Upload your prices once so we can offer you the right orders. Replace the file any time.",
    steps: [
      "If you have no price list yet, press Upload price list in the yellow message above your orders, or open the Price list tab.",
      "Click the upload area and choose your file: PDF, Excel, Word, or a JPG or PNG photo, up to 20 MB.",
      "When the upload is finished you see the file name, the date and a green label: On file.",
      "When prices change, press Replace file and upload the new version. The old file is replaced."
    ],
    video: "video-4.mp4", poster: "video-4.jpg", duration: 48
  },
  {
    slug: "working-agreement", section: "Getting started", order: 40,
    title: "Confirm the working agreement",
    description: "Read and confirm your working agreement in the Contract tab. It takes about two minutes.",
    steps: [
      "When the agreement is ready you see a message at the top of your dashboard.",
      "Open the Contract tab and press Read and confirm.",
      "Read the full text to the end. The Confirm button becomes active at the bottom.",
      "Press Confirm. Your confirmation is saved with the date, the time and the exact text you accepted.",
      "You can open the agreement again at any time in the Contract tab."
    ],
    video: "video-3.mp4", poster: "video-3.jpg", duration: 42
  },
  {
    slug: "trial-period", section: "Getting started", order: 50,
    title: "Trial period",
    description: "How the first 30 days work, what changes during the trial and what changes when it ends.",
    steps: [
      "The trial starts automatically when you complete your first order and lasts 30 days.",
      "Open the Account tab to see the Trial period card with the day, a progress bar and the dates.",
      "During the trial you cannot decline an order. Press Need a change instead.",
      "In the window choose Price and enter the price you can accept, or choose Clarify details and write your question. Press Send to dispatcher.",
      "Also write to us in the WhatsApp chat so we can answer faster.",
      "The Ride Pool is locked during the trial. When the trial ends, Decline, the Ride Pool and invoices become available."
    ],
    video: "video-9.mp4", poster: "video-9.jpg", duration: 109
  },
  {
    slug: "accept-complete-order", section: "Working with orders", order: 60,
    title: "Accept and complete an order",
    description: "Accept an order, assign a vehicle and driver, and update the trip status step by step.",
    steps: [
      "Open the Your Orders tab. New orders are in the first list.",
      "Click an order to see the route, the flight number and the Trip timing box.",
      "Press Accept if you can do the order.",
      "In the Vehicle and driver box choose the vehicle and the driver and press Save, before the pick-up time.",
      "Press Driver link and send the link to your driver.",
      "On the day use the big button: On the way, Arrived at pickup, Passenger on board, Dropped off.",
      "A finished order is counted as completed and appears in the Completed list and in Finance."
    ],
    video: "video-5.mp4", poster: "video-5.jpg", duration: 108
  },
  {
    slug: "driver-link", section: "Working with orders", order: 70,
    title: "Send a trip to your driver (Driver link)",
    description: "Share one link with your driver. No account, no password and no app needed.",
    steps: [
      "Open your accepted order and choose the vehicle and driver, then press Save.",
      "Press Driver link. The link is copied. If it is not, a box with the link appears: tap, hold and copy it.",
      "Send the link to your driver in WhatsApp or any messenger.",
      "The driver sees the route, time, passenger name and phone, but not the price or your other orders.",
      "The driver presses the big button for each step of the trip. You see the same status in your order.",
      "The link works only while the order is in progress. After that the driver sees: Link not available."
    ],
    video: "video-11.mp4", poster: "video-11.jpg", duration: 147
  },
  {
    slug: "special-ride", section: "Working with orders", order: 80,
    title: "Special ride",
    description: "Orders with a special request: choose the vehicle and the driver before you accept.",
    steps: [
      "A special ride has an orange Special ride label in your orders list.",
      "Press Choose driver and vehicle to open the order.",
      "Read the banner and the Special request line. It tells you what the customer wants.",
      "Choose both the vehicle and the driver. Accept works only when both are chosen.",
      "If your Fleet is empty, press Open Fleet, add a vehicle and a driver, then come back.",
      "After you accept you can change the vehicle or driver, but you cannot remove them."
    ],
    video: "video-10.mp4", poster: "video-10.jpg", duration: 91
  },
  {
    slug: "today-ride-pool", section: "Working with orders", order: 90,
    title: "Today tab and Ride Pool",
    description: "See your trips for today and learn what the Ride Pool shows.",
    steps: [
      "Open the Today tab every morning. It shows only today's trips, sorted by pick-up time.",
      "Open a trip from the list to assign the driver or update the status.",
      "The Ride Pool is a live feed of ride requests in your area. The number on the tab shows how many rides are available.",
      "During the 30-day trial the Ride Pool is locked. It opens when the trial ends."
    ],
    video: "video-6.mp4", poster: "video-6.jpg", duration: 60
  },
  {
    slug: "no-show-cancellations", section: "Working with orders", order: 100,
    title: "Passenger no-show and cancellations",
    description: "What to do when the passenger does not come, how to send the proof, and how cancellations work.",
    steps: [
      "Be on time. Press On the way when you start and Arrived at pickup when you arrive.",
      "Wait for the free waiting time written in your agreement. Call the passenger at least three times and write a message.",
      "Collect proof: a photo of your name sign with date and time, and screenshots of calls and messages with the phone number visible.",
      "After Arrived at pickup, press More and then Report customer no-show.",
      "Fill in the steps (arrive on time, waiting, chat logs, call logs, meet and greet, other): upload a photo or write a note, then press Submit.",
      "Press Send no-show report to admin. A confirmed no-show is counted as completed.",
      "If an order is cancelled less than 12 hours before pick-up it is marked Late cancellation, counted as completed and included in your invoice."
    ],
    video: "video-7.mp4", poster: "video-7.jpg", duration: 162
  },
  {
    slug: "invoices-payment", section: "Money", order: 110,
    title: "Invoices and payment details",
    description: "Save your payment details and create your invoice when the trial has ended.",
    steps: [
      "Open the Account tab, scroll to Payment details and enter the holder name, bank, account number or IBAN, SWIFT and currency. Press Save.",
      "Open the Finance tab to see your completed trips and earnings.",
      "The invoice is available when your trial period ends.",
      "Press Generate Invoice. Check the period, the bank details and the orders.",
      "Press Print or Download PDF if you need a copy."
    ],
    video: "video-8.mp4", poster: "video-8.jpg", duration: 51
  }
];

let ready = false;

export async function ensureAcademy(env) {
  if (ready) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS academy_lessons (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       slug TEXT NOT NULL UNIQUE,
       section TEXT NOT NULL DEFAULT '',
       title TEXT NOT NULL,
       description TEXT NOT NULL DEFAULT '',
       steps TEXT NOT NULL DEFAULT '',
       sort_order INTEGER NOT NULL DEFAULT 0,
       video_url TEXT,
       video_key TEXT,
       poster_url TEXT,
       poster_key TEXT,
       duration_sec INTEGER NOT NULL DEFAULT 0,
       published INTEGER NOT NULL DEFAULT 0,
       touched INTEGER NOT NULL DEFAULT 0,
       updated_at TEXT NOT NULL DEFAULT (datetime('now'))
     )`
  ).run();

  const rows = await env.DB.prepare("SELECT slug, touched, video_url, video_key FROM academy_lessons").all();
  const have = {};
  (rows.results || []).forEach((r) => { have[r.slug] = r; });

  for (const l of DEFAULT_LESSONS) {
    const vUrl = l.video ? "/assets/academy/" + l.video : null;
    const pUrl = l.poster ? "/assets/academy/" + l.poster : null;
    const row = have[l.slug];
    if (!row) {
      await env.DB.prepare(
        `INSERT INTO academy_lessons (slug, section, title, description, steps, sort_order, video_url, poster_url, duration_sec, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(l.slug, l.section, l.title, l.description, l.steps.join("\n"), l.order, vUrl, pUrl, l.duration || 0, vUrl ? 1 : 0).run();
    } else if (!row.touched && vUrl && !row.video_url && !row.video_key) {
      // A newer release of the site brings the video for a lesson that had none yet.
      await env.DB.prepare(
        "UPDATE academy_lessons SET video_url = ?, poster_url = ?, duration_sec = ?, published = 1 WHERE slug = ?"
      ).bind(vUrl, pUrl, l.duration || 0, l.slug).run();
    }
  }
  ready = true;
}

export function lessonView(r, origin) {
  return {
    id: r.id,
    slug: r.slug,
    section: r.section,
    title: r.title,
    description: r.description,
    steps: String(r.steps || "").split("\n").map((s) => s.trim()).filter(Boolean),
    videoUrl: r.video_key ? "/api/academy/video?id=" + r.id + "&v=" + encodeURIComponent(r.video_key) : (r.video_url || ""),
    posterUrl: r.poster_key ? "/api/academy/video?id=" + r.id + "&kind=poster&v=" + encodeURIComponent(r.poster_key) : (r.poster_url || ""),
    duration: r.duration_sec || 0,
  };
}
