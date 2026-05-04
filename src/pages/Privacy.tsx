import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const Privacy = () => (
  <div className="min-h-screen bg-background flex flex-col">
    <Navbar />
    <main className="flex-1 container mx-auto px-4 pt-24 pb-16 max-w-3xl text-foreground space-y-4 text-sm leading-relaxed">
      <h1 className="font-serif text-3xl font-bold mb-2">Privacy Policy</h1>
      <p className="text-muted-foreground mb-6">Last updated: 2 May 2026 · FarmFresh</p>

      <h2 className="font-semibold text-base pt-2">1. Data we collect</h2>
      <p>
        Account data (email, phone when provided), farmer registration details, delivery addresses, order history, cart contents for
        signed-in users, and guest checkout contact details. Payment references may be processed by third parties (e.g. Razorpay) under
        their privacy terms.
      </p>

      <h2 className="font-semibold text-base pt-2">2. How we use data</h2>
      <p>
        To operate orders, send transactional email/SMS when configured, show dashboards, and secure access (including guest order links
        protected by random tokens). We do not sell personal data.
      </p>

      <h2 className="font-semibold text-base pt-2">3. Storage &amp; security</h2>
      <p>
        Data is stored in Supabase (PostgreSQL) with row-level security. Keep your confirmation links private. Use strong passwords for
        buyer and farmer accounts.
      </p>

      <h2 className="font-semibold text-base pt-2">4. Cookies &amp; local storage</h2>
      <p>
        We use browser storage for cart persistence (including guest carts), city selection, and session tokens from Supabase Auth.
      </p>

      <h2 className="font-semibold text-base pt-2">5. Your choices</h2>
      <p>
        You may request account deletion or export where technically feasible by contacting support. Guest orders cannot be merged into
        an account automatically without signing up with the same email in a future release.
      </p>

      <h2 className="font-semibold text-base pt-2">6. Children</h2>
      <p>The service is not directed at children under 16.</p>

      <h2 className="font-semibold text-base pt-2">7. Changes</h2>
      <p>We may update this policy; the “Last updated” date will change. Continued use after changes means acceptance.</p>

      <p className="mt-8">
        <Link to="/" className="text-primary font-medium underline">
          ← Back to home
        </Link>
      </p>
    </main>
    <Footer />
  </div>
);

export default Privacy;
