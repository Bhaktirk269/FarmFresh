import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const Terms = () => (
  <div className="min-h-screen bg-background flex flex-col">
    <Navbar />
    <main className="flex-1 container mx-auto px-4 pt-24 pb-16 max-w-3xl text-foreground space-y-4 text-sm leading-relaxed">
      <h1 className="font-serif text-3xl font-bold mb-2">Terms of Service</h1>
      <p className="text-muted-foreground mb-6">Last updated: 2 May 2026 · FarmFresh marketplace (demo / academic use)</p>

      <h2 className="font-semibold text-base pt-2">1. Platform role</h2>
      <p>
        FarmFresh connects independent farmers (“sellers”) with buyers. We provide listing, messaging, and checkout tooling. Unless
        explicitly stated, FarmFresh is not the merchant of record for produce sold by farmers.
      </p>

      <h2 className="font-semibold text-base pt-2">2. Accounts</h2>
      <p>
        You are responsible for safeguarding login credentials. Guest checkout links contain a secret token — anyone with the link can
        view that order summary; treat confirmation emails like cash.
      </p>

      <h2 className="font-semibold text-base pt-2">3. Orders, pickup, and advances</h2>
      <p>
        Many orders are fulfilled by pickup at the farm or agreed location. Online “advance” payments reserve stock and are separate
        from the balance you may owe the farmer at collection. Disputes on quality or quantity are between buyer and seller; we may
        offer refund-request tooling for operational convenience only.
      </p>

      <h2 className="font-semibold text-base pt-2">4. Delivery &amp; courier</h2>
      <p>
        When a farmer enters courier tracking or SLA dates, that information is provided by the seller. Live carrier APIs are not
        implied unless integrated by name. Delivery timelines are estimates.
      </p>

      <h2 className="font-semibold text-base pt-2">5. GST &amp; invoicing</h2>
      <p>
        Sample GST splits and invoices generated in the app are illustrative. For commercial trade, consult a chartered accountant and
        ensure correct GSTIN, HSN, and place of supply on real tax invoices.
      </p>

      <h2 className="font-semibold text-base pt-2">6. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by law, FarmFresh and its operators are not liable for indirect damages, crop loss, logistics
        failure, or payment disputes between users. Use the platform at your own risk in pilot / academic deployments.
      </p>

      <h2 className="font-semibold text-base pt-2">7. Contact</h2>
      <p>
        Questions: <span className="text-primary">support@farmfresh.in</span> (placeholder). For legal notices, use the address in the
        site footer.
      </p>

      <p className="mt-8">
        <Link to="/" className="text-primary font-medium underline">
          ← Back to home
        </Link>
      </p>
    </main>
    <Footer />
  </div>
);

export default Terms;
