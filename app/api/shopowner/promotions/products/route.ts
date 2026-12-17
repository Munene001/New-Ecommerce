// app/api/shopowner/promotions/products/route.ts
//
// GET ?shopId=&promotionId= : the shop's products for the promotion form (promotionId left out for
// a new promotion). The chosen ones are saved with the promotion (../route.ts).
import { NextRequest, NextResponse } from 'next/server';
import { verifyShopAccess } from '@/lib/role/helper';
import { loadShopProducts } from '@/lib/promotionProducts';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = parseInt(searchParams.get('shopId') || '', 10);
    if (isNaN(shopId)) return NextResponse.json({ error: 'shopId required' }, { status: 400 });
    const idParam = searchParams.get('promotionId');
    const promotionId = idParam ? parseInt(idParam, 10) : null;
    if (promotionId !== null && isNaN(promotionId)) {
      return NextResponse.json({ error: 'Invalid promotionId' }, { status: 400 });
    }

    const { authorized, response } = await verifyShopAccess(req, shopId);
    if (!authorized) return response;

    return NextResponse.json({ success: true, products: await loadShopProducts(shopId, promotionId) });
  } catch (error) {
    console.error('[Promotions] products GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}
