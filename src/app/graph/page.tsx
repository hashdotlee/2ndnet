import { redirect } from 'next/navigation';

export default function InventoryGraphPage() {
  redirect('/?view=folder');
}
