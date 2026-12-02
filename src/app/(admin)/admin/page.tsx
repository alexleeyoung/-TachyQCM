import { redirect } from "next/navigation";

// The only admin section so far: payment receipts. Replace with the admin home when the panel exists.
export default function AdminHomePage() {
  redirect("/admin/payments");
}
