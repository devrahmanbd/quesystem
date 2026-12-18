export type DeepDiveBlock = { heading: string; paragraphs: string[]; bullets?: string[] };
export type UseCase = { tag: string; title: string; body: string; outcome?: string };
export type Faq = { q: string; a: string };
export type Stat = { value: string; label: string; note?: string };
export type CompareRow = { need: string; legacy: string; que: string };

export type MarketingPage = {
  slug: string;
  /** Page family, used by MarketingPageView for breadcrumb and personality accents. */
  kind?: "platform" | "solution";
  eyebrow: string;
  title: string;
  lede: string;
  description: string;
  /** The day-before-QUE problem narrative, rendered as the "Problem" section. */
  problem?: string;
  /** A human, outcome-oriented line rendered as the personality accent band. */
  humanMoment?: string;
  sections: { heading: string; body: string }[];
  features: { t: string; d: string }[];
  metrics?: { label: string; value: string }[];
  cta?: { title: string; body: string; href: string; label: string };
  deepDive?: DeepDiveBlock[];
  useCases?: UseCase[];
  quote?: { text: string; attribution: string };
  faqs?: Faq[];
  stats?: Stat[];
  compare?: CompareRow[];
  /** Per-page hero visual. Rule: each page carries its own meaningful visual, never a reused hero. */
  heroVisual?: { src: string; alt: string };
};

// ============================================================================
// PLATFORM PAGES
// Current-release rule: copy below describes only what QUE ships today.
// Online payments, deposits, SMS/WhatsApp and video meeting links are
// named as unavailable where a reader would otherwise assume them.
// ============================================================================

export const platformPages: Record<string, MarketingPage> = {
  "booking-engine": {
    slug: "booking-engine",
    kind: "platform",
    eyebrow: "Booking engine",
    title: "A booking engine built for real schedules",
    lede: "Set up your services, staff and availability, publish your booking page, and manage pending, confirmed, changed and cancelled bookings in one workspace.",
    description:
      "Online booking for service businesses, with services, durations, prices, staff availability, email confirmation and reminders, and a waitlist for released slots.",
    sections: [
      {
        heading: "Services with durations and prices",
        body: "Each service carries its own duration and price, so customers see what they are booking and how long it takes before they choose a time.",
      },
      {
        heading: "Staff availability",
        body: "Working hours are set per staff member and per branch. Customers only see times when the staff member they chose is available.",
      },
      {
        heading: "Buffers between appointments",
        body: "Buffer time before and after a service can be set per service, so cleaning and changeover time is protected in the schedule.",
      },
      {
        heading: "Pending and confirmed bookings",
        body: "New bookings can sit as pending until your team confirms them. Customers are told by email when a booking is confirmed, changed or cancelled.",
      },
      {
        heading: "Waitlist for released slots",
        body: "When a booking is cancelled, the slot is released and can be offered to customers on the waitlist instead of staying empty.",
      },
      {
        heading: "Customer records",
        body: "Bookings are kept against customer records, so your team can see a customer's booking history when they book again.",
      },
    ],
    deepDive: [
      {
        heading: "How a booking moves through QUE",
        paragraphs: [
          "A customer chooses a service, a staff member and an available time on your booking page. The booking arrives in your workspace, where your team can confirm it or leave it pending while you check the day.",
          "Once confirmed, the customer receives an email confirmation, and a reminder by email before the appointment. If the time changes or the booking is cancelled, the customer is told by email and the schedule updates straight away.",
          "If a confirmed booking is cancelled, the time is released. You can offer that slot to the waitlist, which gives customers who wanted the time a chance to take it.",
        ],
        bullets: [
          "Services with durations and prices",
          "Availability per staff member and branch",
          "Email confirmation and reminders",
          "Waitlist offer when a slot is released",
        ],
      },
      {
        heading: "Availability your team controls",
        paragraphs: [
          "Availability comes from the working hours you set for each staff member at each branch, together with the duration and buffer time of the service being booked. A longer service needs a longer gap, and the booking page only offers times that fit.",
          "Google Calendar and Outlook sync are available, so busy time on those calendars can block availability in QUE. CalDAV sync is in beta.",
        ],
      },
      {
        heading: "What the current release does not do",
        paragraphs: [
          "QUE does not take deposits or online payments in the current release, and it does not send SMS or WhatsApp messages. Confirmation and reminders are by email.",
          "If you need to take a deposit today, you take it through your existing arrangements and use QUE for the booking, the schedule and the customer record.",
        ],
      },
    ],
    features: [
      { t: "Services and prices", d: "Durations and prices set per service." },
      { t: "Staff availability", d: "Working hours per staff member and branch." },
      { t: "Buffers", d: "Time before and after each service, set per service." },
      { t: "Pending bookings", d: "Review new bookings before you confirm them." },
      { t: "Email confirmation", d: "Customers are confirmed and reminded by email." },
      { t: "Waitlist", d: "Released slots can be offered to the waitlist." },
      { t: "Customer records", d: "Booking history kept against each customer." },
      { t: "Calendar sync", d: "Google Calendar and Outlook sync, with CalDAV in beta." },
    ],
    metrics: [
      { label: "Confirmation", value: "By email" },
      { label: "Reminders", value: "By email" },
      { label: "Cancelled slots", value: "Offered to the waitlist" },
      { label: "Calendar sync", value: "Google and Outlook" },
    ],
    stats: [
      {
        value: "Pending",
        label: "Booking states",
        note: "Pending, confirmed, changed and cancelled bookings are shown as they are.",
      },
      {
        value: "Released",
        label: "Cancelled slots",
        note: "A cancelled slot is released and can be offered to the waitlist.",
      },
      {
        value: "By email",
        label: "Customer messages",
        note: "Confirmation and reminders are sent by email in the current release.",
      },
      {
        value: "Per staff",
        label: "Availability",
        note: "Working hours are set for each staff member and branch.",
      },
    ],
    useCases: [
      {
        tag: "Salon",
        title: "Different services, different lengths",
        body: "A cut, a colour and a consultation each have their own duration and price, and the booking page only offers times that fit the service chosen.",
        outcome:
          "Customers book the right length of appointment, and staff see the service and price on the booking.",
      },
      {
        tag: "Clinic",
        title: "Confirm before the day fills",
        body: "New bookings arrive as pending, so the front desk can check the schedule before confirming.",
        outcome:
          "The team confirms bookings in order, and customers get an email once confirmed.",
      },
      {
        tag: "Studio",
        title: "Filling a cancelled slot",
        body: "A regular cancels a popular evening time, and the slot is released.",
        outcome:
          "The slot is offered to the waitlist instead of staying empty.",
      },
      {
        tag: "Barbershop",
        title: "Staff working different hours",
        body: "Each barber has their own working hours, and customers choose who they book with.",
        outcome:
          "Customers only see times when their chosen barber is working.",
      },
      {
        tag: "Wellness",
        title: "Reminders before appointments",
        body: "Customers receive an email reminder before their appointment.",
        outcome:
          "Fewer customers forget, and changes are handled before the day starts.",
      },
      {
        tag: "Two branches",
        title: "Staff across branches",
        body: "A staff member works at one branch on some days and another branch on others.",
        outcome:
          "Availability follows the branch and the staff member, so customers book the right place.",
      },
    ],
    compare: [
      {
        need: "Cancelled slots",
        legacy: "Staff phone around to fill the gap",
        que: "The slot is released and offered to the waitlist",
      },
      {
        need: "Confirmation",
        legacy: "Manual messages from the front desk",
        que: "Email confirmation when the booking is confirmed",
      },
      {
        need: "Reminders",
        legacy: "Depends on who remembers",
        que: "Email reminders before the appointment",
      },
      {
        need: "Availability",
        legacy: "A paper diary or a shared spreadsheet",
        que: "Working hours per staff member and branch",
      },
      {
        need: "Customer history",
        legacy: "Scattered across messages and notes",
        que: "Kept on the customer record",
      },
      {
        need: "Booking page",
        legacy: "Phone calls and messages only",
        que: "A branded booking page customers can use themselves",
      },
    ],
    faqs: [
      {
        q: "Can customers book online themselves?",
        a: "Yes. You publish a branded booking page where customers choose a service, a staff member and an available time.",
      },
      {
        q: "Do bookings need approval first?",
        a: "They can. New bookings can sit as pending until your team confirms them, and the customer is told by email once confirmed.",
      },
      {
        q: "How are customers reminded?",
        a: "By email. Confirmation and reminders are sent by email in the current release.",
      },
      {
        q: "Can QUE take a deposit when a customer books?",
        a: "Not in the current release. QUE does not take deposits, card payments or other online payments yet. The price can be shown on the booking page, and you take payment through your existing arrangements.",
      },
      {
        q: "Does QUE send SMS or WhatsApp reminders?",
        a: "Not in the current release. Confirmation and reminders are sent by email. SMS, WhatsApp, Telegram and Discord messages are not available yet.",
      },
      {
        q: "What happens when a booking is cancelled?",
        a: "The slot is released, the customer is told by email, and you can offer the time to customers on the waitlist.",
      },
      {
        q: "Does QUE sync with Google Calendar or Outlook?",
        a: "Yes. Google Calendar and Outlook sync are available, and CalDAV sync is in beta.",
      },
      {
        q: "Can staff work at more than one branch?",
        a: "Yes. Branches, managers and staff are part of the workspace, and availability is set per staff member and branch.",
      },
    ],
  },

  payments: {
    slug: "payments",
    kind: "platform",
    eyebrow: "Prices and payment",
    title: "Prices on the booking page, payment your way",
    lede: "Show the price of each service when customers book. Online payments and deposits are not part of the current release, so you keep taking payment the way you do today.",
    description:
      "Service prices on your QUE booking page. Online payments, deposits, invoicing, gift cards and memberships billing are not available in the current release.",
    sections: [
      {
        heading: "Prices customers can see",
        body: "Each service has a price and a duration. Customers see both on the booking page before they choose a time, so there is no surprise at the desk.",
      },
      {
        heading: "Payment stays with you",
        body: "QUE does not take the customer's payment in the current release. You take payment at the appointment, or through your existing arrangements, as you do today.",
      },
      {
        heading: "No commission on your bookings",
        body: "QUE is a flat monthly subscription. QUE does not take a commission on bookings from your own customers.",
      },
      {
        heading: "Booking value is not revenue",
        body: "A booking shows the price of the service booked. Because QUE does not process the payment, QUE does not present booking value as money received.",
      },
      {
        heading: "What is not available yet",
        body: "Deposits, card on file, online checkout, invoicing, gift cards and memberships billing are not available in the current release.",
      },
      {
        heading: "A clear record of each booking",
        body: "Each booking keeps the service, price, staff member, branch and customer together, so your team can see what was booked and what it costs.",
      },
    ],
    deepDive: [
      {
        heading: "How payment works today",
        paragraphs: [
          "You set the price for each service in QUE, and that price is shown on your booking page. The customer books and confirms by email, and payment happens outside QUE, at the appointment or through whatever arrangement you already use.",
          "This keeps the current release focused on the booking itself: services, staff availability, confirmation, reminders, changes, cancellations and the waitlist.",
        ],
        bullets: [
          "Service prices shown at booking time",
          "Payment taken through your existing arrangements",
          "Flat monthly subscription",
          "No commission on your own customers",
        ],
      },
      {
        heading: "Why we say this plainly",
        paragraphs: [
          "Many booking tools advertise deposits and checkout as if they are included. In QUE's current release they are not, and this page will not pretend otherwise.",
          "If taking a deposit at booking time is essential for your business today, QUE is not ready for that part of your workflow yet. If your priority is a filled, well-run calendar, the booking workflow is ready to use.",
        ],
      },
      {
        heading: "What to check before you sign up",
        paragraphs: [
          "Check that email confirmation and reminders are enough for your customers today, and that taking payment your current way works alongside online booking.",
          "Current plan prices are listed on the pricing page. Your subscription price does not change because a customer booked with you.",
        ],
      },
    ],
    features: [
      { t: "Service prices", d: "A price and duration on every service." },
      { t: "Prices at booking time", d: "Customers see the price before they book." },
      { t: "Flat subscription", d: "One monthly rate for the workspace." },
      { t: "No booking commission", d: "No cut taken from your own customers." },
      { t: "Booking records", d: "Service, price, staff and branch on each booking." },
      { t: "Email confirmation", d: "Confirmation and reminders by email." },
      { t: "Waitlist", d: "Released slots offered to the waitlist." },
      { t: "Customer records", d: "Booking history kept per customer." },
    ],
    metrics: [
      { label: "Online payments", value: "Not in current release" },
      { label: "Deposits", value: "Not in current release" },
      { label: "Subscription", value: "Flat monthly rate" },
      { label: "Commission", value: "None on your bookings" },
    ],
    stats: [
      {
        value: "Shown",
        label: "Service prices",
        note: "The price is shown on the booking page before the customer books.",
      },
      {
        value: "Yours",
        label: "Taking payment",
        note: "Payment stays with your existing arrangements in the current release.",
      },
      {
        value: "Flat",
        label: "Subscription",
        note: "A predictable monthly rate, listed on the pricing page.",
      },
      {
        value: "None",
        label: "Booking commission",
        note: "QUE takes no commission on bookings from your own customers.",
      },
    ],
    useCases: [
      {
        tag: "Salon",
        title: "Price shown before booking",
        body: "A customer choosing between services sees the duration and price of each one on the booking page.",
        outcome:
          "Customers arrive knowing what the service costs, and pay at the salon as usual.",
      },
      {
        tag: "Clinic",
        title: "Booking first, payment at visit",
        body: "Patients book and confirm by email, then pay at the clinic through its existing arrangements.",
        outcome:
          "The schedule and the customer record are in QUE, and payment is unchanged.",
      },
      {
        tag: "Studio",
        title: "No commission on regulars",
        body: "Regular customers book their usual sessions online.",
        outcome:
          "The studio pays its flat subscription and keeps the full amount customers pay.",
      },
      {
        tag: "Barbershop",
        title: "Clear prices, fewer questions",
        body: "Each service lists its price, so customers do not need to call to ask.",
        outcome:
          "The front desk spends less time answering price questions.",
      },
      {
        tag: "Wellness",
        title: "Changed bookings, clear price",
        body: "When a booking is changed to a different service, the booking shows the new service and its price.",
        outcome:
          "Staff and customer see the same price before the appointment.",
      },
      {
        tag: "Two branches",
        title: "Prices per branch",
        body: "Branches can run their own services and prices in one workspace.",
        outcome:
          "Customers see the price for the branch they are booking.",
      },
    ],
    compare: [
      {
        need: "Service prices",
        legacy: "Quoted over the phone",
        que: "Shown on the booking page",
      },
      {
        need: "Taking payment",
        legacy: "Your existing arrangements",
        que: "Still your existing arrangements, stated plainly",
      },
      {
        need: "Deposits",
        legacy: "Taken manually, if at all",
        que: "Not available in the current release",
      },
      {
        need: "Subscription",
        legacy: "Per-booking fees on some tools",
        que: "Flat monthly subscription, no booking commission",
      },
      {
        need: "Booking record",
        legacy: "Price kept in a separate note",
        que: "Service and price kept on the booking",
      },
      {
        need: "Cancelled slots",
        legacy: "Staff phone around",
        que: "Released and offered to the waitlist",
      },
    ],
    faqs: [
      {
        q: "Can QUE take deposits or online payments?",
        a: "Not in the current release. QUE does not take deposits, card payments or other online payments yet. The price can be shown on the booking page, and you take payment through your existing arrangements.",
      },
      {
        q: "Can customers pay by card, PayPal, Apple Pay or Google Pay in QUE?",
        a: "No. QUE does not process customer payments in the current release, so no card, wallet or PayPal checkout is offered at booking time.",
      },
      {
        q: "Does QUE send invoices?",
        a: "No. Invoicing is not available in the current release. You invoice through your existing arrangements if you need to.",
      },
      {
        q: "Can I sell gift cards or memberships through QUE?",
        a: "No. Gift cards and memberships billing are not available in the current release.",
      },
      {
        q: "Does QUE take commission on bookings?",
        a: "No. QUE is a flat monthly subscription, with no commission on bookings from your own customers. Current plan prices are on the pricing page.",
      },
      {
        q: "Can customers see prices before they book?",
        a: "Yes. Each service has a duration and a price, and both are shown on your booking page.",
      },
      {
        q: "What happens to the price if a booking changes?",
        a: "The booking shows the service that is booked and its price, so your team and the customer see the same details after a change.",
      },
      {
        q: "Should I wait if I need deposits?",
        a: "If a deposit at booking time is essential today, yes. QUE's current release covers booking, confirmation, reminders and waitlist recovery, and does not take payments.",
      },
    ],
  },

  analytics: {
    slug: "analytics",
    kind: "platform",
    eyebrow: "Booking numbers",
    title: "Booking numbers for owners",
    lede: "See how many bookings you have, what is pending, what was cancelled and where open capacity sits, without turning booking value into invented revenue.",
    description:
      "Booking counts and schedule views for owners and managers. QUE does not process payments in the current release, so it does not report revenue it has not received.",
    sections: [
      {
        heading: "Today at a glance",
        body: "The workspace opens on the day: appointments, bookings awaiting confirmation, and open capacity that could still be filled.",
      },
      {
        heading: "Booking counts",
        body: "Count bookings by day, service, staff member and branch, so you can see where demand is going.",
      },
      {
        heading: "Pending work",
        body: "Bookings waiting for confirmation are visible as pending work, not hidden inside a general total.",
      },
      {
        heading: "Cancellations and the waitlist",
        body: "Cancelled bookings release their slot, and you can see whether that time was offered to the waitlist.",
      },
      {
        heading: "No invented revenue",
        body: "QUE does not take customer payments in the current release, so booking value is never presented as revenue received.",
      },
      {
        heading: "Roles see what they should",
        body: "Owners see the whole business. Managers and staff see the branches, schedules and customers their role allows.",
      },
    ],
    deepDive: [
      {
        heading: "Numbers that come from real bookings",
        paragraphs: [
          "The numbers in QUE come from bookings that exist: pending, confirmed, changed and cancelled. A cancelled booking is counted as cancelled, and a released slot is shown as open capacity until it is filled.",
          "Because QUE does not process payments in the current release, there is no revenue figure to show. Presenting the value of bookings as money received would be misleading, so QUE does not do it.",
        ],
        bullets: [
          "Booking counts by service, staff and branch",
          "Pending confirmations shown as work to do",
          "Cancellations and released slots visible",
          "No revenue figure without a payment behind it",
        ],
      },
      {
        heading: "Running the day",
        paragraphs: [
          "For most owners the useful question is simple: what is happening today, what needs attention, and where is capacity being lost. The workspace is organised around those questions rather than around charts.",
          "Managers work within the branches they are assigned to, and staff work from their own schedule and assigned appointments.",
        ],
      },
      {
        heading: "What is not included",
        paragraphs: [
          "QUE does not offer advertising attribution, conversion reporting or data warehouse exports in the current release, and this page does not claim them.",
          "If you need those today, keep your existing tools for that work and use QUE for the booking operation itself.",
        ],
      },
    ],
    features: [
      { t: "Today view", d: "Appointments and pending work for the day." },
      { t: "Booking counts", d: "By service, staff member and branch." },
      { t: "Pending queue", d: "Bookings awaiting confirmation, in one place." },
      { t: "Open capacity", d: "Released slots that can still be filled." },
      { t: "Waitlist offers", d: "See released slots offered to the waitlist." },
      { t: "Customer records", d: "Booking history per customer." },
      { t: "Role-based views", d: "Owner, manager and staff see different scopes." },
      { t: "Branch views", d: "Each branch's day in one workspace." },
    ],
    metrics: [
      { label: "Revenue reporting", value: "Not claimed" },
      { label: "Booking counts", value: "By service and staff" },
      { label: "Pending bookings", value: "Shown as work to do" },
      { label: "Open capacity", value: "Released slots visible" },
    ],
    stats: [
      {
        value: "Today",
        label: "The day's schedule",
        note: "Appointments, pending confirmations and open capacity together.",
      },
      {
        value: "Counted",
        label: "Bookings",
        note: "Counts come from real pending, confirmed, changed and cancelled bookings.",
      },
      {
        value: "Visible",
        label: "Cancellations",
        note: "A cancelled slot is released and can be offered to the waitlist.",
      },
      {
        value: "Not shown",
        label: "Revenue",
        note: "No revenue figure is presented without a payment behind it.",
      },
    ],
    useCases: [
      {
        tag: "Owner",
        title: "The morning check",
        body: "The owner opens the workspace and sees today's appointments, bookings awaiting confirmation and open slots.",
        outcome:
          "Decisions for the day start from the actual schedule.",
      },
      {
        tag: "Manager",
        title: "A branch that needs attention",
        body: "A manager responsible for one branch checks its pending bookings and open capacity.",
        outcome:
          "Pending work is cleared before it becomes a problem.",
      },
      {
        tag: "Salon",
        title: "Which services get booked",
        body: "Booking counts by service show which services customers actually choose.",
        outcome:
          "Opening hours and staffing can follow real demand.",
      },
      {
        tag: "Clinic",
        title: "Cancellations this week",
        body: "Cancelled bookings and released slots are visible together.",
        outcome:
          "Released time can be offered to the waitlist.",
      },
      {
        tag: "Studio",
        title: "Busy and quiet times",
        body: "Bookings by staff member and time of day show where the schedule is full and where it is not.",
        outcome:
          "Quiet times can be promoted through your usual channels.",
      },
      {
        tag: "Staff member",
        title: "My day",
        body: "A staff member sees their own appointments and assigned customers.",
        outcome:
          "Staff start the day knowing who is coming in.",
      },
    ],
    compare: [
      {
        need: "Today's schedule",
        legacy: "Rebuilt from messages each morning",
        que: "Appointments and pending work in one view",
      },
      {
        need: "Pending bookings",
        legacy: "Easy to miss in an inbox",
        que: "Shown as a queue to clear",
      },
      {
        need: "Cancelled slots",
        legacy: "Noticed too late",
        que: "Released and offered to the waitlist",
      },
      {
        need: "Revenue",
        legacy: "Booking value presented as income",
        que: "Not reported without a payment behind it",
      },
      {
        need: "Branch comparison",
        legacy: "Separate spreadsheets",
        que: "Booking counts per branch in one workspace",
      },
      {
        need: "Staff view",
        legacy: "Everyone sees everything",
        que: "Staff see their schedule and assigned customers",
      },
    ],
    faqs: [
      {
        q: "Does QUE report revenue?",
        a: "No. QUE does not process customer payments in the current release, so it does not present booking value as revenue received.",
      },
      {
        q: "What numbers can I see?",
        a: "Booking counts and schedule views: today's appointments, pending confirmations, cancellations, released slots and bookings by service, staff member and branch.",
      },
      {
        q: "Can I see bookings by branch?",
        a: "Yes. Branches are part of the workspace, and owners can look across branches while managers work within their assigned scope.",
      },
      {
        q: "Does QUE track advertising conversion?",
        a: "No. Advertising attribution and conversion reporting are not part of the current release.",
      },
      {
        q: "Can I export data to a warehouse?",
        a: "Warehouse exports are not part of the current release, and QUE does not claim them.",
      },
      {
        q: "Who can see customer information?",
        a: "Access follows roles. Staff can see identifiable customer information for customers of appointments assigned to them, and owners and managers see the scope their role allows.",
      },
      {
        q: "Are pending bookings counted as confirmed?",
        a: "No. Pending, confirmed, changed and cancelled bookings are shown as the states they are in.",
      },
      {
        q: "What happens to a cancelled slot in the numbers?",
        a: "It is shown as released capacity, and it can be offered to the waitlist. If a waitlist customer takes it, it becomes a booking again.",
      },
    ],
  },

  integrations: {
    slug: "integrations",
    kind: "platform",
    eyebrow: "Integrations",
    title: "Calendar sync and email",
    lede: "Google Calendar and Outlook sync are available, CalDAV sync is in beta, and customers are confirmed and reminded by email. Other channels are not part of the current release.",
    description:
      "QUE integrations in the current release: Google Calendar and Outlook sync, CalDAV in beta, and email confirmation and reminders. SMS, WhatsApp and video meeting links are not available yet.",
    sections: [
      {
        heading: "Google Calendar sync",
        body: "Connect Google Calendar so busy time there can block availability in QUE.",
      },
      {
        heading: "Outlook sync",
        body: "Connect Microsoft Outlook on the same basis, so staff are not offered times they cannot work.",
      },
      {
        heading: "CalDAV in beta",
        body: "CalDAV calendar sync is available in beta. Treat it as beta software and check your calendar after connecting it.",
      },
      {
        heading: "Email confirmation and reminders",
        body: "Customers receive confirmation when a booking is confirmed, a reminder before the appointment, and an email if the booking changes or is cancelled.",
      },
      {
        heading: "Your branded booking page",
        body: "Publish a booking page built with the page builder. A custom domain is available on plans that include it.",
      },
      {
        heading: "What is not connected yet",
        body: "SMS, WhatsApp, Telegram and Discord messages, online payments, and Zoom, Google Meet or Microsoft Teams links are not available in the current release.",
      },
    ],
    deepDive: [
      {
        heading: "How calendar sync helps",
        paragraphs: [
          "Staff often keep commitments outside the booking system. When Google Calendar or Outlook is connected, busy time on that calendar can block availability in QUE, which reduces the chance of a customer booking a time the staff member cannot work.",
          "Availability still starts with what you set in QUE: services, durations, buffers and working hours per staff member and branch.",
        ],
        bullets: [
          "Google Calendar sync",
          "Outlook sync",
          "CalDAV sync in beta",
          "Email confirmation, reminders and change notices",
        ],
      },
      {
        heading: "Email is the customer channel today",
        paragraphs: [
          "In the current release, customers hear from QUE by email: confirmation, reminder, and notice of a change or cancellation. That is the whole list, and it is stated here so you can judge whether it fits your customers.",
          "SMS, WhatsApp, Telegram and Discord are not available yet. If your customers rely on those channels today, plan for email or keep your existing reminder process alongside QUE.",
        ],
      },
      {
        heading: "No meeting links are created",
        paragraphs: [
          "QUE does not create Zoom, Google Meet or Microsoft Teams links in the current release. For an appointment held online, send the meeting link through your usual channel and keep the booking itself in QUE.",
          "QUE also does not take online payments in the current release, so there is no payment provider to connect today.",
        ],
      },
    ],
    features: [
      { t: "Google Calendar", d: "Sync busy time into availability." },
      { t: "Outlook", d: "Sync busy time into availability." },
      { t: "CalDAV (beta)", d: "Calendar sync in beta." },
      { t: "Email confirmation", d: "Sent when a booking is confirmed." },
      { t: "Email reminders", d: "Sent before the appointment." },
      { t: "Change notices", d: "Customers told by email about changes." },
      { t: "Page builder", d: "Build your branded booking page." },
      { t: "Custom domain", d: "Available on plans that include it." },
    ],
    metrics: [
      { label: "Calendar sync", value: "Google and Outlook" },
      { label: "CalDAV", value: "Beta" },
      { label: "Customer messages", value: "Email" },
      { label: "SMS and WhatsApp", value: "Not in current release" },
    ],
    stats: [
      {
        value: "Available",
        label: "Google Calendar sync",
        note: "Busy time can block availability in QUE.",
      },
      {
        value: "Available",
        label: "Outlook sync",
        note: "Busy time can block availability in QUE.",
      },
      {
        value: "Beta",
        label: "CalDAV sync",
        note: "Available in beta, and labelled as beta.",
      },
      {
        value: "Email",
        label: "Customer channel",
        note: "Confirmation, reminders and change notices by email.",
      },
    ],
    useCases: [
      {
        tag: "Coach",
        title: "Personal calendar stays respected",
        body: "A coach connects Google Calendar, so existing commitments block booking availability.",
        outcome:
          "Customers are only offered times the coach can actually work.",
      },
      {
        tag: "Clinic",
        title: "Outlook across the team",
        body: "Providers connect Outlook, and busy time blocks availability in QUE.",
        outcome:
          "The front desk stops offering times providers cannot take.",
      },
      {
        tag: "Salon",
        title: "Email reminders",
        body: "Customers get an email confirmation and a reminder before their appointment.",
        outcome:
          "Changes and cancellations are communicated by email as well.",
      },
      {
        tag: "Studio",
        title: "Booking page on the website",
        body: "The studio publishes its branded booking page and links to it from its website.",
        outcome:
          "Customers book themselves instead of messaging the studio.",
      },
      {
        tag: "Wellness",
        title: "Online appointments, honestly",
        body: "A practitioner holds some appointments online and sends the meeting link separately.",
        outcome:
          "The booking, reminder and record are in QUE, and no meeting link is promised.",
      },
      {
        tag: "Two branches",
        title: "One workspace, both branches",
        body: "Both branches run services, staff and availability in one workspace.",
        outcome:
          "Customers book the branch they want, and managers see their scope.",
      },
    ],
    compare: [
      {
        need: "Calendar sync",
        legacy: "Staff update two diaries by hand",
        que: "Google Calendar and Outlook sync, CalDAV in beta",
      },
      {
        need: "Confirmation",
        legacy: "Manual messages",
        que: "Email confirmation when confirmed",
      },
      {
        need: "Reminders",
        legacy: "Depends on the front desk",
        que: "Email reminders before the appointment",
      },
      {
        need: "SMS and WhatsApp",
        legacy: "Assumed to be included",
        que: "Not available in the current release",
      },
      {
        need: "Video meeting links",
        legacy: "Assumed to be created for you",
        que: "Not created in the current release",
      },
      {
        need: "Booking page",
        legacy: "A generic platform link",
        que: "Branded page, custom domain by plan",
      },
    ],
    faqs: [
      {
        q: "Which calendars does QUE sync with?",
        a: "Google Calendar and Outlook sync are available. CalDAV sync is in beta.",
      },
      {
        q: "Does QUE send SMS or WhatsApp reminders?",
        a: "Not in the current release. Confirmation and reminders are sent by email. SMS, WhatsApp, Telegram and Discord messages are not available yet.",
      },
      {
        q: "Does QUE create Zoom, Google Meet or Teams links?",
        a: "Not in the current release. QUE does not create Zoom, Google Meet or Microsoft Teams links. If an appointment is held online, you send the meeting link through your usual channel.",
      },
      {
        q: "Can I connect a payment provider?",
        a: "No. Online payments and deposits are not available in the current release, so there is no payment provider to connect today.",
      },
      {
        q: "How do customers hear about changes?",
        a: "By email. Confirmation, reminders, and notices of changes or cancellations are sent by email.",
      },
      {
        q: "Can the booking page use my own domain?",
        a: "A custom domain is available on plans that include it. The booking page itself is built with the page builder and carries your brand.",
      },
      {
        q: "Does QUE connect to my CRM?",
        a: "CRM integrations are not part of the current release, and QUE does not claim them.",
      },
      {
        q: "What should I check before signing up?",
        a: "Check that Google Calendar or Outlook sync, or CalDAV in beta, covers your calendars, and that email is an acceptable channel for your customers today.",
      },
    ],
  },

};

// ============================================================================
// SOLUTIONS PAGES
// ============================================================================

export const solutionPages: Record<string, MarketingPage> = {
  "clinics-medspas": {
    slug: "clinics-medspas",
    kind: "solution",
    eyebrow: "Clinics and medspas",
    title: "Booking for clinics and medspas",
    lede: "Services with durations and prices, provider availability, email confirmation and reminders, and a waitlist for released slots. Deposits and SMS reminders are not part of the current release.",
    problem:
      "A clinic day is a chain of small failures: the phone rings while a provider is mid-treatment, a cancellation opens a gap nobody fills, and the front desk reconstructs context from messages and notes. Patients feel it as waiting. Your team feels it as extra work.",
    humanMoment:
      "The patient arrives and the appointment is already in order: the service, the provider, the time and the booking history are on the record. Nobody has to reconstruct the day from an inbox.",
    heroVisual: {
      src: "/marketing/que-sol-clinics.png",
      alt: "Illustrative clinic schedule with practitioner rows and treatment-room availability.",
    },
    description:
      "Online booking for clinics, medspas and aesthetic practices, with provider availability, email confirmation and reminders, and waitlist recovery for cancelled slots.",
    sections: [
      {
        heading: "Provider availability",
        body: "Working hours are set per provider and per branch, so patients only see times when their provider is available.",
      },
      {
        heading: "Services with time built in",
        body: "Each treatment carries its duration, price and buffer time, so cleaning and changeover are protected between patients.",
      },
      {
        heading: "Confirm before you commit the room",
        body: "New bookings can sit as pending until the front desk confirms them. The patient is told by email once confirmed.",
      },
      {
        heading: "Email reminders",
        body: "Patients receive an email confirmation and a reminder before the appointment, and an email if the booking changes or is cancelled.",
      },
      {
        heading: "Fill cancelled slots",
        body: "When a patient cancels, the slot is released and can be offered to the waitlist instead of staying empty.",
      },
      {
        heading: "Patient booking history",
        body: "Bookings are kept against customer records, so the team can see previous appointments when a patient books again.",
      },
    ],
    deepDive: [
      {
        heading: "Running the clinic day",
        paragraphs: [
          "Patients choose a service, a provider and an available time on your branded booking page. The booking arrives in the workspace as pending or confirmed, depending on how you run your clinic.",
          "Staff work from their own schedules and assigned appointments. Managers coordinate the branch. Owners see the whole business. Access follows the role, not just which buttons are shown.",
        ],
        bullets: [
          "Availability per provider and branch",
          "Buffers for cleaning and changeover",
          "Pending bookings the front desk can review",
          "Email confirmation and reminders",
        ],
      },
      {
        heading: "Cancellations without the phone tree",
        paragraphs: [
          "Cancellations happen in every clinic. In QUE, a cancelled booking releases its slot, the patient is told by email, and the time can be offered to patients on the waitlist.",
          "That does not remove every gap, but it gives the front desk a direct way to offer open capacity to people who already wanted it.",
        ],
      },
      {
        heading: "What QUE does not do for clinics today",
        paragraphs: [
          "QUE does not take deposits or hold cards in the current release, and it does not send SMS or WhatsApp reminders. Confirmation and reminders are by email.",
          "QUE also does not create video meeting links for telehealth appointments. If you hold an appointment online, send the link through your usual channel.",
        ],
      },
    ],
    features: [
      { t: "Provider schedules", d: "Working hours per provider and branch." },
      { t: "Treatment durations", d: "Duration, price and buffers per service." },
      { t: "Pending bookings", d: "Front desk reviews before confirming." },
      { t: "Email reminders", d: "Confirmation and reminders by email." },
      { t: "Waitlist", d: "Released slots offered to the waitlist." },
      { t: "Customer records", d: "Booking history per patient." },
      { t: "Calendar sync", d: "Google Calendar and Outlook, CalDAV in beta." },
      { t: "Roles", d: "Owner, manager and staff scopes." },
    ],
    metrics: [
      { label: "Confirmation", value: "By email" },
      { label: "Deposits", value: "Not in current release" },
      { label: "Cancelled slots", value: "Offered to the waitlist" },
      { label: "Calendar sync", value: "Google and Outlook" },
    ],
    stats: [
      {
        value: "Pending",
        label: "New bookings",
        note: "Bookings can wait for front-desk confirmation.",
      },
      {
        value: "Released",
        label: "Cancelled slots",
        note: "Open time can be offered to the waitlist.",
      },
      {
        value: "By email",
        label: "Patient messages",
        note: "Confirmation, reminders and change notices by email.",
      },
      {
        value: "Per provider",
        label: "Availability",
        note: "Working hours set for each provider and branch.",
      },
    ],
    useCases: [
      {
        tag: "Aesthetics",
        title: "Treatments of different lengths",
        body: "A short review and a longer treatment each carry their own duration and buffer time.",
        outcome:
          "Patients book the right length of appointment, and changeover time is protected.",
      },
      {
        tag: "Dermatology",
        title: "A cancellation on a full day",
        body: "A patient cancels a sought-after morning slot, and the time is released.",
        outcome:
          "The slot is offered to the waitlist instead of staying empty.",
      },
      {
        tag: "Wellness clinic",
        title: "Confirming new patients",
        body: "New bookings arrive as pending, so the front desk can check the day before confirming.",
        outcome:
          "Patients get an email confirmation once the booking is accepted.",
      },
      {
        tag: "Group practice",
        title: "Several providers, one workspace",
        body: "Providers work different hours across branches, each with their own availability.",
        outcome:
          "Patients book the provider and branch they want.",
      },
      {
        tag: "Medspa",
        title: "Reminders before appointments",
        body: "Patients receive an email reminder before their treatment.",
        outcome:
          "Changes are handled before the day starts, not at the desk.",
      },
      {
        tag: "Clinic manager",
        title: "Seeing the branch clearly",
        body: "A manager checks pending bookings and open capacity for their branch.",
        outcome:
          "Pending work is cleared and open slots are offered out.",
      },
    ],
    compare: [
      {
        need: "Cancelled slots",
        legacy: "Front desk phones around",
        que: "Released and offered to the waitlist",
      },
      {
        need: "Confirmation",
        legacy: "Manual messages",
        que: "Email confirmation when confirmed",
      },
      {
        need: "Reminders",
        legacy: "Depends on the desk remembering",
        que: "Email reminders before the appointment",
      },
      {
        need: "Deposits",
        legacy: "Assumed to be included",
        que: "Not available in the current release",
      },
      {
        need: "Provider hours",
        legacy: "A shared diary everyone edits",
        que: "Availability per provider and branch",
      },
      {
        need: "Patient history",
        legacy: "Scattered across systems",
        que: "Booking history on the customer record",
      },
    ],
    faqs: [
      {
        q: "Can QUE take a deposit or hold a card?",
        a: "Not in the current release. QUE does not take deposits, card payments or other online payments yet. The price can be shown on the booking page, and you take payment through your existing arrangements.",
      },
      {
        q: "Does QUE send SMS or WhatsApp reminders to patients?",
        a: "Not in the current release. Confirmation and reminders are sent by email. SMS, WhatsApp, Telegram and Discord messages are not available yet.",
      },
      {
        q: "Does QUE support telehealth video links?",
        a: "Not in the current release. QUE does not create Zoom, Google Meet or Microsoft Teams links. If an appointment is held online, you send the meeting link through your usual channel.",
      },
      {
        q: "Can the front desk approve bookings first?",
        a: "Yes. New bookings can sit as pending until your team confirms them, and the patient is told by email.",
      },
      {
        q: "What happens when a patient cancels?",
        a: "The slot is released, the patient is told by email, and you can offer the time to the waitlist.",
      },
      {
        q: "Can providers work across branches?",
        a: "Yes. Branches, managers and staff are part of the workspace, with availability per provider and branch.",
      },
      {
        q: "Does QUE sync with provider calendars?",
        a: "Google Calendar and Outlook sync are available, and CalDAV sync is in beta.",
      },
      {
        q: "Can I sell treatment packages or gift cards in QUE?",
        a: "No. Packages, gift cards and memberships billing are not available in the current release.",
      },
    ],
  },

  "studios-salons": {
    slug: "studios-salons",
    kind: "solution",
    eyebrow: "Studios and salons",
    title: "Booking for studios and salons",
    lede: "Services, staff availability and a branded booking page for salons and studios, with email confirmation and a waitlist for released slots. Memberships billing and gift cards are not part of the current release.",
    problem:
      "A studio or salon runs on timing. Staff work different hours, services take different lengths, and a cancellation at a popular time is money left on the table if nobody fills it. When the schedule lives in messages and memory, the front desk carries the load.",
    humanMoment:
      "The day is legible: who is booked, with whom, for what service, and which slots are still open. Staff start work knowing their appointments, and open capacity is visible instead of guessed.",
    heroVisual: {
      src: "/marketing/que-sol-studios.png",
      alt: "Illustrative studio schedule with back-to-back appointment blocks.",
    },
    description:
      "Online booking for salons and studios, with services, durations, prices, staff availability, email confirmation and reminders, and a waitlist for released slots.",
    sections: [
      {
        heading: "Services with durations and prices",
        body: "A cut, a colour and a consultation each have their own duration and price, shown on the booking page before the customer books.",
      },
      {
        heading: "Staff availability",
        body: "Each stylist or instructor has their own working hours per branch, and customers choose who they book with.",
      },
      {
        heading: "Buffers that protect the day",
        body: "Buffer time before and after a service can be set per service, so clean-down and changeover are not squeezed out.",
      },
      {
        heading: "Email confirmation and reminders",
        body: "Customers are confirmed by email, reminded before the appointment, and told by email if the booking changes or is cancelled.",
      },
      {
        heading: "Waitlist for popular times",
        body: "When a customer cancels a sought-after slot, the time is released and can be offered to the waitlist.",
      },
      {
        heading: "Customer records",
        body: "Booking history is kept per customer, so regulars are recognised when they book again.",
      },
    ],
    deepDive: [
      {
        heading: "How booking works for a salon or studio",
        paragraphs: [
          "Customers use your branded booking page to choose a service, a staff member and an available time. The booking lands in your workspace, where it can sit as pending until your team confirms it.",
          "Staff see their own schedule and assigned appointments. Managers coordinate the branch. Owners see the whole business, including open capacity that could still be filled.",
        ],
        bullets: [
          "Services with durations and prices",
          "Availability per staff member and branch",
          "Email confirmation and reminders",
          "Waitlist offer on released slots",
        ],
      },
      {
        heading: "Filling the gaps",
        paragraphs: [
          "Cancellations are normal. The question is whether the open time is offered to anyone. In QUE the cancelled slot is released and can be offered to customers on the waitlist.",
          "Pending bookings are also visible as work to clear, so new demand does not sit unanswered in an inbox.",
        ],
      },
      {
        heading: "What is not included today",
        paragraphs: [
          "Memberships billing, class packs, gift cards, tips at checkout and online payments are not available in the current release. If you sell those today, keep selling them the way you do now.",
          "Reminders are by email. SMS and WhatsApp messages are not available yet, and QUE does not create video links for online sessions.",
        ],
      },
    ],
    features: [
      { t: "Services and prices", d: "Duration and price on every service." },
      { t: "Staff schedules", d: "Working hours per person and branch." },
      { t: "Buffers", d: "Clean-down time protected per service." },
      { t: "Pending bookings", d: "Review before you confirm." },
      { t: "Email reminders", d: "Confirmation and reminders by email." },
      { t: "Waitlist", d: "Released slots offered to the waitlist." },
      { t: "Customer records", d: "History kept per customer." },
      { t: "Booking page", d: "Branded page, custom domain by plan." },
    ],
    metrics: [
      { label: "Confirmation", value: "By email" },
      { label: "Memberships billing", value: "Not in current release" },
      { label: "Cancelled slots", value: "Offered to the waitlist" },
      { label: "Custom domain", value: "By plan" },
    ],
    stats: [
      {
        value: "Open",
        label: "Released slots",
        note: "Cancelled time is visible and can be offered out.",
      },
      {
        value: "Pending",
        label: "New bookings",
        note: "Demand waiting for confirmation is shown clearly.",
      },
      {
        value: "By email",
        label: "Customer messages",
        note: "Confirmation, reminders and change notices by email.",
      },
      {
        value: "Per staff",
        label: "Availability",
        note: "Working hours follow each staff member and branch.",
      },
    ],
    useCases: [
      {
        tag: "Salon",
        title: "Stylists with different hours",
        body: "Each stylist has their own working hours, and customers book with the stylist they want.",
        outcome:
          "Customers only see times when their stylist is working.",
      },
      {
        tag: "Studio",
        title: "A popular evening slot opens",
        body: "A regular cancels, the slot is released, and it is offered to the waitlist.",
        outcome:
          "Open capacity is offered to customers who wanted it.",
      },
      {
        tag: "Barbershop",
        title: "Prices without the phone call",
        body: "Services list their duration and price on the booking page.",
        outcome:
          "Customers book without calling to ask what it costs.",
      },
      {
        tag: "Wellness studio",
        title: "Confirming new customers",
        body: "New bookings sit as pending until the team confirms them.",
        outcome:
          "Customers receive an email once confirmed.",
      },
      {
        tag: "Two branches",
        title: "Staff across branches",
        body: "A staff member works at different branches on different days.",
        outcome:
          "Availability follows the person and the branch.",
      },
      {
        tag: "Owner",
        title: "Seeing open capacity",
        body: "The owner checks today's appointments, pending bookings and open slots.",
        outcome:
          "The day can be filled deliberately instead of by luck.",
      },
    ],
    compare: [
      {
        need: "Cancelled slots",
        legacy: "Posted and hoped for",
        que: "Released and offered to the waitlist",
      },
      {
        need: "Confirmation",
        legacy: "Manual messages",
        que: "Email confirmation when confirmed",
      },
      {
        need: "Reminders",
        legacy: "Depends on the desk",
        que: "Email reminders before the appointment",
      },
      {
        need: "Memberships and gift cards",
        legacy: "Assumed to be included",
        que: "Not available in the current release",
      },
      {
        need: "Staff hours",
        legacy: "A shared diary",
        que: "Availability per staff member and branch",
      },
      {
        need: "Customer history",
        legacy: "In messages and memory",
        que: "Kept on the customer record",
      },
    ],
    faqs: [
      {
        q: "Can I sell memberships, class packs or gift cards in QUE?",
        a: "No. Memberships billing, packages and gift cards are not available in the current release. Keep selling them through your existing arrangements.",
      },
      {
        q: "Does QUE take payment or tips at booking time?",
        a: "Not in the current release. QUE does not take deposits, card payments or other online payments yet. The price can be shown on the booking page, and you take payment through your existing arrangements.",
      },
      {
        q: "Does QUE send SMS or WhatsApp reminders?",
        a: "Not in the current release. Confirmation and reminders are sent by email. SMS, WhatsApp, Telegram and Discord messages are not available yet.",
      },
      {
        q: "Can customers book with a specific staff member?",
        a: "Yes. Customers choose a service and a staff member, and only see times when that person is available.",
      },
      {
        q: "What happens when a customer cancels?",
        a: "The slot is released, the customer is told by email, and you can offer the time to the waitlist.",
      },
      {
        q: "Can the booking page use my own domain?",
        a: "A custom domain is available on plans that include it. The page is built with the page builder and carries your brand.",
      },
      {
        q: "Does QUE create video links for online sessions?",
        a: "Not in the current release. QUE does not create Zoom, Google Meet or Microsoft Teams links. If an appointment is held online, you send the meeting link through your usual channel.",
      },
      {
        q: "Can staff work at more than one branch?",
        a: "Yes. Branches, managers and staff are part of the workspace, with availability per staff member and branch.",
      },
    ],
  },

  "multi-location-teams": {
    slug: "multi-location-teams",
    kind: "solution",
    eyebrow: "Multi-location teams",
    title: "One workspace for every branch",
    lede: "Run branches, managers and staff in one workspace, with services, availability and booking pages per branch. Gift cards, shared wallets and memberships billing are not part of the current release.",
    problem:
      "Every new branch multiplies the admin: services set up again, calendars that do not agree, and managers rebuilding the same view of the day in different tools. Headquarters cannot see what is actually happening, and each branch invents its own process.",
    humanMoment:
      "You open the workspace and each branch is legible: today's appointments, pending bookings and open capacity. Managers work within their branch, staff see their own day, and owners see the whole business.",
    heroVisual: {
      src: "/marketing/que-sol-multiloc.png",
      alt: "Illustrative multi-location view with schedules across three branches.",
    },
    description:
      "Multi-branch booking in one workspace, with branches, managers, staff, services and availability per branch, email confirmation and waitlist recovery.",
    sections: [
      {
        heading: "Branches in one workspace",
        body: "Each branch runs its own services, staff and availability, while owners keep one view across the business.",
      },
      {
        heading: "Managers with a defined scope",
        body: "Managers coordinate the branches they are assigned to. Staff work from their own schedule and assigned appointments.",
      },
      {
        heading: "Services per branch",
        body: "Services carry durations and prices, and branches can run the services they actually offer.",
      },
      {
        heading: "Availability that follows staff",
        body: "Working hours are set per staff member and branch, including staff who work at more than one branch.",
      },
      {
        heading: "Email confirmation everywhere",
        body: "Customers at every branch get email confirmation, reminders, and notice of changes or cancellations.",
      },
      {
        heading: "Waitlist recovery per branch",
        body: "A cancelled slot at a branch is released and can be offered to that branch's waitlist.",
      },
    ],
    deepDive: [
      {
        heading: "How roles work across branches",
        paragraphs: [
          "Owners configure the business and see the whole operation. Managers coordinate daily work within their assigned branches. Staff see their schedule, their appointments and the customer information their role allows.",
          "Permissions are enforced by the system. Hiding a button is not the same as removing access, and QUE treats those as different things.",
        ],
        bullets: [
          "Owner, manager and staff roles",
          "Availability per staff member and branch",
          "Services with durations and prices",
          "Email confirmation and reminders",
        ],
      },
      {
        heading: "Adding a branch",
        paragraphs: [
          "A new branch needs its services, staff, working hours and booking page set up in the workspace. Customers then book that branch the same way they book your existing branches.",
          "QUE does not promise a same-day opening or move your existing customer data for you. Plan the setup work as you would for any new location.",
        ],
      },
      {
        heading: "What is not shared today",
        paragraphs: [
          "Gift cards, shared customer wallets, loyalty balances and memberships billing are not available in the current release, so there is no cross-branch balance to carry.",
          "Online payments and deposits are also not available yet. Each branch keeps taking payment through its existing arrangements.",
        ],
      },
    ],
    features: [
      { t: "Branches", d: "Each branch in one workspace." },
      { t: "Manager scope", d: "Managers work within assigned branches." },
      { t: "Staff schedules", d: "Availability per person and branch." },
      { t: "Services and prices", d: "Set for the services each branch offers." },
      { t: "Pending bookings", d: "Review new bookings before confirming." },
      { t: "Email reminders", d: "Confirmation and reminders by email." },
      { t: "Waitlist", d: "Released slots offered per branch." },
      { t: "Customer records", d: "Booking history per customer." },
    ],
    metrics: [
      { label: "Branches", value: "One workspace" },
      { label: "Roles", value: "Owner, manager, staff" },
      { label: "Confirmation", value: "By email" },
      { label: "Gift cards and wallets", value: "Not in current release" },
    ],
    stats: [
      {
        value: "Per branch",
        label: "The day's schedule",
        note: "Appointments, pending work and open capacity by branch.",
      },
      {
        value: "Scoped",
        label: "Manager access",
        note: "Managers work within the branches assigned to them.",
      },
      {
        value: "Released",
        label: "Cancelled slots",
        note: "Open time can be offered to the branch waitlist.",
      },
      {
        value: "By email",
        label: "Customer messages",
        note: "Confirmation and reminders at every branch.",
      },
    ],
    useCases: [
      {
        tag: "Salon group",
        title: "Two branches, one owner view",
        body: "Each branch runs its own staff and services, and the owner sees both days in one workspace.",
        outcome:
          "Branch problems are visible without phoning each location.",
      },
      {
        tag: "Clinic group",
        title: "Managers per branch",
        body: "Each branch manager clears pending bookings and checks open capacity for their branch.",
        outcome:
          "Pending work does not wait for head office.",
      },
      {
        tag: "Studio chain",
        title: "Staff across branches",
        body: "An instructor works at one branch on weekdays and another at weekends.",
        outcome:
          "Availability follows the instructor and the branch.",
      },
      {
        tag: "Growing business",
        title: "Opening another branch",
        body: "The new branch is set up with its services, staff and hours in the same workspace.",
        outcome:
          "Customers book the new branch the same way as the others.",
      },
      {
        tag: "Wellness group",
        title: "Consistent customer experience",
        body: "Every branch confirms and reminds by email, with the same booking states.",
        outcome:
          "Customers get the same clear process at each branch.",
      },
      {
        tag: "Owner",
        title: "Where capacity is being lost",
        body: "Open and released slots are visible by branch.",
        outcome:
          "Attention goes to the branch with time to fill.",
      },
    ],
    compare: [
      {
        need: "Branch schedules",
        legacy: "Separate tools per location",
        que: "Branches in one workspace",
      },
      {
        need: "Manager access",
        legacy: "Everyone can see everything",
        que: "Managers scoped to assigned branches",
      },
      {
        need: "Cancelled slots",
        legacy: "Each branch improvises",
        que: "Released and offered to the waitlist",
      },
      {
        need: "Gift cards and wallets",
        legacy: "Assumed to travel with the customer",
        que: "Not available in the current release",
      },
      {
        need: "Customer history",
        legacy: "Kept per branch in notes",
        que: "Kept on the customer record",
      },
      {
        need: "Confirmation",
        legacy: "Different process per branch",
        que: "Email confirmation at every branch",
      },
    ],
    faqs: [
      {
        q: "Can one workspace hold several branches?",
        a: "Yes. Branches, managers and staff are part of the workspace, and owners can see across branches.",
      },
      {
        q: "Can a manager be limited to one branch?",
        a: "Yes. Managers work within their assigned scope, and staff see their own schedule and assigned appointments.",
      },
      {
        q: "Do gift cards or wallet balances work across branches?",
        a: "No. Gift cards, shared wallets and memberships billing are not available in the current release.",
      },
      {
        q: "Can QUE take deposits at each branch?",
        a: "Not in the current release. QUE does not take deposits, card payments or other online payments yet. The price can be shown on the booking page, and you take payment through your existing arrangements.",
      },
      {
        q: "Will QUE migrate our existing locations for us?",
        a: "QUE does not promise a migration service in the current release. Plan to set up services, staff and availability in the workspace, and ask us what help is available before you commit.",
      },
      {
        q: "Can prices differ by branch?",
        a: "Branches run the services they offer, with durations and prices on each service, so customers see the price for the branch they book.",
      },
      {
        q: "How are customers reminded at each branch?",
        a: "By email. Confirmation, reminders and change notices are sent by email in the current release.",
      },
      {
        q: "What happens when a booking is cancelled at a branch?",
        a: "The slot is released at that branch and can be offered to its waitlist.",
      },
    ],
  },

  enterprise: {
    slug: "enterprise",
    kind: "solution",
    eyebrow: "Larger organisations",
    title: "QUE for larger organisations",
    lede: "Branches, managers, staff roles and a booking workflow that shows its real state. QUE does not claim single sign-on, security certifications or service-level guarantees it has not published.",
    problem:
      "Larger organisations need to know exactly what a system does before they roll it out: who can see what, how bookings move, and which claims are actually supported. Vague promises create work for procurement, security and operations teams.",
    humanMoment:
      "The useful outcome is plain: each branch's day is visible, pending work is clear, and nobody has to guess whether a booking is confirmed, changed or cancelled.",
    heroVisual: {
      src: "/marketing/que-hero-cinema.png",
      alt: "Illustrative operations view showing schedules across an organisation.",
    },
    description:
      "QUE for larger booking-led organisations: branches, owner, manager and staff roles, email confirmation and waitlist recovery, with current-release limits stated plainly.",
    sections: [
      {
        heading: "Roles enforced by the system",
        body: "Owners, managers and staff have different scopes, and permissions are enforced by the system rather than by hiding buttons.",
      },
      {
        heading: "Branches in one workspace",
        body: "Branches run their own services, staff and availability while owners keep a view across the organisation.",
      },
      {
        heading: "Real booking states",
        body: "Pending, confirmed, changed and cancelled bookings are shown as they are. A queued message is not presented as a delivered one.",
      },
      {
        heading: "Email confirmation and reminders",
        body: "Customers are confirmed and reminded by email, and told by email about changes and cancellations.",
      },
      {
        heading: "Waitlist recovery",
        body: "Cancelled slots are released and can be offered to the waitlist, branch by branch.",
      },
      {
        heading: "Limits stated plainly",
        body: "Online payments, deposits, SMS and WhatsApp messages, video meeting links, gift cards and memberships billing are not available in the current release.",
      },
    ],
    deepDive: [
      {
        heading: "What to evaluate",
        paragraphs: [
          "Evaluate QUE on the booking workflow it ships today: services with durations and prices, staff availability per branch, pending and confirmed bookings, email confirmation and reminders, changes, cancellations and waitlist recovery.",
          "Calendar sync covers Google Calendar and Outlook, with CalDAV in beta. Anything beyond that should be treated as not available until QUE publishes it.",
        ],
        bullets: [
          "Owner, manager and staff roles",
          "Branches in one workspace",
          "Google Calendar and Outlook sync",
          "CalDAV sync in beta",
        ],
      },
      {
        heading: "Security claims, kept honest",
        paragraphs: [
          "QUE does not claim security certifications, single sign-on, automated provisioning or service-level guarantees on this page. If your organisation requires those, ask for current evidence before you rely on them.",
          "Access to customer information follows roles. Staff can see identifiable customer information for customers of appointments assigned to them, subject to the permission model.",
        ],
      },
      {
        heading: "Rollout without promises we cannot keep",
        paragraphs: [
          "QUE does not promise a migration service, a dedicated success engineer or a fixed rollout timetable in the current release. Plan setup branch by branch: services, staff, working hours and booking pages.",
          "If those limits do not fit your organisation today, it is better to know now than after a contract is signed.",
        ],
      },
    ],
    features: [
      { t: "Roles", d: "Owner, manager and staff scopes." },
      { t: "Branches", d: "Several branches in one workspace." },
      { t: "Booking states", d: "Pending, confirmed, changed, cancelled." },
      { t: "Email confirmation", d: "Confirmation and reminders by email." },
      { t: "Waitlist", d: "Released slots offered to the waitlist." },
      { t: "Calendar sync", d: "Google and Outlook, CalDAV in beta." },
      { t: "Customer records", d: "Booking history per customer." },
      { t: "Booking pages", d: "Branded pages, custom domain by plan." },
    ],
    metrics: [
      { label: "Single sign-on", value: "Not claimed" },
      { label: "Security certifications", value: "Not claimed" },
      { label: "Customer messages", value: "Email" },
      { label: "Online payments", value: "Not in current release" },
    ],
    stats: [
      {
        value: "Scoped",
        label: "Access by role",
        note: "Owners, managers and staff see different scopes.",
      },
      {
        value: "Real",
        label: "Booking states",
        note: "Pending is not shown as confirmed.",
      },
      {
        value: "Released",
        label: "Cancelled slots",
        note: "Open capacity can be offered to the waitlist.",
      },
      {
        value: "Stated",
        label: "Current limits",
        note: "Unavailable capabilities are named, not implied.",
      },
    ],
    useCases: [
      {
        tag: "Clinic group",
        title: "Several branches, clear scopes",
        body: "Branch managers coordinate their own branch while owners see the whole organisation.",
        outcome:
          "Responsibility for each branch's day is clear.",
      },
      {
        tag: "Salon group",
        title: "Consistent booking process",
        body: "Every branch uses the same booking states and email confirmation.",
        outcome:
          "Customers get the same process at each location.",
      },
      {
        tag: "Wellness group",
        title: "Staff access kept narrow",
        body: "Staff see their schedule and assigned appointments.",
        outcome:
          "Customer information is limited by role.",
      },
      {
        tag: "Operations team",
        title: "Pending work across branches",
        body: "Bookings awaiting confirmation are visible as work to clear.",
        outcome:
          "Demand does not sit unanswered.",
      },
      {
        tag: "Procurement",
        title: "Claims checked against the release",
        body: "The capabilities listed here are the ones in the current release, with limits named.",
        outcome:
          "Evaluation starts from what exists today.",
      },
      {
        tag: "Owner",
        title: "Open capacity by branch",
        body: "Released and open slots are visible per branch.",
        outcome:
          "Attention goes where time can still be filled.",
      },
    ],
    compare: [
      {
        need: "Access control",
        legacy: "Buttons hidden, access unclear",
        que: "Roles enforced by the system",
      },
      {
        need: "Booking states",
        legacy: "Everything shown as booked",
        que: "Pending, confirmed, changed and cancelled shown plainly",
      },
      {
        need: "Security claims",
        legacy: "Certifications implied",
        que: "Not claimed without published evidence",
      },
      {
        need: "Customer messages",
        legacy: "Every channel implied",
        que: "Email in the current release",
      },
      {
        need: "Payments",
        legacy: "Checkout implied",
        que: "Not available in the current release",
      },
      {
        need: "Rollout",
        legacy: "Fixed timetable promised",
        que: "Planned branch by branch, without invented guarantees",
      },
    ],
    faqs: [
      {
        q: "Does QUE offer single sign-on or automated provisioning?",
        a: "QUE does not claim single sign-on or automated provisioning in the current release. Ask for current evidence if your organisation requires them.",
      },
      {
        q: "Is QUE certified to a security standard?",
        a: "QUE does not claim security certifications on this page. Ask for current evidence before relying on any certification claim.",
      },
      {
        q: "Can QUE take payments or deposits across our branches?",
        a: "Not in the current release. QUE does not take deposits, card payments or other online payments yet. The price can be shown on the booking page, and you take payment through your existing arrangements.",
      },
      {
        q: "Does QUE send SMS or WhatsApp messages?",
        a: "Not in the current release. Confirmation and reminders are sent by email. SMS, WhatsApp, Telegram and Discord messages are not available yet.",
      },
      {
        q: "Does QUE create video meeting links?",
        a: "Not in the current release. QUE does not create Zoom, Google Meet or Microsoft Teams links. If an appointment is held online, you send the meeting link through your usual channel.",
      },
      {
        q: "How do roles work?",
        a: "Owners see the whole business, managers work within assigned branches, and staff see their schedule and assigned appointments. Permissions are enforced by the system.",
      },
      {
        q: "Will QUE migrate our data and manage the rollout?",
        a: "QUE does not promise a migration service or a fixed rollout timetable in the current release. Ask what help is available before you commit.",
      },
      {
        q: "Which calendars sync with QUE?",
        a: "Google Calendar and Outlook sync are available, and CalDAV sync is in beta.",
      },
    ],
  },

};
