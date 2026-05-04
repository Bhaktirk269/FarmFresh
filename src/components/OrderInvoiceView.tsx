/**
 * Print-friendly tax invoice layout (GST illustration — verify with a CA for compliance).
 */
export type InvoiceLine = { product_name: string; quantity: number; unit_price: number };
export type InvoiceOrder = {
  id: string;
  created_at: string;
  total_amount: number;
  delivery_address: string;
  delivery_city: string;
  delivery_state: string;
  delivery_pincode: string;
  guest_name?: string | null;
  guest_email?: string | null;
};

export function OrderInvoiceView(props: {
  order: InvoiceOrder;
  lines: InvoiceLine[];
  buyerDisplay: string;
  buyerEmail?: string | null;
  sellerName: string;
  sellerGstin?: string | null;
  sellerAddress?: string | null;
}) {
  const { order, lines, buyerDisplay, buyerEmail, sellerName, sellerGstin, sellerAddress } = props;
  const taxable = lines.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0);
  const gstRate = 0.09;
  const cgst = taxable * gstRate;
  const sgst = taxable * gstRate;
  const totalWithTax = taxable + cgst + sgst;

  return (
    <div className="invoice-print max-w-3xl mx-auto p-6 text-foreground bg-card border border-border rounded-lg print:border-0 print:shadow-none">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-xl font-bold text-primary">FarmFresh</h1>
          <p className="text-xs text-muted-foreground mt-1">Proforma tax invoice (illustrative GST split)</p>
        </div>
        <div className="text-sm text-right">
          <p className="font-mono font-medium">#{order.id.slice(0, 8).toUpperCase()}</p>
          <p className="text-muted-foreground">{new Date(order.created_at).toLocaleString("en-IN")}</p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-6 py-4 text-sm">
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">Seller</p>
          <p className="font-medium">{sellerName}</p>
          {sellerGstin ? <p className="text-xs mt-1">GSTIN: {sellerGstin}</p> : <p className="text-xs mt-1 text-amber-700">GSTIN not on file — add in farmer profile for B2B.</p>}
          {sellerAddress ? <p className="text-xs text-muted-foreground mt-1 whitespace-pre-line">{sellerAddress}</p> : null}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">Bill to</p>
          <p className="font-medium">{buyerDisplay}</p>
          {buyerEmail ? <p className="text-xs text-muted-foreground">{buyerEmail}</p> : null}
          <p className="text-xs text-muted-foreground mt-1">
            {order.delivery_address}, {order.delivery_city}, {order.delivery_state} — {order.delivery_pincode}
          </p>
        </div>
      </div>

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <th className="py-2 pr-2">Item</th>
            <th className="py-2 pr-2">Qty</th>
            <th className="py-2 pr-2 text-right">Rate</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-b border-border/60">
              <td className="py-2 pr-2">{l.product_name}</td>
              <td className="py-2 pr-2">{l.quantity}</td>
              <td className="py-2 pr-2 text-right">₹{Number(l.unit_price).toFixed(2)}</td>
              <td className="py-2 text-right">₹{(Number(l.unit_price) * l.quantity).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 space-y-1 text-sm border-t border-border pt-4">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Taxable value (assumed)</span>
          <span>₹{taxable.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">CGST @ 9% (illustrative)</span>
          <span>₹{cgst.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">SGST @ 9% (illustrative)</span>
          <span>₹{sgst.toFixed(2)}</span>
        </div>
        <div className="flex justify-between font-semibold pt-2 border-t border-border">
          <span>Grand total (incl. illustrative GST)</span>
          <span>₹{totalWithTax.toFixed(2)}</span>
        </div>
        <p className="text-xs text-muted-foreground pt-2">
          Order total on platform: ₹{Number(order.total_amount).toFixed(2)}. GST lines above are for sample invoicing only; actual liability depends on HSN, exemptions, and registration.
        </p>
      </div>
    </div>
  );
}
