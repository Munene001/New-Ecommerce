import {
  ArrowRight,
  Store,
  Receipt,
  ShoppingBag,
  BarChart3,
  Wallet,
  Gift,
  HandCoins,
  Check,
} from "lucide-react";

const painPoints = [
  {
    pain: "“Did my stuff sell?” calls and texts every day",
    fix: "Vendors see their own sales, online and in-store, on their phone.",
  },
  {
    pain: "Arguments at payout time over who sold what",
    fix: "Every walk-in sale is recorded against the vendor who owns the item.",
  },
  {
    pain: "Cash and M-Pesa mixed up at the counter",
    fix: "Each sale is saved with its vendor and how it was paid, so totals add up.",
  },
  {
    pain: "Vendors leave when sales are slow, and shelves sit empty",
    fix: "An online shop brings vendors more buyers, so they stay and keep renting.",
  },
  {
    pain: "Online orders lost in WhatsApp chats",
    fix: "Every vendor's orders land in one dashboard for you to fulfil.",
  },
];

const benefits = [
  {
    icon: Store,
    title: "An online shop for every vendor",
    text: "Each vendor gets their own shop link to share on WhatsApp, Instagram and TikTok.",
  },
  {
    icon: Receipt,
    title: "Walk-in sales per vendor",
    text: "Record in-store sales at your counter and see who sold what, so payouts are easy.",
  },
  {
    icon: ShoppingBag,
    title: "Every online order comes to you",
    text: "See and fulfil every vendor's orders from one dashboard, with M-Pesa checkout.",
  },
  {
    icon: BarChart3,
    title: "Vendors see their own sales",
    text: "A simple dashboard for each vendor with their online and in-store sales.",
  },
];

const paymentPoints = [
  {
    icon: HandCoins,
    title: "KSh 450 per vendor a month",
    text: "Each vendor pays KSh 450 a month for their own online shop, about KSh 15 a day. You collect it together with the shelf rent.",
  },
  {
    icon: Wallet,
    title: "Your shelves earn more",
    text: "Offer “shelf + online shop” as a package. Vendors get more buyers, and you get a reason to fill every shelf.",
  },
  {
    icon: Gift,
    title: "First month free",
    text: "Join the waitlist now as a founding operator and your vendors get their first month free.",
  },
];

export default function ShelfHero() {
  return (
    <>
      {/* Hero */}
      <section className="py-10 md:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4 md:space-y-6">
            <div className="inline-flex items-center">
              <div className="h-px w-8 bg-orange-500"></div>
              <span className="text-orange-500 font-semibold text-sm uppercase tracking-wider ml-3">
                Coming soon · For shelf-rental shops
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-white leading-tight">
              Fill your shelves.
              <span className="text-orange-500 block">Keep your vendors selling.</span>
            </h1>

            <p className="text-base md:text-lg text-gray-300">
              Do you rent shelves to vendors in a mall or shop? PaziaTech gives every vendor
              an online shop, records your walk-in sales per vendor, and puts every order in one
              place. Your vendors sell more, payouts stop being a headache, and the vendors pay
              for their own shops.
            </p>

            <a
              href="#waitlist"
              className="inline-flex items-center gap-2 bg-orange-500 text-white px-6 py-3 rounded-lg font-semibold hover:bg-orange-600 transition-all duration-300 hover:scale-105"
            >
              Join the waitlist
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Pain points */}
      <section className="py-8 md:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl md:text-3xl font-bold text-white mb-6">Sound familiar?</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {painPoints.map(({ pain, fix }) => (
              <div key={pain} className="bg-white rounded-xl shadow-md p-5 border border-gray-200">
                <p className="font-semibold text-gray-900 mb-2">{pain}</p>
                <p className="flex gap-2 text-gray-700 text-sm">
                  <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                  {fix}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What you get */}
      <section className="py-8 md:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl md:text-3xl font-bold text-white mb-6">What you get</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {benefits.map(({ icon: Icon, title, text }) => (
              <div key={title} className="bg-white rounded-xl shadow-md p-5 border border-gray-200">
                <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5 text-orange-500" />
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">{title}</h3>
                <p className="text-gray-700 text-sm">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Who pays */}
      <section className="py-8 md:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-orange-500/40 bg-white/5 p-6 md:p-8">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-2">Who pays? Your vendors.</h2>
            <p className="text-gray-300 mb-6 max-w-3xl">
              Your own dashboard is free if you have up to 10 vendors on your shelves. If you have
              more than 10, you pay a small monthly fee for it.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {paymentPoints.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex gap-3">
                  <div className="w-10 h-10 bg-orange-500 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white mb-1">{title}</h3>
                    <p className="text-gray-300 text-sm">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border-b-2 rounded-xl border-white/40"></div>
      </div>
    </>
  );
}
