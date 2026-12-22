import { OrdersView } from "@/components/orders/orders-view";

export default function PosOrdersPage() {
  return (
    <OrdersView
      sourceFilter="admin_kot"
      title="POS Orders"
      subtitle="View and manage all Counter POS (Take Away & Delivery) orders"
    />
  );
}
