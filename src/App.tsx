import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { CartProvider } from "@/contexts/CartContext";
import Index from "./pages/Index";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import ProductEnquiry from "./pages/ProductEnquiry";
import FarmerRegister from "./pages/FarmerRegister";
import Sell from "./pages/Sell";
import ConsumerRegister from "./pages/ConsumerRegister";
import FarmerDashboard from "./pages/FarmerDashboard";
import ConsumerDashboard from "./pages/ConsumerDashboard";
import FarmersNearMe from "./pages/FarmersNearMe";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import BuyerLogin from "./pages/BuyerLogin";
import FarmerLogin from "./pages/FarmerLogin";
import NotFound from "./pages/NotFound";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import OrderConfirmation from "./pages/OrderConfirmation";
import CarrierUpdateShipment from "./pages/CarrierUpdateShipment";

const queryClient = new QueryClient();

/** Allow farmer-register when coming from Sell flow or from Dashboard "Add Product". */
const FarmerRegisterGate = () => {
  const location = useLocation();
  const state = location.state as {
    fromSell?: boolean;
    addProductOnly?: boolean;
    publicFarmerSignup?: boolean;
    fromFarmerDashboardExit?: boolean;
  } | null;
  if (!state?.fromSell && !state?.addProductOnly && !state?.publicFarmerSignup && !state?.fromFarmerDashboardExit) {
    return <Navigate to="/sell" replace />;
  }
  return <FarmerRegister />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <CartProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/products" element={<Products />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/product/:id/enquiry" element={<ProductEnquiry />} />
            <Route path="/farmer-register" element={<FarmerRegisterGate />} />
            <Route path="/sell" element={<Sell />} />
            <Route path="/consumer-register" element={<ConsumerRegister />} />
            <Route path="/farmer-dashboard" element={<FarmerDashboard />} />
            <Route path="/consumer-dashboard" element={<ConsumerDashboard />} />
            <Route path="/consumer-dashboard/messages" element={<ConsumerDashboard />} />
            <Route path="/consumer-dashboard/profile" element={<ConsumerDashboard />} />
            <Route path="/farmers-near-me" element={<FarmersNearMe />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order-confirmation/:orderId" element={<OrderConfirmation />} />
            <Route path="/carrier-update/:token" element={<CarrierUpdateShipment />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/login" element={<BuyerLogin />} />
            <Route path="/farmer-sign-in" element={<FarmerLogin />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
      </CartProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
