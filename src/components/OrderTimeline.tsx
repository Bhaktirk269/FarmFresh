import { CheckCircle2, Circle, Package, Truck, Home, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export type ShipmentLite = {
  carrier?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  status?: string | null;
  sla_promised_at?: string | null;
  last_note?: string | null;
};

const steps = [
  { key: "placed", label: "Order placed", desc: "We received your order." },
  { key: "advance", label: "Advance / reservation", desc: "Advance payment recorded (if applicable)." },
  { key: "confirmed", label: "Confirmed by farmer", desc: "Seller verified and confirmed." },
  { key: "shipped", label: "Shipped / dispatched", desc: "Courier booked or handed over." },
  { key: "delivered", label: "Delivered", desc: "Delivery completed." },
] as const;

function statusRank(status: string): number {
  const s = status.toLowerCase();
  if (s === "delivered") return 4;
  if (s === "shipped") return 3;
  if (s === "confirmed") return 2;
  if (s === "pending") return 0;
  if (s === "cancelled") return -1;
  return 1;
}

export function OrderTimeline(props: {
  orderStatus: string;
  advancePaid?: boolean;
  createdAt: string;
  shipment?: ShipmentLite | null;
  className?: string;
}) {
  const { orderStatus, advancePaid, createdAt, shipment, className } = props;
  const rank = statusRank(orderStatus);
  const cancelled = orderStatus.toLowerCase() === "cancelled";
  const formatLocal = (iso: string) =>
    new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

  const stepDone = (idx: number) => {
    if (cancelled) return false;
    if (idx === 0) return true;
    if (idx === 1) return advancePaid === true || rank >= 2;
    if (idx === 2) return rank >= 2;
    if (idx === 3) return rank >= 3 || Boolean(shipment?.tracking_number || shipment?.carrier);
    if (idx === 4) return rank >= 4;
    return false;
  };

  const icons = [Clock, Package, CheckCircle2, Truck, Home];

  return (
    <div className={cn("space-y-0", className)}>
      <p className="text-sm font-medium text-foreground mb-3">Order timeline</p>
      {cancelled && (
        <p className="text-sm text-destructive mb-3">This order was cancelled.</p>
      )}
      <ul className="space-y-0">
        {steps.map((st, idx) => {
          const done = stepDone(idx);
          const Icon = icons[idx] ?? Circle;
          return (
            <li key={st.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2",
                    done ? "border-primary bg-primary/10 text-primary" : "border-muted text-muted-foreground bg-muted/40",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                {idx < steps.length - 1 ? (
                  <span className={cn("w-0.5 flex-1 min-h-[20px] my-0.5", done ? "bg-primary/40" : "bg-border")} />
                ) : null}
              </div>
              <div className={cn("pb-6 pt-0.5", idx === steps.length - 1 && "pb-0")}>
                <p className={cn("text-sm font-medium", done ? "text-foreground" : "text-muted-foreground")}>{st.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{st.desc}</p>
                {idx === 0 && (
                  <p className="text-xs text-muted-foreground mt-1">{new Date(createdAt).toLocaleString("en-IN")}</p>
                )}
                {idx === 3 && shipment?.sla_promised_at && (
                  <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                    SLA — promised delivery (local time): {formatLocal(shipment.sla_promised_at)}
                  </p>
                )}
                {idx === 3 && (shipment?.tracking_number || shipment?.carrier) && (
                  <div className="mt-2 text-xs space-y-1">
                    {shipment.carrier ? <p>Courier: <span className="font-medium text-foreground">{shipment.carrier}</span></p> : null}
                    {shipment.tracking_number ? (
                      <p>
                        AWB:{" "}
                        {shipment.tracking_url ? (
                          <a href={shipment.tracking_url} target="_blank" rel="noopener noreferrer" className="text-primary font-medium underline">
                            {shipment.tracking_number}
                          </a>
                        ) : (
                          <span className="font-mono">{shipment.tracking_number}</span>
                        )}
                      </p>
                    ) : null}
                    {shipment.last_note ? <p className="text-muted-foreground">{shipment.last_note}</p> : null}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
