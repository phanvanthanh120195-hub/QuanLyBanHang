/**
 * Báo cáo — docs/BE/nghiep-vu.md §6. Tổng hợp TRONG SQL (giới hạn CPU của Workers).
 */
import { sql } from 'drizzle-orm'
import { businessDate } from '#shared/core/business-date'
import type { EndOfDay } from '#shared/types/report'
import type { Db } from '../utils/db'
import type { Actor } from './catalog'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Exec = Db | Tx
const TZ = 'Asia/Ho_Chi_Minh'
// SQL thô: postgres.js trả bigint (id, tiền) dạng CHUỖI → luôn đổi sang number
const n = (v: unknown) => Number(v ?? 0)

export async function endOfDay(db: Exec, date: string | undefined, actor: Actor): Promise<EndOfDay> {
  const d = date ?? businessDate()

  if (!actor.isOwner) {
    const [r] = await db.execute<{ c: number; t: string }>(sql`
      select count(*)::int c, coalesce(sum(total), 0) t from invoices
      where business_date = ${d} and status = 1 and created_by = ${actor.userId}`)
    return { scope: 'seller', date: d, invoiceCount: n(r?.c), netRevenue: n(r?.t) }
  }

  const [agg] = await db.execute<{ completed: number; cancelled: number; total: string; cash: string; transfer: string; debt: string; discount: string }>(sql`
    select count(*) filter (where status = 1)::int                      as completed,
           count(*) filter (where status = 2)::int                      as cancelled,
           coalesce(sum(total)           filter (where status = 1), 0)  as total,
           coalesce(sum(cash_amount)     filter (where status = 1), 0)  as cash,
           coalesce(sum(transfer_amount) filter (where status = 1), 0)  as transfer,
           coalesce(sum(debt_amount)     filter (where status = 1), 0)  as debt,
           coalesce(sum(discount)        filter (where status = 1), 0)  as discount
    from invoices where business_date = ${d}`)

  // Lãi gộp (BR13) = Σ(thành tiền dòng − SL × hệ số × giá vốn lúc bán) − giảm giá cấp hoá đơn
  const [gp] = await db.execute<{ g: string }>(sql`
    select coalesce(sum(l.line_total - l.quantity * l.factor * l.cost_price), 0) g
    from invoice_lines l join invoices i on i.id = l.invoice_id
    where i.business_date = ${d} and i.status = 1`)

  const hours = await db.execute<{ h: number; revenue: string; c: number }>(sql`
    select extract(hour from created_at at time zone ${TZ})::int h, sum(total) revenue, count(*)::int c
    from invoices where business_date = ${d} and status = 1 group by 1`)
  const byHourMap = new Map(hours.map(r => [r.h, r]))
  const byHour = Array.from({ length: 24 }, (_, hour) => ({
    hour, revenue: n(byHourMap.get(hour)?.revenue), count: n(byHourMap.get(hour)?.c),
  }))

  const top = await db.execute<{ product_id: number; name: string; base_unit: string; qty: number; revenue: string }>(sql`
    select l.product_id, p.name, p.base_unit, sum(l.quantity * l.factor)::int qty, sum(l.line_total) revenue
    from invoice_lines l join invoices i on i.id = l.invoice_id join products p on p.id = l.product_id
    where i.business_date = ${d} and i.status = 1
    group by l.product_id, p.name, p.base_unit order by revenue desc limit 5`)

  const cancelled = await db.execute<{ id: number; code: string; created_at: string; by: string | null; reason: string | null; total: string }>(sql`
    select i.id, i.code, i.created_at, u.display_name "by", i.cancel_reason reason, i.total
    from invoices i left join user_profiles u on u.user_id = i.cancelled_by
    where i.business_date = ${d} and i.status = 2 order by i.cancelled_at desc`)

  const low = await db.execute<{ id: number; name: string; base_unit: string; stock_qty: number; min_stock: number }>(sql`
    select id, name, base_unit, stock_qty, min_stock from products
    where is_active and stock_qty <= min_stock
    order by (stock_qty - min_stock), name limit 20`)

  const [pur] = await db.execute<{ c: number; total: string; paid: string }>(sql`
    select count(*)::int c, coalesce(sum(total_amount), 0) total, coalesce(sum(paid_amount), 0) paid
    from purchase_receipts
    where status = 1
      and received_at >= (${d}::date)::timestamp at time zone ${TZ}
      and received_at <  (${d}::date + 1)::timestamp at time zone ${TZ}`)

  // Trả hàng theo ngày lập phiếu: giảm doanh thu & lãi của ngày đó
  const [ret] = await db.execute<{ c: number; total: string; cash: string; transfer: string }>(sql`
    select count(*)::int c, coalesce(sum(total_refund), 0) total,
           coalesce(sum(total_refund) filter (where refund_method = 1), 0) cash,
           coalesce(sum(total_refund) filter (where refund_method = 2), 0) transfer
    from sales_returns where business_date = ${d}`)
  const [retGp] = await db.execute<{ g: string }>(sql`
    select coalesce(sum(l.refund_amount - l.quantity * l.factor * l.cost_price), 0) g
    from sales_return_lines l join sales_returns r on r.id = l.return_id
    where r.business_date = ${d}`)

  return {
    scope: 'owner',
    date: d,
    invoiceCount: n(agg?.completed),
    cancelledCount: n(agg?.cancelled),
    netRevenue: n(agg?.total) - n(ret?.total),
    grossProfit: n(gp?.g) - n(agg?.discount) - n(retGp?.g),
    byMethod: { cash: n(agg?.cash), transfer: n(agg?.transfer), debt: n(agg?.debt) },
    byHour,
    topProducts: top.map(r => ({ productId: n(r.product_id), name: r.name, baseUnit: r.base_unit, qty: r.qty, revenue: n(r.revenue) })),
    cancelled: cancelled.map(r => ({ id: n(r.id), code: r.code, time: new Date(r.created_at).toISOString(), by: r.by, reason: r.reason, total: n(r.total) })),
    lowStock: low.map(r => ({ productId: n(r.id), name: r.name, baseUnit: r.base_unit, stockQty: r.stock_qty, minStock: r.min_stock })),
    purchases: { count: n(pur?.c), total: n(pur?.total), paid: n(pur?.paid) },
    returns: { count: n(ret?.c), total: n(ret?.total), cash: n(ret?.cash), transfer: n(ret?.transfer) },
  }
}
