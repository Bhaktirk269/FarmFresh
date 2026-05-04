import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const CART_STORAGE_KEY = "farmfresh_cart";
const CART_PENDING_KEY = "farmfresh_cart_pending"; // just-added item so cart page always shows it
const CART_SHADOW_KEY = "farmfresh_cart_shadow"; // logged-in fallback when cart SELECT is blocked
const CART_CUSTOM_NAMES_KEY = "farmfresh_cart_custom_names"; // product_id -> display name (buyer's wish)
// Cart supports unlimited products (Amazon-style): many different products, any quantity per product.

export interface CartItemProduct {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  unit: string;
  quantity_available: string;
  farmer_id: string;
}

export interface CartItem {
  product_id: string;
  quantity: number;
  product?: CartItemProduct | null;
  /** Custom name set by buyer for this line item (e.g. "Tomatoes for salad") */
  custom_name?: string | null;
}

/** Optional product snapshot so the cart can show the item immediately (optimistic) */
export type CartProductSnapshot = {
  id: string;
  name: string;
  price: number;
  image_url?: string | null;
  unit?: string;
  quantity?: string;
  farmer_id?: string;
};

interface CartContextValue {
  items: CartItem[];
  cartCount: number;
  loading: boolean;
  addToCart: (productId: string, quantity?: number, productSnapshot?: CartProductSnapshot | null) => Promise<{ error: Error | null }>;
  removeFromCart: (productId: string) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  updateCartItemName: (productId: string, displayName: string | null) => void;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

function parseStorageCart(): { product_id: string; quantity: number }[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStorageCart(items: { product_id: string; quantity: number }[]) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
}

function getPendingCartItem(): CartItem | null {
  try {
    const raw = sessionStorage.getItem(CART_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CartItem;
    if (parsed?.product_id && parsed?.quantity != null) return parsed;
    return null;
  } catch {
    return null;
  }
}

function clearPendingCartItem() {
  sessionStorage.removeItem(CART_PENDING_KEY);
}

function parseShadowCart(): CartItem[] {
  try {
    const raw = sessionStorage.getItem(CART_SHADOW_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

function saveShadowCart(list: CartItem[]) {
  try {
    sessionStorage.setItem(CART_SHADOW_KEY, JSON.stringify(list));
  } catch {
    // ignore storage failures
  }
}

function clearShadowCart() {
  sessionStorage.removeItem(CART_SHADOW_KEY);
}

function getCustomNames(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CART_CUSTOM_NAMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function setCustomName(productId: string, name: string | null) {
  const map = getCustomNames();
  if (name == null || name.trim() === "") {
    delete map[productId];
  } else {
    map[productId] = name.trim();
  }
  localStorage.setItem(CART_CUSTOM_NAMES_KEY, JSON.stringify(map));
}

function clearCustomName(productId: string) {
  setCustomName(productId, null);
}

function applyCustomNamesToItems(list: CartItem[]): CartItem[] {
  const names = getCustomNames();
  if (Object.keys(names).length === 0) return list;
  return list.map((i) => ({
    ...i,
    custom_name: names[i.product_id] || i.custom_name,
  }));
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const itemsRef = useRef<CartItem[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  /** Merge server/list result with current state so we never drop items the buyer just added */
  const mergeWithCurrent = useCallback((list: CartItem[]): CartItem[] => {
    const fromServer = new Set(list.map((i) => i.product_id));
    const extra = itemsRef.current.filter((i) => !fromServer.has(i.product_id));
    if (extra.length === 0) return list;
    return [...list, ...extra];
  }, []);

  const fetchCartWithProducts = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const pending = getPendingCartItem();
    const shadow = parseShadowCart();
    if (pending) {
      setItems((prev) => (prev.some((i) => i.product_id === pending.product_id) ? prev : [pending, ...prev]));
      clearPendingCartItem();
    }
    if (shadow.length > 0) {
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.product_id));
        const extra = shadow.filter((i) => !seen.has(i.product_id));
        return extra.length ? [...extra, ...prev] : prev;
      });
    }
    setLoading(true);
    if (user) {
      // Merge guest cart (localStorage) into server when user is logged in — do NOT clear localStorage yet
      const stored = parseStorageCart();
      if (stored.length > 0) {
        for (const entry of stored) {
          const { data: existing } = await supabase
            .from("cart_items")
            .select("quantity")
            .eq("user_id", user.id)
            .eq("product_id", entry.product_id)
            .maybeSingle();
          const newQty = (existing?.quantity ?? 0) + entry.quantity;
          await supabase.from("cart_items").upsert(
            { user_id: user.id, product_id: entry.product_id, quantity: newQty },
            { onConflict: "user_id,product_id" }
          );
        }
      }

      const { data: cartRows, error: cartError } = await supabase
        .from("cart_items")
        .select("product_id, quantity")
        .eq("user_id", user.id);
      if (cartError) {
        console.error("Cart fetch error:", cartError);
        const storedFallback = parseStorageCart();
        if (storedFallback.length > 0) {
          const { data: products } = await supabase
            .from("products")
            .select("id, name, price, image_url, unit, quantity, farmer_id")
            .in("id", storedFallback.map((s) => s.product_id));
          const productMap = new Map((products || []).map((p) => [p.id, { ...p, quantity_available: p.quantity }]));
          const list: CartItem[] = storedFallback.map((s) => ({
            product_id: s.product_id,
            quantity: s.quantity,
            product: productMap.get(s.product_id) ?? null,
          }));
          setItems(applyCustomNamesToItems(mergeWithCurrent(list)));
          // keep shadow; this is a fallback path
        } else {
          const shadowFallback = parseShadowCart();
          if (shadowFallback.length > 0) {
            setItems(applyCustomNamesToItems(mergeWithCurrent(shadowFallback)));
          } else {
            const pending = getPendingCartItem();
            if (pending) {
              setItems(applyCustomNamesToItems(mergeWithCurrent([pending])));
              clearPendingCartItem();
            } else {
              setItems((prev) => (prev.length ? prev : []));
            }
          }
        }
        setLoading(false);
        return;
      }
      if (!cartRows?.length) {
        // Read-after-write: just-added item may not be visible yet; retry once for logged-in user
        await new Promise((r) => setTimeout(r, 300));
        const { data: retryRows } = await supabase
          .from("cart_items")
          .select("product_id, quantity")
          .eq("user_id", user.id);
        if (retryRows?.length) {
          const productIds = [...new Set(retryRows.map((r) => r.product_id))];
          const { data: products } = await supabase
            .from("products")
            .select("id, name, price, image_url, unit, quantity, farmer_id")
            .in("id", productIds);
          const productMap = new Map(
            (products || []).map((p: { id: string; name: string; price: number; image_url: string | null; unit?: string; quantity?: string; farmer_id: string }) => [
              p.id,
              { ...p, quantity_available: p.quantity ?? "0", unit: p.unit ?? "kg" },
            ])
          );
          const list: CartItem[] = retryRows.map((r) => ({
            product_id: r.product_id,
            quantity: r.quantity,
            product: productMap.get(r.product_id) ?? null,
          }));
          setItems(applyCustomNamesToItems(mergeWithCurrent(list)));
          setLoading(false);
          return;
        }
        const storedFallback = parseStorageCart();
        if (storedFallback.length > 0) {
          const { data: products } = await supabase
            .from("products")
            .select("id, name, price, image_url, unit, quantity, farmer_id")
            .in("id", storedFallback.map((s) => s.product_id));
          const productMap = new Map((products || []).map((p) => [p.id, { ...p, quantity_available: p.quantity }]));
          const list: CartItem[] = storedFallback.map((s) => ({
            product_id: s.product_id,
            quantity: s.quantity,
            product: productMap.get(s.product_id) ?? null,
          }));
          setItems(applyCustomNamesToItems(mergeWithCurrent(list)));
        } else {
          const shadowFallback = parseShadowCart();
          if (shadowFallback.length > 0) {
            setItems(applyCustomNamesToItems(mergeWithCurrent(shadowFallback)));
          } else {
            const pending = getPendingCartItem();
            if (pending) {
              setItems(applyCustomNamesToItems(mergeWithCurrent([pending])));
              clearPendingCartItem();
            } else {
              setItems((prev) => (prev.length ? prev : []));
            }
          }
        }
        setLoading(false);
        return;
      }
      const productIds = [...new Set(cartRows.map((r) => r.product_id))];
      const { data: products } = await supabase
        .from("products")
        .select("id, name, price, image_url, unit, quantity, farmer_id")
        .in("id", productIds);
      const productMap = new Map(
        (products || []).map((p: { id: string; name: string; price: number; image_url: string | null; unit?: string; quantity?: string; farmer_id: string }) => [
          p.id,
          { ...p, quantity_available: p.quantity ?? "0", unit: p.unit ?? "kg" },
        ])
      );
      let list: CartItem[] = cartRows.map((r) => ({
        product_id: r.product_id,
        quantity: r.quantity,
        product: productMap.get(r.product_id) ?? null,
      }));
      const pending = getPendingCartItem();
      if (pending && !list.some((i) => i.product_id === pending.product_id)) {
        list = [pending, ...list];
        clearPendingCartItem();
      }
      setItems(applyCustomNamesToItems(mergeWithCurrent(list)));
      if (stored.length > 0) saveStorageCart([]);
      if (shadow.length > 0) clearShadowCart();
    } else {
      const stored = parseStorageCart();
      if (stored.length === 0) {
        setItems([]);
        setLoading(false);
        return;
      }
      const { data: products } = await supabase
        .from("products")
        .select("id, name, price, image_url, unit, quantity, farmer_id")
        .in("id", stored.map((s) => s.product_id));
      const productMap = new Map((products || []).map((p) => [p.id, { ...p, quantity_available: p.quantity }]));
      const list: CartItem[] = stored.map((s) => ({
        product_id: s.product_id,
        quantity: s.quantity,
        product: productMap.get(s.product_id) ?? null,
      }));
      setItems(applyCustomNamesToItems(mergeWithCurrent(list)));
    }
    setLoading(false);
  }, [mergeWithCurrent]);

  useEffect(() => {
    fetchCartWithProducts();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      fetchCartWithProducts();
    });
    return () => subscription.unsubscribe();
  }, [fetchCartWithProducts]);

  const addToCart = useCallback(
    async (productId: string, quantity = 1, productSnapshot?: CartProductSnapshot | null) => {
      const { data: { user } } = await supabase.auth.getUser();

      const productForDisplay: CartItemProduct | null = productSnapshot
        ? {
            id: productSnapshot.id,
            name: productSnapshot.name,
            price: productSnapshot.price,
            image_url: productSnapshot.image_url ?? null,
            unit: productSnapshot.unit ?? "kg",
            quantity_available: productSnapshot.quantity ?? "0",
            farmer_id: productSnapshot.farmer_id ?? "",
          }
        : null;

      if (user) {
        await supabase.auth.refreshSession();
        let qty = quantity;
        const { data: rpcData, error: rpcError } = await supabase.rpc("add_to_cart", {
          p_product_id: productId,
          p_quantity: quantity,
        });
        if (rpcError) {
          const msg = (rpcError as { message?: string }).message || "";
          const rpcMissing = msg.includes("does not exist") || msg.includes("not found");
          if (rpcMissing) {
            // Fallback: use direct table access when RPC is not deployed
            const { data: existingRows, error: selectError } = await supabase
              .from("cart_items")
              .select("quantity")
              .eq("user_id", user.id)
              .eq("product_id", productId);
            if (selectError) {
              console.error("Cart select error:", selectError);
              toast.error("Could not add to cart. Run the add_to_cart SQL in Supabase SQL Editor (see supabase/RUN_IN_SUPABASE_SQL_EDITOR.sql).");
              await fetchCartWithProducts();
              return { error: selectError as unknown as Error };
            }
            const existingQty = Array.isArray(existingRows)
              ? existingRows.reduce((sum, r) => sum + (Number(r?.quantity) || 0), 0)
              : 0;
            qty = existingQty + quantity;
            const { error: upsertError } = await supabase.from("cart_items").upsert(
              { user_id: user.id, product_id: productId, quantity: qty },
              { onConflict: "user_id,product_id" }
            );
            if (upsertError) {
              console.error("Cart upsert error:", upsertError);
              toast.error("Could not add to cart. Please try again.");
              await fetchCartWithProducts();
              return { error: upsertError as unknown as Error };
            }
          } else {
            console.error("Cart add_to_cart RPC error:", rpcError);
            toast.error(msg ? `Cart error: ${msg.slice(0, 80)}${msg.length > 80 ? "…" : ""}` : "Could not add to cart. Please try again.");
            await fetchCartWithProducts();
            return { error: rpcError as unknown as Error };
          }
        } else {
          qty = typeof rpcData === "number" ? rpcData : quantity;
        }
        const newItem: CartItem = {
          product_id: productId,
          quantity: qty,
          product: productForDisplay ?? undefined,
        };
        const prev = itemsRef.current;
        const idx = prev.findIndex((i) => i.product_id === productId);
        const nextItems = idx >= 0 ? prev.map((i, iidx) => (iidx === idx ? newItem : i)) : [...prev, newItem];
        itemsRef.current = nextItems;
        setItems(nextItems);
        // Shadow cart: ensures cart page shows items even if server SELECT is blocked.
        // This never merges into server (unlike CART_STORAGE_KEY), so it won't double-increment quantities.
        const shadow = parseShadowCart();
        const sIdx = shadow.findIndex((i) => i.product_id === productId);
        const nextShadow = sIdx >= 0 ? shadow.map((i, ii) => (ii === sIdx ? newItem : i)) : [newItem, ...shadow];
        saveShadowCart(nextShadow);
        if (productForDisplay) {
          sessionStorage.setItem(CART_PENDING_KEY, JSON.stringify(newItem));
        }
        await fetchCartWithProducts();
        return { error: null };
      } else {
        const stored = parseStorageCart();
        const existing = stored.find((s) => s.product_id === productId);
        const nextStored = existing
          ? stored.map((s) => (s.product_id === productId ? { ...s, quantity: s.quantity + quantity } : s))
          : [...stored, { product_id: productId, quantity }];
        saveStorageCart(nextStored);
        const qty = existing ? existing.quantity + quantity : quantity;
        const newItem: CartItem = {
          product_id: productId,
          quantity: qty,
          product: productForDisplay ?? undefined,
        };
        const prevGuest = itemsRef.current;
        const idxGuest = prevGuest.findIndex((i) => i.product_id === productId);
        const nextItemsGuest = idxGuest >= 0 ? prevGuest.map((i, iidx) => (iidx === idxGuest ? newItem : i)) : [...prevGuest, newItem];
        itemsRef.current = nextItemsGuest;
        setItems(nextItemsGuest);
        if (productForDisplay) {
          sessionStorage.setItem(CART_PENDING_KEY, JSON.stringify(newItem));
        }
        return { error: null };
      }
    },
    [fetchCartWithProducts]
  );

  const updateCartItemName = useCallback((productId: string, displayName: string | null) => {
    setCustomName(productId, displayName);
    setItems((prev) =>
      prev.map((i) =>
        i.product_id === productId ? { ...i, custom_name: displayName?.trim() || undefined } : i
      )
    );
  }, []);

  const removeFromCart = useCallback(
    async (productId: string) => {
      clearCustomName(productId);
      setItems((prev) => prev.filter((i) => i.product_id !== productId));

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { error: rpcError } = await supabase.rpc("remove_from_cart", { p_product_id: productId });
        if (rpcError) {
          const msg = (rpcError as { message?: string }).message || "";
          if (msg.includes("does not exist") || msg.includes("not found")) {
            const { error: deleteError } = await supabase
              .from("cart_items")
              .delete()
              .eq("user_id", user.id)
              .eq("product_id", productId);
            if (deleteError) {
              toast.error("Could not remove item. Please try again.");
            }
          } else {
            toast.error("Could not remove item. Please try again.");
          }
        }
      } else {
        saveStorageCart(parseStorageCart().filter((s) => s.product_id !== productId));
      }
      await fetchCartWithProducts();
    },
    [fetchCartWithProducts]
  );

  const updateQuantity = useCallback(
    async (productId: string, quantity: number) => {
      if (quantity < 1) {
        await removeFromCart(productId);
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("cart_items").upsert(
          { user_id: user.id, product_id: productId, quantity },
          { onConflict: "user_id,product_id" }
        );
      } else {
        const stored = parseStorageCart();
        const next = stored.map((s) => (s.product_id === productId ? { ...s, quantity } : s));
        saveStorageCart(next);
      }
      await fetchCartWithProducts();
    },
    [removeFromCart, fetchCartWithProducts]
  );

  const cartCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        cartCount,
        loading,
        addToCart,
        removeFromCart,
        updateQuantity,
        updateCartItemName,
        refreshCart: fetchCartWithProducts,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
