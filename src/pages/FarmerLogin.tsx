import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tractor, Loader2, Shield } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLoginRedirect } from "@/hooks/useLoginRedirect";
import { SUPABASE_CONFIG_OK } from "@/integrations/supabase/client";
import { LoginCredentialsForm } from "@/components/LoginCredentialsForm";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const FarmerLogin = () => {
  const { user, loading: authLoading } = useAuth();
  useLoginRedirect(user, true);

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

          <div className="rounded-2xl border-2 border-emerald-700/25 bg-gradient-to-b from-emerald-950/10 via-background to-background p-6 space-y-4 shadow-sm">
            <div className="text-center space-y-2">
              <Link to="/sell" className="inline-flex items-center justify-center gap-2">
                <div className="w-12 h-12 rounded-full bg-emerald-800/90 flex items-center justify-center ring-2 ring-emerald-600/40">
                  <Tractor className="w-6 h-6 text-emerald-50" />
                </div>
                <span className="font-serif text-2xl font-bold text-foreground">FarmFresh</span>
              </Link>
            </div>

            <div className="rounded-lg border border-emerald-800/20 bg-emerald-950/5 px-4 py-3 text-sm text-muted-foreground">
              <p className="font-medium text-foreground mb-1">Selling on FarmFresh</p>
              <p>
                Sign in here only with the phone or email from your seller registration. Shoppers should use the{" "}
                <Link to="/login" className="text-emerald-700 dark:text-emerald-300 font-medium hover:underline">
                  shopper sign-in
                </Link>{" "}
                page instead.
              </p>
            </div>
          </div>

          <Card className="shadow-md border-emerald-800/15 bg-emerald-950/[0.03]">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-lg flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                How farmer sign-in works
              </CardTitle>
              <CardDescription>
                Same secure OTP or Google as shoppers — this screen is only for seller accounts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p><strong className="text-foreground">Step 1:</strong> Enter the mobile number or email linked to your farmer / seller profile.</p>
              <p><strong className="text-foreground">Step 2:</strong> Complete OTP or Google when prompted.</p>
              <p><strong className="text-foreground">Step 3:</strong> You will open your farmer dashboard or the seller registration flow if you are new.</p>
            </CardContent>
          </Card>

          <LoginCredentialsForm variant="farmer" />

          <p className="text-center text-sm text-muted-foreground">
            <Link to="/sell" className="hover:text-primary transition-colors">
              ← Back to Sell / Register
            </Link>
          </p>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default FarmerLogin;
