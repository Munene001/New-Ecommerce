import { notFound } from 'next/navigation';
import { RowDataPacket } from 'mysql2';
import pool from '@/lib/db';
import IncompleteClient from './components/incompleteClient';

interface ShopRow extends RowDataPacket {
  shop_id: number;
  shop_name: string;
}

export default async function IncompletePaymentsPage({ params }: { params: Promise<{ shopSlug: string }> }) {
  const { shopSlug } = await params;
  const [rows] = await pool.query<ShopRow[]>(
    'SELECT shop_id, shop_name FROM shops WHERE shop_slug = ?',
    [shopSlug]
  );
  if (rows.length === 0) notFound();

  return <IncompleteClient shopId={rows[0].shop_id} shopName={rows[0].shop_name} shopSlug={shopSlug} />;
}
