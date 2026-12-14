import type { Tone } from "../../components/ui";

/**
 * Help page content. Keep answers short, plain and true to what the app does today; when a feature
 * changes, update its answer in the same change. Links open the screen the answer talks about.
 */

export interface Faq {
  q: string;
  /** One or more short paragraphs. */
  a: string[];
  /** Numbered steps, when the answer is a how-to. */
  steps?: string[];
  link?: { label: string; to: string };
}

export interface FaqCategory {
  id: string;
  title: string;
  icon: string;
  tone: Tone;
  faqs: Faq[];
}

const SETTINGS = "/app/settings";

export const FAQ: FaqCategory[] = [
  {
    id: "start",
    title: "Getting started",
    icon: "flag",
    tone: "success",
    faqs: [
      {
        q: "What does FeedSync do?",
        a: [
          "FeedSync turns your Shopify products into a product feed that Google Merchant Center can read, checks every variant against Google's rules, and helps you fix problems without editing your products in Shopify.",
          "The same feed can also go to Facebook & Instagram, Microsoft Bing, Pinterest, TikTok, Snapchat, X and any other platform that takes XML or CSV.",
        ],
      },
      {
        q: "How do I get my products on Google?",
        a: [
          "Follow the setup guide at the top of Home: it ticks steps off by itself as you go (it notices when Google first reads your feed). In short:",
        ],
        steps: [
          "Open FeedSync once. Your products sync automatically in the background.",
          "Fix anything marked Blocked on the Products page. Google rejects those items.",
          "In Google Merchant Center, open Settings > Data sources, add a product source, choose “Add products from a file”, then “Enter a link to your file”, and paste your feed URL from Home.",
        ],
        link: { label: "Open Home", to: "/app" },
      },
      {
        q: "Where do I find my feed URL?",
        a: [
          "On Home, in “Get listed on Google”, and on Channels > Google. Every other channel and custom feed has its own URL on its page.",
          "Keep the URL private: anyone with it can read your product list.",
        ],
        link: { label: "Open Channels", to: "/app/channels" },
      },
      {
        q: "My feed URL was shared by mistake. How do I make a new one?",
        a: [
          "Settings > Feed actions > New feed URL. Every feed (Google, channels, custom feeds) gets a new secret URL and the old ones stop working at once.",
          "Then paste the new URL in Merchant Center and in each channel you use; until you do, products stop updating there.",
        ],
        link: { label: "Open Feed actions", to: "/app/settings?page=actions" },
      },
      {
        q: "Which products are included?",
        a: [
          "Every active product in Shopify, one item per variant. Draft and archived products are left out.",
          "You can leave products out on the Products page (Exclude), with Feed rules, or only in some countries with the Blocklist.",
        ],
        link: { label: "Open Products", to: "/app/products" },
      },
      {
        q: "Does FeedSync change my Shopify products?",
        a: [
          "No. Rules, imports, metafield mappings and AI only change what Google and other channels receive. Your products in Shopify stay exactly as they are.",
        ],
      },
    ],
  },
  {
    id: "health",
    title: "Products and feed health",
    icon: "product",
    tone: "info",
    faqs: [
      {
        q: "What do Ready, Needs attention, Blocked and Excluded mean?",
        a: [
          "Ready: no errors and a score of 80 or more. Needs attention: Google accepts it, but it misses details that help it rank. Blocked: it has an error Google rejects. Excluded: you chose to keep it out of the feed.",
        ],
        link: { label: "See products by status", to: "/app/products" },
      },
      {
        q: "How is the feed score worked out?",
        a: [
          "Each variant starts at 100. Every error takes off 25 points and every warning takes off 6. The feed score is the average of all variants.",
          "Errors are things Google rejects (no image, no price, no title). Warnings are missing details that help ranking (brand, GTIN, Google category, and color, size, gender and age group for clothing).",
        ],
      },
      {
        q: "How do I see the products with one problem?",
        a: [
          "Click a fix in “Top fixes” on Home, a problem in Analytics, or a row in “Product details” on Analytics. Products opens filtered to just those variants.",
        ],
        link: { label: "Open Analytics", to: "/app/analytics" },
      },
      {
        q: "How do I see everything about one product?",
        a: [
          "Click a product's name on the Products page. Its page shows how many variants are ready, what to fix with how to fix it, and for each variant a Google listing preview and every value Google gets.",
          "The page reads the product fresh from Shopify with your filters, rules and ID format, so it shows what the next sync sends.",
        ],
        link: { label: "Open Products", to: "/app/products" },
      },
      {
        q: "Can I change one product's values for Google?",
        a: [
          "Yes. Open the product's page and click Edit for Google. Change the title, description, brand, GTIN, category, color, size, gender, age group, custom labels and more, for one variant or all of them.",
          "Only what Google gets changes; your product in Shopify stays as it is. An edited value shows an \"Edited\" tag, and \"Use Shopify value\" takes it back.",
        ],
        link: { label: "Open Products", to: "/app/products" },
      },
      {
        q: "How do I exclude products from the feed?",
        a: [
          "On Products, tick the products and choose Exclude. They stay visible in FeedSync under Excluded and you can include them again at any time.",
        ],
        link: { label: "Open Products", to: "/app/products" },
      },
      {
        q: "How often does the feed update?",
        a: [
          "It depends on your plan: daily on Free and Grow, hourly on Advanced, and a couple of minutes after you change products on Plus (at most every 15 minutes, so a big bulk edit causes one sync). Choose within your plan in Settings > Sync settings.",
          "Google reads the feed on its own schedule, usually once a day. Every channel feed updates together with the Google feed.",
        ],
        link: { label: "Open Sync settings", to: `${SETTINGS}?page=sync` },
      },
      {
        q: "Can I sync right now, or stop a sync?",
        a: [
          "Yes. Use Refresh feed on Home, or Settings > Feed actions. While a sync runs you can stop it: your current feed stays exactly as it was.",
        ],
        link: { label: "Open Feed actions", to: `${SETTINGS}?page=actions` },
      },
      {
        q: "Is there a limit on how many products I can have?",
        a: [
          "The Free plan sends the first 100 products; every paid plan has no limit. Large catalogs are read with Shopify's bulk export, so stores with hundreds of thousands of variants sync in a few minutes.",
          "If the bulk export isn't allowed for your store yet, the first 2,000 products are synced and Home shows a notice.",
        ],
      },
    ],
  },
  {
    id: "errors",
    title: "Fixing common problems",
    icon: "alert-triangle",
    tone: "warning",
    faqs: [
      {
        q: "No product image in Shopify",
        a: ["Google needs a main image for every item. Add at least one image or video to the product in Shopify; the next sync picks it up."],
        link: { label: "See affected products", to: "/app/products?issue=missing_image" },
      },
      {
        q: "Brand missing",
        a: [
          "Google uses the brand to match and rank listings. FeedSync sends the product's Vendor in Shopify as the brand, so fill in Vendor, or map a brand metafield in Settings > Product customization.",
        ],
        link: { label: "See affected products", to: "/app/products?issue=missing_brand" },
      },
      {
        q: "No GTIN or MPN",
        a: [
          "Add the barcode (GTIN, UPC or EAN) to each variant in Shopify, or a SKU, which is sent as the MPN. Products you make yourself often have no GTIN: that is fine, it is a warning, not an error.",
        ],
        link: { label: "See affected products", to: "/app/products?issue=missing_identifier" },
      },
      {
        q: "Google product category missing",
        a: [
          "FeedSync fills the Google category from the product's category in Shopify. Set a category on the product in Shopify (Product > Category) and the Google category follows on the next sync.",
        ],
        link: { label: "See affected products", to: "/app/products?issue=missing_category" },
      },
      {
        q: "Apparel needs color, size, gender or age group",
        a: [
          "Google asks clothing to have all four. Color and size come from variant options named Color and Size. Gender and age group can come from metafields (Settings > Product customization) or a Feed rule that sets them for a collection.",
        ],
        link: { label: "See products missing gender", to: "/app/products?issue=missing_gender" },
      },
      {
        q: "Title too short or too long",
        a: [
          "Titles under 30 characters rank poorly; over 150 get cut off. A Feed rule can add brand, color or type to titles for Google without changing Shopify, and “Add variant options to titles” in Feed configuration adds size and color.",
        ],
        link: { label: "Open Feed rules", to: `${SETTINGS}?tab=customization&page=rules` },
      },
    ],
  },
  {
    id: "settings",
    title: "Feed settings",
    icon: "settings",
    tone: "magic",
    faqs: [
      {
        q: "What are target countries and feed labels?",
        a: [
          "Target countries are where you want your products to show. The feed label tells Merchant Center which country a product source is for; by default it is the country code, like US.",
        ],
        link: { label: "Open Feed configuration", to: `${SETTINGS}?page=configuration` },
      },
      {
        q: "How do I track sales from Google with UTM tags?",
        a: [
          "Set source, medium and campaign in Feed configuration > UTM parameters. Every product link gets them, so Shopify's reports show which sales came from Google. Each channel has its own UTM tags on its Channels page.",
        ],
        link: { label: "Open Feed configuration", to: `${SETTINGS}?page=configuration` },
      },
      {
        q: "Which title, description and image are sent?",
        a: [
          "By default the product title and description; you can switch to the SEO title and SEO description. Pick which product image is the main one, and choose whether variant options (like “Red / M”) are added to titles.",
        ],
        link: { label: "Open Feed configuration", to: `${SETTINGS}?page=configuration` },
      },
      {
        q: "What does pausing the feed do?",
        a: [
          "Google keeps getting the last copy of your feed and nothing new is sent until you resume. Products and screens in FeedSync still update. Resume rebuilds the feed straight away.",
        ],
        link: { label: "Open Feed actions", to: `${SETTINGS}?page=actions` },
      },
      {
        q: "How do I set shipping and handling time?",
        a: [
          "Set shipping rates in Merchant Center. In Settings > Shipping you can add order handling time (business days before an order ships), which is sent with every product.",
        ],
        link: { label: "Open Shipping", to: `${SETTINGS}?page=shipping` },
      },
      {
        q: "Can I show some products only in some countries?",
        a: [
          "Yes, with the Blocklist in Settings > Power tools: choose collections or product types and the countries where they shouldn't show, like swimwear in winter markets. They stay in the feed but are hidden from ads there.",
        ],
        link: { label: "Open Blocklist", to: `${SETTINGS}?tab=power&page=blocklist` },
      },
      {
        q: "Can I edit many products at once in a spreadsheet?",
        a: [
          "Yes. Settings > Power tools > Import / export: export the feed as CSV, change values in Excel or Google Sheets, save as CSV and upload it. Keep the id column. Imported values win over rules and only change what Google gets.",
        ],
        link: { label: "Open Import / export", to: `${SETTINGS}?tab=power&page=import` },
      },
      {
        q: "Do multi-currency and multi-language work yet?",
        a: [
          "You can choose them in Settings > Power tools and your choices are saved. For now every country gets your store currency and your feed language; per-country prices and languages come with Shopify Markets support.",
        ],
      },
    ],
  },
  {
    id: "customize",
    title: "Rules, metafields and AI",
    icon: "wand",
    tone: "magic",
    faqs: [
      {
        q: "What are feed rules?",
        a: [
          "Rules change values for Google when a condition matches, for example: if the collection is Prom, add “Prom Dress” to the title, or set a custom label. Start from a template, check it, then save. Rules apply on every sync.",
          "While you build a rule, the Preview under it runs the rule on a sample of your products and shows how many match and each value before and after, with a warning if titles get too long.",
        ],
        link: { label: "Open Feed rules", to: `${SETTINGS}?tab=customization&page=rules` },
      },
      {
        q: "How do I use metafields in the feed?",
        a: [
          "In Settings > Product customization > Metafields & metaobjects, map a product or variant metafield to a Google attribute, like a material metafield to material. Metaobject references are supported.",
        ],
        link: { label: "Open Metafields", to: `${SETTINGS}?tab=customization&page=metafields` },
      },
      {
        q: "Which wins when values conflict?",
        a: ["From weakest to strongest: Shopify data, then metafield mappings, then feed rules, then your own edits and imported CSV values."],
      },
      {
        q: "What does AI optimization do?",
        a: [
          "It will rewrite titles and descriptions for Google and fill in missing details like age group, gender and brand, without changing Shopify. You can set it up now; writing starts when early access opens for your store.",
        ],
        link: { label: "Open AI optimization", to: `${SETTINGS}?tab=customization&page=ai` },
      },
      {
        q: "How do I get star ratings on Google?",
        a: [
          "Pick your reviews app in Settings > Integration > Product reviews. FeedSync shows which item ID and group ID that app uses so the ratings match your products.",
        ],
        link: { label: "Open Product reviews", to: `${SETTINGS}?tab=integration&page=reviews` },
      },
      {
        q: "My store is headless. Can links go to my own storefront?",
        a: [
          "Yes. In Settings > Integration > Headless store, enter your storefront URL and product path; every product link uses it.",
        ],
        link: { label: "Open Headless store", to: `${SETTINGS}?tab=integration&page=headless` },
      },
    ],
  },
  {
    id: "channels",
    title: "Channels and custom feeds",
    icon: "globe",
    tone: "info",
    faqs: [
      {
        q: "Which platforms can I send my feed to?",
        a: [
          "Google, Facebook & Instagram, Microsoft Bing, Pinterest, TikTok, Snapchat and X. For anything else (affiliate networks, price comparison sites) create a custom feed in XML or CSV.",
        ],
        link: { label: "Open Channels", to: "/app/channels" },
      },
      {
        q: "How do I add my feed to Facebook, TikTok or another channel?",
        a: ["Each channel page lists the steps for that platform."],
        steps: [
          "Open Channels, pick the platform and turn its feed on.",
          "Pick the countries you sell in there and copy the feed URL.",
          "In the platform, add a scheduled feed with that URL and set it to daily.",
        ],
        link: { label: "Open Channels", to: "/app/channels" },
      },
      {
        q: "How do I know a platform is reading my feed?",
        a: [
          "Channels shows “Read …” on each card, the last time that platform fetched its feed. “Not read yet” means the URL hasn't been added there, or the first scheduled fetch hasn't run.",
        ],
      },
      {
        q: "Why use different UTM tags or IDs per channel?",
        a: [
          "UTM tags let Shopify's reports show sales per channel. IDs matter when a pixel or catalog on that platform already uses a format, like Shopify style shopify_US_product_variant. If unsure, keep “Same as Google”.",
        ],
      },
      {
        q: "Can a custom feed use its own column names?",
        a: [
          "Yes. In Channels > Custom feeds, add or edit a feed and choose \"My own columns\": pick which values to send, in which order, and the name of each column (for example product_name or image_url). CSV gets them as the header row; XML gets one tag per column.",
        ],
        link: { label: "Open Custom feeds", to: "/app/channels/custom" },
      },
      {
        q: "What happens when I turn a channel off or delete a custom feed?",
        a: ["Its URL stops working right away and the platform gets an error on its next fetch, so products stop updating there. Turning it back on brings back the same URL."],
      },
      {
        q: "Can I see orders per channel?",
        a: [
          "Not inside FeedSync yet. With UTM tags on each channel, open Shopify Analytics > Reports and look at sales by UTM source to see orders per platform.",
        ],
      },
    ],
  },
  {
    id: "analytics",
    title: "Analytics",
    icon: "chart-line",
    tone: "success",
    faqs: [
      {
        q: "Why do impressions and clicks show “—”?",
        a: [
          "Those numbers come from Google Merchant Center. They appear once your Google account is connected. Until then FeedSync never shows made-up numbers.",
        ],
      },
      {
        q: "How do I see if my feed is getting better?",
        a: [
          "Analytics > Feed health over time charts Ready % and feed score per day for the last 30 or 90 days, with how ready, score and blocked moved. Point at a day to see its numbers.",
          "Home also shows \"Needs your attention\" when blocked variants jump, Ready drops 5 points or more, Google or a channel stops reading your feed, or the feed is paused.",
        ],
        link: { label: "Open Analytics", to: "/app/analytics" },
      },
      {
        q: "What does “Product details” on Analytics show?",
        a: [
          "How many variants have each detail Google ranks on, weakest first: image, description, brand, GTIN or MPN, Google category, color, size, gender and age group. Click one to fix the variants missing it.",
        ],
        link: { label: "Open Analytics", to: "/app/analytics" },
      },
      {
        q: "What do the price and stock charts tell me?",
        a: [
          "How your variants spread across price ranges (point at a bar for its count), how many are in or out of stock, and how many are on sale with the average discount.",
        ],
      },
    ],
  },
  {
    id: "google",
    title: "Google Merchant Center",
    icon: "store",
    tone: "info",
    faqs: [
      {
        q: "Do I need a Google Merchant Center account?",
        a: ["Yes, for Google. It's free: sign up at merchants.google.com with your store's details, verify your website, then add your feed URL as a product source."],
      },
      {
        q: "Do I have to connect my Google account?",
        a: [
          "No. Your feed works today through the feed URL. Connecting Google (coming soon) adds performance numbers, Google's approval statuses and its own issues inside FeedSync.",
        ],
        link: { label: "Open Account", to: `${SETTINGS}?tab=account` },
      },
      {
        q: "How long until my products show on Google?",
        a: ["Google usually reviews new products within 3 business days. After that, changes are picked up on Google's next fetch of your feed, normally daily."],
      },
      {
        q: "Will changing item IDs affect my products on Google?",
        a: [
          "Yes. Google treats a new ID as a new product, so its history (and in ads, its learning) starts again. Change ID formats only when a reviews app or pixel needs it.",
        ],
        link: { label: "Open Item ID settings", to: `${SETTINGS}?tab=integration&page=reviews` },
      },
    ],
  },
  {
    id: "account",
    title: "Account, data and billing",
    icon: "lock",
    tone: "neutral",
    faqs: [
      {
        q: "What does FeedSync cost?",
        a: [
          "Free for up to 100 products and 1 country. Grow is $29.99/month (unlimited products, countries and rules, 2 marketplaces), Advanced $79.99/month (4 marketplaces, custom feeds with your own columns, hourly updates) and Plus $199.99/month (everything unlimited, instant updates). Yearly billing gives 2 months free.",
          "Every paid plan starts with a 14-day free trial, is billed by Shopify, and can be changed or cancelled any time on the Plans page.",
        ],
        link: { label: "Open Plans", to: "/app/plans" },
      },
      {
        q: "What store data does FeedSync access?",
        a: [
          "Only your products (read-only). FeedSync doesn't read customers or orders, and never edits your store.",
        ],
      },
      {
        q: "What happens if I uninstall?",
        a: [
          "Your feed URLs stop working right away, so Google and other channels stop getting updates. When Shopify asks, all your FeedSync data is deleted.",
        ],
      },
      {
        q: "How do I suggest a feature or tell you something isn't working?",
        a: ["Use “Ask us” at the bottom of this page, or “Suggest a feature” on Analytics. Your message goes straight to the team building FeedSync."],
      },
    ],
  },
];

export const FAQ_COUNT = FAQ.reduce((n, c) => n + c.faqs.length, 0);
