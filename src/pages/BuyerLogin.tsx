import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Sprout, Loader2, Shield } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLoginRedirect } from "@/hooks/useLoginRedirect";
import { SUPABASE_CONFIG_OK } from "@/integrations/supabase/client";
import { LoginCredentialsForm } from "@/components/LoginCredentialsForm";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const BuyerLogin = () => {
  const { user, loading: authLoading } = useAuth();
  useLoginRedirect(user, false);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="pt-24 pb-20 min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md space-y-8">
          {!SUPABASE_CONFIG_OK && (
            <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-200 px-4 py-3 text-sm">
              <strong>Server not configured.</strong> Add <code className="bg-black/10 px-1 rounded">VITE_SUPABASE_URL</code> and <code className="bg-black/10 px-1 rounded">VITE_SUPABASE_PUBLISHABLE_KEY</code> to a <code className="bg-black/10 px-1 rounded">.env</code> file (see <code className="bg-black/10 px-1 rounded">.env.example</code>), then restart the dev server.
            </div>
          )}

          <div className="text-center space-y-2">
            <Link to="/" className="inline-flex items-center justify-center gap-2">
              <div className="w-12 h-12 rounded-full bg-gradient-hero flex items-center justify-center">
                <Sprout className="w-6 h-6 text-primary-foreground" />
              </div>
              <span className="font-serif text-2xl font-bold text-foreground">FarmFresh</span>
            </Link>
            <p className="text-sm font-medium text-muted-foreground">Shopper account</p>
          </div>

          <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 px-4 py-3 text-sm text-muted-foreground">
            <p className="font-medium text-foreground mb-1">Buying fresh produce</p>
            <p>
              This page is only for shoppers and consumers. Farmers and sellers have a{" "}
              <Link to="/farmer-sign-in" className="text-primary font-medium hover:underline">
                separate sign-in
              </Link>
              .
            </p>
          </div>

          <Card className="shadow-md border-border bg-muted/30">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-lg flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary" />
                How shopper sign-in works
              </CardTitle>
              <CardDescription>
                Secure OTP or Google — same account type you use when you register as a consumer.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p><strong className="text-foreground">Step 1:</strong> Enter the mobile number or email you used when you registered as a shopper.</p>
              <p><strong className="text-foreground">Step 2:</strong> Complete the OTP from SMS or email, or use Google sign-in.</p>
              <p><strong className="text-foreground">Step 3:</strong> You will land in your shopper dashboard to track orders and messages.</p>
            </CardContent>
          </Card>

          <LoginCredentialsForm variant="buyer" />

          <p className="text-center text-sm text-muted-foreground">
            <Link to="/" className="hover:text-primary transition-colors">
              ← Back to Home
            </Link>
          </p>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default BuyerLogin;
