import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ArrowRight, Loader2, Mail, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

const isEmail = (value: string) => value.trim().includes("@");

export type LoginCredentialsVariant = "buyer" | "farmer";

type LoginCredentialsFormProps = {
  variant: LoginCredentialsVariant;
};

export function LoginCredentialsForm({ variant }: LoginCredentialsFormProps) {
  const isFarmer = variant === "farmer";
  const { signInWithOtpEmail, signInWithOtpPhone, verifyOtpPhone } = useAuth();
  const [mobileOrEmail, setMobileOrEmail] = useState("");
  const [otpSent, setOtpSent] = useState<"email" | "phone" | null>(null);
  const [phoneForVerify, setPhoneForVerify] = useState("");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifyLoading, setIsVerifyLoading] = useState(false);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = mobileOrEmail.trim();
    if (!value) {
      toast.error("Enter your Mobile Number or Email ID");
      return;
    }

    setIsLoading(true);
    setOtpSent(null);

    if (isEmail(value)) {
      const { error } = await signInWithOtpEmail(value);
      setIsLoading(false);
      if (error) {
        const msg = error.message || "";
        if (msg.toLowerCase().includes("rate limit")) {
          toast.error(
            "Too many login emails sent. Please wait an hour and try again.",
            { duration: 6000 }
          );
        } else {
          toast.error(msg || "Failed to send link. Try again.");
        }
        return;
      }
      setOtpSent("email");
      toast.success("Check your email for a one-time link to sign in.");
    } else {
      const { error } = await signInWithOtpPhone(value);
      setIsLoading(false);
      if (error) {
        toast.error(error.message || "Failed to send OTP. Try again.");
        return;
      }
      setOtpSent("phone");
      setPhoneForVerify(value);
      toast.success("OTP sent to your mobile. Enter it below.");
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim()) {
      toast.error("Enter the OTP you received");
      return;
    }
    setIsVerifyLoading(true);
    const { error } = await verifyOtpPhone(phoneForVerify, otp);
    setIsVerifyLoading(false);
    if (error) {
      toast.error(error.message || "Invalid OTP. Try again.");
      return;
    }
    toast.success("Signed in successfully!");
  };

  return (
    <Card className="shadow-lg animate-fade-up border-border">
      <CardHeader className="text-center">
        <CardTitle className="font-serif text-2xl">
          {isFarmer ? "Farmer sign in" : "Shopper sign in"}
        </CardTitle>
        <CardDescription>
          {isFarmer
            ? "Use the mobile number or email from your seller registration."
            : "Use the mobile number or email for your shopper account."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!otpSent ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="mobileOrEmail">Mobile Number or Email ID</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="mobileOrEmail"
                  type="text"
                  placeholder="e.g. +91 9876543210 or you@example.com"
                  value={mobileOrEmail}
                  onChange={(e) => setMobileOrEmail(e.target.value)}
                  className="pl-10"
                  disabled={isLoading}
                />
              </div>
            </div>
            <Button type="submit" variant="hero" size="lg" className="w-full" disabled={isLoading}>
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <>Send OTP <ArrowRight className="w-5 h-5" /></>}
            </Button>
          </form>
        ) : otpSent === "email" ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">
              We sent a one-time link to <strong className="text-foreground">{mobileOrEmail}</strong>. Click the link in that email to sign in.
            </p>
            <Button type="button" variant="outline" className="w-full" onClick={() => { setOtpSent(null); setMobileOrEmail(""); }}>
              Use a different email
            </Button>
          </div>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="otp">Enter OTP</Label>
              <div className="relative">
                <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  placeholder="6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="pl-10"
                  maxLength={6}
                  disabled={isVerifyLoading}
                />
              </div>
            </div>
            <Button type="submit" variant="hero" size="lg" className="w-full" disabled={isVerifyLoading}>
              {isVerifyLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verify & Sign In"}
            </Button>
            <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => { setOtpSent(null); setOtp(""); setPhoneForVerify(""); }}>
              Change number
            </Button>
          </form>
        )}

        <div className="text-center space-y-2 pt-2">
          {isFarmer ? (
            <>
              <p className="text-sm text-muted-foreground">
                New seller?{" "}
                <Link to="/sell" className="text-primary hover:underline font-medium">
                  Create a seller account
                </Link>
                .
              </p>
              <p className="text-sm text-muted-foreground">
                Here to shop only?{" "}
                <Link to="/login" className="text-primary hover:underline font-medium">
                  Go to shopper sign in
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                New shopper?{" "}
                <Link to="/consumer-register" className="text-primary hover:underline font-medium">
                  Register here
                </Link>
                .
              </p>
              <p className="text-sm text-muted-foreground">
                Selling produce?{" "}
                <Link to="/farmer-sign-in" className="text-primary hover:underline font-medium">
                  Farmer sign in
                </Link>
                {" "}or{" "}
                <Link to="/sell" className="text-primary hover:underline font-medium">
                  register to sell
                </Link>
                .
              </p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
