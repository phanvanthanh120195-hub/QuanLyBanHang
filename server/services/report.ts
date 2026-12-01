/**
 * Báo cáo — docs/BE/nghiep-vu.md §6. Tổng hợp TRONG SQL (giới hạn CPU của Workers).
 * Mọi số liệu theo NGÀY KINH DOANH giờ VN (business_date); trả hàng tính vào ngày lập phiếu trả.
 */
import { sql } from 'drizzle-orm'
import { businessDate } from '#shared/core/business-date'
import type { DayStat, EndOfDay, EndOfDayOwner, ReportExport } from '#shared/types/report'
import type { Db } from '../utils/db'
import type { Actor } from './catalog'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Exec = Db | Tx
const TZ = 'Asia/Ho_Chi_Minh'
// SQL thô: postgres.js trả bigint (id, tiền) dạng CHUỖI → luôn đổi sang number
const n = (v: unknown) => Number(v ?? 0)
const addDays = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86400000).toISOString().slice(0, 10)
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1

/**
 * Doanh thu thuần / lãi gộp / số đơn TỪNG NGÀY (ngày không bán = 0).
 * Lãi = Σ(thành tiền dòng − SL × hệ số × giá vốn lúc bán) − giảm giá HĐ − Σ(tiền hoàn − giá vốn hàng trả)
 */
async function dailyStats(db: Exec, from: string, to: string): Promise<DayStat[]> {
  const rows = await db.execute<{ day: string; revenue: string; profit: string; c: number }>(sql`
    with d as (select generate_series(${from}::date, ${to}::date, interval '1 day')::date as day),
    s as (select business_date as day, sum(total) rev, sum(discount) disc, count(*)::int c
          from invoices where status = 1 and business_date between ${from} and ${to} group by 1),
    g as (select i.business_date as day, sum(l.line_total - l.quantity * l.factor * l.cost_price) gp
          from invoice_lines l join invoices i on i.id = l.invoice_id
          where i.status = 1 and i.business_date between ${from} and ${to} group by 1),
    r as (select business_date as day, sum(total_refund) ref
          from sales_returns where business_date between ${from} and ${to} group by 1),
    rg as (select r.business_date as day, sum(l.refund_amount - l.quantity * l.factor * l.cost_price) g
           from sales_return_lines l join sales_returns r on r.id = l.return_id
           where r.business_date between ${from} and ${to} group by 1)
    select to_char(d.day, 'YYYY-MM-DD') as day,
           coalesce(s.rev, 0) - coalesce(r.ref, 0) as revenue,
           coalesce(g.gp, 0) - coalesce(s.disc, 0) - coalesce(rg.g, 0) as profit,
           coalesce(s.c, 0) as c
    from d left join s using (day) left join g using (day) left join r using (day) left join rg using (day)
    order by d.day`)
  return rows.map(r => ({ date: r.day, revenue: n(r.revenue), profit: n(r.profit), count: n(r.c) }))
}

const sumStats = (days: DayStat[]) => days.reduce(
  (a, d) => ({ netRevenue: a.netRevenue + d.revenue, grossProfit: a.grossProfit + d.profit, invoiceCount: a.invoiceCount + d.count }),
  { netRevenue: 0, grossProfit: 0, invoiceCount: 0 },
)

/** Báo cáo của Chủ cho khoảng [from, to] */
export async function reportSummary(db: Exec, from: string, to: string): Promise<EndOfDayOwner> {
  const days = daysBetween(from, to)
  const byDay = await dailyStats(db, from, to)
  const totals = sumStats(byDay)
  const prevFrom = addDays(from, -days)
  const prevTo = addDays(from, -1)
  const previous = { from: prevFrom, to: prevTo, ...sumStats(await dailyStats(db, prevFrom, prevTo)) }

  const [agg] = await db.execute<{ cancelled: number; cash: string; transfer: string; debt: string }>(sql`
    select count(*) filter (where status = 2)::int                      as cancelled,
           coalesce(sum(cash_amount)     filter (where status = 1), 0)  as cash,
           coalesce(sum(transfer_amount) filter (where status = 1), 0)  as transfer,
           coalesce(sum(debt_amount)     filter (where status = 1), 0)  as debt
    from invoices where business_date between ${from} and ${to}`)

  const hours = await db.execute<{ h: number; revenue: string; c: number }>(sql`
    select extract(hour from created_at at time zone ${TZ})::int h, sum(total) revenue, count(*)::int c
    from invoices where business_date between ${from} and ${to} and status = 1 group by 1`)
  const byHourMap = new Map(hours.map(r => [r.h, r]))
  const byHour = Array.from({ length: 24 }, (_, hour) => ({
    hour, revenue: n(byHourMap.get(hour)?.revenue), count: n(byHourMap.get(hour)?.c),
  }))

  const top = await productStats(db, from, to, 10)

  const cancelled = await db.execute<{ id: number; code: string; created_at: string; by: string | null; reason: string | null; total: string }>(sql`
    select i.id, i.code, i.created_at, u.display_name "by", i.cancel_reason reason, i.total
    from invoices i left join user_profiles u on u.user_id = i.cancelled_by
    where i.business_date between ${from} and ${to} and i.status = 2 order by i.cancelled_at desc limit 50`)

  const low = await db.execute<{ id: number; name: string; base_unit: string; stock_qty: number; min_stock: number }>(sql`
    select id, name, base_unit, stock_qty, min_stock from products
    where is_active and stock_qty <= min_stock
    order by (stock_qty - min_stock), name limit 20`)

  const [pur] = await db.execute<{ c: number; total: string; paid: string }>(sql`
    select count(*)::int c, coalesce(sum(total_amount), 0) total, coalesce(sum(paid_amount), 0) paid
    from purchase_receipts
    where status = 1
      and received_at >= (${from}::date)::timestamp at time zone ${TZ}
      and received_at <  (${to}::date + 1)::timestamp at time zone ${TZ}`)

  const [ret] = await db.execute<{ c: number; total: string; cash: string; transfer: string }>(sql`
    select count(*)::int c, coalesce(sum(total_refund), 0) total,
           coalesce(sum(total_refund) filter (where refund_method = 1), 0) cash,
           coalesce(sum(total_refund) filter (where refund_method = 2), 0) transfer
    from sales_returns where business_date between ${from} and ${to}`)

  return {
    scope: 'owner',
    date: to,
    from,
    to,
    days,
    ...totals,
    cancelledCount: n(agg?.cancelled),
    byMethod: { cash: n(agg?.cash), transfer: n(agg?.transfer), debt: n(agg?.debt) },
    byHour,
    byDay,
    topProducts: top.map(r => ({ productId: r.productId, name: r.name, baseUnit: r.baseUnit, qty: r.qty, revenue: r.revenue })),
    cancelled: cancelled.map(r => ({ id: n(r.id), code: r.code, time: new Date(r.created_at).toISOString(), by: r.by, reason: r.reason, total: n(r.total) })),
    lowStock: low.map(r => ({ productId: n(r.id), name: r.name, baseUnit: r.base_unit, stockQty: r.stock_qty, minStock: r.min_stock })),
    purchases: { count: n(pur?.c), total: n(pur?.total), paid: n(pur?.paid) },
    returns: { count: n(ret?.c), total: n(ret?.total), cash: n(ret?.cash), transfer: n(ret?.transfer) },
    previous,
  }
}

/** Bán theo mặt hàng (đã trừ hàng khách trả), xếp theo doanh thu. limit = null → tất cả */
async function productStats(db: Exec, from: string, to: string, limit: number | null) {
  const rows = await db.execute<{ id: number; code: string; name: string; base_unit: string; category: string | null; qty: number; revenue: string; profit: string }>(sql`
    select p.id, p.code, p.name, p.base_unit, c.name category,
           sum(x.qty)::int qty, sum(x.rev) revenue, sum(x.profit) profit
    from (
      select l.product_id, l.quantity * l.factor qty, l.line_total rev, l.line_total - l.quantity * l.factor * l.cost_price profit
      from invoice_lines l join invoices i on i.id = l.invoice_id
      where i.status = 1 and i.business_date between ${from} and ${to}
      union all
      select l.product_id, -l.quantity * l.factor, -l.refund_amount, -(l.refund_amount - l.quantity * l.factor * l.cost_price)
      from sales_return_lines l join sales_returns r on r.id = l.return_id
      where r.business_date between ${from} and ${to}
    ) x
    join products p on p.id = x.product_id left join categories c on c.id = p.category_id
    group by p.id, p.code, p.name, p.base_unit, c.name
    having sum(x.qty) <> 0 or sum(x.rev) <> 0
    order by revenue desc, p.name
    ${limit ? sql`limit ${limit}` : sql``}`)
  return rows.map(r => ({
    productId: n(r.id), code: r.code, name: r.name, baseUnit: r.base_unit, categoryName: r.category,
    qty: n(r.qty), revenue: n(r.revenue), profit: n(r.profit),
  }))
}

export async function endOfDay(db: Exec, date: string | undefined, actor: Actor): Promise<EndOfDay> {
  const d = date ?? businessDate()
  if (!actor.isOwner) {
    const [r] = await db.execute<{ c: number; t: string }>(sql`
      select count(*)::int c, coalesce(sum(total), 0) t from invoices
      where business_date = ${d} and status = 1 and created_by = ${actor.userId}`)
    return { scope: 'seller', date: d, invoiceCount: n(r?.c), netRevenue: n(r?.t) }
  }
  return reportSummary(db, d, d)
}

/** Dữ liệu chi tiết để xuất Excel (chỉ Chủ) */
export async function reportExport(db: Exec, from: string, to: string): Promise<ReportExport> {
  const summary = await reportSummary(db, from, to)
  const products = (await productStats(db, from, to, null))
    .map(({ productId: _id, ...rest }) => rest)
  const invoices = await db.execute<{ code: string; created_at: string; total: string; cash: string; transfer: string; discount: string; status: number; by: string | null; reason: string | null }>(sql`
    select i.code, i.created_at, i.total, i.cash_amount cash, i.transfer_amount transfer, i.discount, i.status,
           u.display_name "by", i.cancel_reason reason
    from invoices i left join user_profiles u on u.user_id = i.created_by
    where i.business_date between ${from} and ${to} order by i.created_at, i.id`)
  const returns = await db.execute<{ code: string; created_at: string; invoice_code: string; total: string; method: number; reason: string | null }>(sql`
    select r.code, r.created_at, i.code invoice_code, r.total_refund total, r.refund_method method, r.reason
    from sales_returns r join invoices i on i.id = r.invoice_id
    where r.business_date between ${from} and ${to} order by r.created_at, r.id`)
  return {
    summary,
    products,
    invoices: invoices.map(r => ({
      code: r.code, time: new Date(r.created_at).toISOString(), total: n(r.total), cash: n(r.cash), transfer: n(r.transfer),
      discount: n(r.discount), status: r.status === 2 ? 'cancelled' : 'completed', by: r.by, cancelReason: r.reason,
    })),
    returns: returns.map(r => ({
      code: r.code, time: new Date(r.created_at).toISOString(), invoiceCode: r.invoice_code, total: n(r.total),
      method: r.method === 2 ? 'transfer' : 'cash', reason: r.reason,
    })),
  }
}
