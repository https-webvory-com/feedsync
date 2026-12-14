import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { legalContact, LEGAL_UPDATED } from "../lib/legal";
import styles from "../styles/legal.module.css";

export const meta: MetaFunction = () => [
  { title: "FeedSync privacy policy" },
  { name: "description", content: "What FeedSync reads from your Shopify store, what it keeps, and how to have it deleted." },
];

// Public page: no Shopify login. The merchant's own contact details come from the environment.
export const loader = () => legalContact();

export default function Privacy() {
  const { company, email } = useLoaderData<typeof loader>();
  const contact = email ? <a href={`mailto:${email}`}>{email}</a> : "the support contact on our Shopify App Store listing";
  return (
    <main className={styles.page}>
      <article className={styles.card}>
        <h1>Privacy policy</h1>
        <p className={styles.meta}>
          FeedSync, operated by {company}. Last updated {LEGAL_UPDATED}.
        </p>
        <p>
          FeedSync turns your Shopify products into a product feed for Google Shopping and other shopping channels. This
          page explains what the app reads from your store, what it keeps, and how to have it deleted.
        </p>

        <h2>What we read from your store</h2>
        <ul>
          <li>
            <strong>Products</strong> (always): titles, descriptions, images, prices, availability, SKUs, barcodes,
            vendors, categories, tags, collections and metafields you map into the feed.
          </li>
          <li>
            <strong>Shopify Markets</strong> (only if you press &ldquo;Connect&rdquo;): your countries, currencies, store
            URLs and each product&rsquo;s price per country.
          </li>
          <li>
            <strong>Translations</strong> (only if you press &ldquo;Connect&rdquo;): your published languages and your
            product translations.
          </li>
          <li>
            <strong>Order totals</strong> (only if you press &ldquo;Connect&rdquo;): for the last 60 days, each order&rsquo;s
            subtotal, the products sold, and the landing page and marketing source Shopify recorded for it. This is used
            for the sales view in Analytics.
          </li>
        </ul>
        <p>
          We do not read or store customer names, email addresses, phone numbers, postal addresses or payment details.
          The optional permissions above are requested separately and you can leave them off; the feed works without them.
        </p>

        <h2>What we keep</h2>
        <ul>
          <li>Your store&rsquo;s domain and the access token Shopify gives the app, to talk to your store.</li>
          <li>Your FeedSync settings, rules, edits, saved views and the feedback you send us.</li>
          <li>The generated feed and a copy of your product data, so the feed can be served quickly.</li>
          <li>
            Daily sales totals per product and marketing source (no customer data), and a log of when shopping platforms
            read your feed.
          </li>
        </ul>

        <h2>How we use it</h2>
        <p>
          Only to build and serve your feed, to show you its health and results, and to run the features you turn on. We
          do not sell your data, use it for advertising, or combine it with data from other merchants.
        </p>

        <h2>Who sees it</h2>
        <p>
          Your feed address is a private link with a long random token. Anyone you give it to, such as Google Merchant
          Center or another channel you add, can read the feed. Product data is processed by our hosting provider on our
          behalf. We do not share it with anyone else, except where the law requires it.
        </p>

        <h2>How long we keep it</h2>
        <p>
          While the app is installed. When you uninstall it, syncing stops and the store&rsquo;s access is removed.
          Shopify then sends us an erase request about 48 hours later, and we delete everything listed above as soon as it
          arrives. You can also ask us to delete it sooner.
        </p>

        <h2>Security</h2>
        <p>
          Data travels over HTTPS, access tokens are only used on the server, and every admin request is checked against
          Shopify&rsquo;s session before any store data is shown.
        </p>

        <h2>Your rights</h2>
        <p>
          You can ask us to show, correct or delete the data we hold for your store, or to answer a question about this
          policy, at any time. If you are in the EU, UK or California, you have the access, deletion and objection rights
          the GDPR and CCPA give you. Requests about shoppers on your store are handled through Shopify&rsquo;s privacy
          requests, which FeedSync answers automatically.
        </p>

        <h2>Contact</h2>
        <p>Write to {contact}.</p>

        <h2>Changes</h2>
        <p>If we change this policy, we update the date at the top. Material changes are shown in the app.</p>
      </article>
    </main>
  );
}
