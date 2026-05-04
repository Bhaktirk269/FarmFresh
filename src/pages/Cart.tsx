import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCart } from "@/contexts/CartContext";
import { Loader2, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import noProductImage from "@/assets/no-product-image.svg";
import { getListingImageUrl, normalizeProductFeatures } from "@/lib/productListingImage";

const Cart = () => {
  const navigate = useNavigate();
  const { items, loading, updateQuantity, removeFromCart, refreshCart, updateCartItemName } = useCart();

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  if (loading && items.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-24 flex items-center justify-center min-h-[40vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
        <Footer />
      </div>
    );
  }

  const total = items.reduce(
    (sum, i) => sum + (i.product ? Number(i.product.price) * i.quantity : 0),
    0
  );

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="pt-24 pb-20 container mx-auto px-4">
        <h1 className="font-serif text-3xl font-bold text-foreground mb-6">Your Cart</h1>

        {items.length === 0 ? (
          <Card className="border-border">
            <CardContent className="py-16 text-center">
              <ShoppingCart className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
              <p className="text-lg font-medium text-foreground">Your cart is empty</p>
              <p className="text-muted-foreground mt-1">Add as many products as you need—no limit. Browse and add to cart like on Amazon.</p>
              <Button asChild className="mt-6" size="lg">
                <Link to="/products">Shop products</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
              {items.map((item) => {
                const price = item.product ? Number(item.product.price) : 0;
                const lineTotal = price * item.quantity;
                const feat = normalizeProductFeatures(item.product?.features);
                const imageUrl = getListingImageUrl(item.product?.image_url ?? null, feat, noProductImage);
                const displayName = item.custom_name?.trim() || item.product?.name || "Product";

                return (
                  <Card key={item.product_id} className="border-border overflow-hidden">
                    <CardContent className="p-0">
                      <div className="flex flex-col sm:flex-row gap-4 p-4">
                        <div className="w-full sm:w-24 h-24 rounded-lg overflow-hidden bg-muted shrink-0">
                          <img
                            src={imageUrl}
                            alt={displayName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="space-y-1">
                            <Input
                              value={displayName}
                              onChange={(e) => updateCartItemName(item.product_id, e.target.value || null)}
                              placeholder="Edit name (e.g. Tomatoes for salad)"
                              className="font-medium h-9 text-foreground border-dashed"
                            />
                            <Link
                              to={`/product/${item.product_id}`}
                              className="text-xs text-muted-foreground hover:text-primary"
                            >
                              View product
                            </Link>
                          </div>
                          <p className="text-lg font-bold text-primary mt-1">
                            ₹{price.toFixed(2)}/kg
                          </p>
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => updateQuantity(item.product_id, item.quantity - 1)}
                            >
                              <Minus className="w-4 h-4" />
                            </Button>
                            <Input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) =>
                                updateQuantity(
                                  item.product_id,
                                  Math.max(1, parseInt(e.target.value, 10) || 1)
                                )
                              }
                              className="w-16 h-8 text-center"
                            />
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => updateQuantity(item.product_id, item.quantity + 1)}
                            >
                              <Plus className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => removeFromCart(item.product_id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-semibold text-foreground">
                            ₹{lineTotal.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <div className="lg:col-span-1">
              <Card className="border-border sticky top-24">
                <CardHeader>
                  <CardTitle>Order summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal ({items.reduce((s, i) => s + i.quantity, 0)} item{items.reduce((s, i) => s + i.quantity, 0) !== 1 ? "s" : ""})</span>
                    <span>₹{total.toFixed(2)}</span>
                  </div>
                  <div className="border-t border-border pt-4 flex justify-between font-semibold text-foreground text-base">
                    <span>Total</span>
                    <span>₹{total.toFixed(2)}</span>
                  </div>
                  <Button asChild className="w-full gap-2 bg-primary hover:bg-primary/90" size="lg">
                    <Link to="/checkout">Proceed to Checkout</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full" size="sm">
                    <Link to="/products">Continue Shopping</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default Cart;
