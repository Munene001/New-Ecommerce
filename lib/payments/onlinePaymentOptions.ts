import pool from '@/lib/db';
import { RowDataPacket } from 'mysql2';

// Which payment methods a shop accepts for online orders.
// Same rules as GET /api/shops/payments (what the checkout shows):
// - no shop_payment_settings row: cash on delivery on, M-Pesa off;
// - M-Pesa is on only when the active type has its details saved
//   (shop_direct_mpesa, shop_stk_push or shop_kopokopo).

interface SettingsRow extends RowDataPacket {
  payment_setting_id: number;
  cod_enabled: number;
  active_payment_type: 'direct_mpesa' | 'stk_push' | 'kopokopo' | null;
}

const DETAILS_TABLE = {
  direct_mpesa: 'shop_direct_mpesa',
  stk_push: 'shop_stk_push',
  kopokopo: 'shop_kopokopo',
} as const;

export interface OnlinePaymentOptions {
  codEnabled: boolean;
  mpesaEnabled: boolean;
  // The active M-Pesa type, null when M-Pesa is off
  mpesaType: SettingsRow['active_payment_type'];
}

export async function getOnlinePaymentOptions(shopId: number): Promise<OnlinePaymentOptions> {
  const [settings] = await pool.query<SettingsRow[]>(
    `SELECT payment_setting_id, cod_enabled, active_payment_type
     FROM shop_payment_settings
     WHERE shop_id = ?`,
    [shopId]
  );

  if (settings.length === 0) {
    return { codEnabled: true, mpesaEnabled: false, mpesaType: null };
  }

  const setting = settings[0];
  let mpesaEnabled = false;

  if (setting.active_payment_type && setting.active_payment_type in DETAILS_TABLE) {
    // Table name comes from the fixed map above, never from input.
    const table = DETAILS_TABLE[setting.active_payment_type];
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM ${table} WHERE payment_setting_id = ? LIMIT 1`,
      [setting.payment_setting_id]
    );
    mpesaEnabled = rows.length > 0;
  }

  return {
    codEnabled: setting.cod_enabled === 1,
    mpesaEnabled,
    mpesaType: mpesaEnabled ? setting.active_payment_type : null,
  };
}
