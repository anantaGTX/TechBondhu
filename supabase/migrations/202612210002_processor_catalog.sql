-- Keep offer summaries small and preserve unknown availability for stale quotes.
create or replace function public.processor_catalog(filters jsonb)
returns jsonb language sql stable security invoker set search_path = public, pg_temp
as $$
with catalog as materialized (
  select p.slug, p.name, p.image_url, b.name::text brand,
    substring(p.name from '(Ryzen [3579]|Core i[3579]|Core Ultra [3579])') series,
    s.name::text socket, cpu.core_count cores, cpu.thread_count threads,
    cpu.base_clock_ghz base, cpu.boost_clock_ghz boost,
    cpu.l3_cache_mb cache, cpu.tdp_w tdp, cpu.ram_types::text[] memory,
    o.price, o.stores, o.price_date,
    case when o.stores > 0 then 'In stock'
         when o.sold_out then 'Out of stock' end availability
  from products p
  join categories c on c.id = p.category_id
  join cpu_specs cpu on cpu.product_id = p.id
  left join brands b on b.id = p.brand_id
  left join cpu_sockets s on s.id = cpu.socket_id
  cross join lateral (
    select min(price) filter (where stock = 'in_stock') price,
      count(distinct merchant_id) filter (where stock = 'in_stock') stores,
      bool_and(stock = 'out_of_stock') sold_out,
      (array_agg(last_checked_at order by price, last_checked_at desc nulls last)
        filter (where stock = 'in_stock'))[1] price_date
    from merchant_listings l join merchants m on m.id = l.merchant_id
    where l.product_id = p.id and l.is_active and m.is_active and l.price > 0
      and coalesce(l.stock_checked_at,l.last_checked_at) > now() - interval '24 hours'
  ) o
  where p.is_active and c.slug = 'processors'
), choices as (
  select key, val, count(*) n from catalog
  cross join lateral (
    values ('brand', brand), ('series', series), ('socket', socket),
      ('cores', cores::text), ('threads', threads::text),
      ('cache', cache::float::text), ('availability', availability)
    union all select 'memory', unnest(memory)
  ) v(key,val) where val is not null group by key,val
), matched as (
  select * from catalog
  where not exists (
    select 1 from regexp_split_to_table(lower(filters->>'q'), '[^a-z0-9]+') token
    where strpos(lower(name), token) = 0
  )
  and (not filters ? 'brand' or filters->'brand' ? brand)
  and (not filters ? 'series' or filters->'series' ? series)
  and (not filters ? 'socket' or filters->'socket' ? socket)
  and (not filters ? 'availability' or filters->'availability' ? availability)
  and (not filters ? 'memory' or filters->'memory' ?| memory)
  and (not filters ? 'cores' or filters->'cores' @> to_jsonb(cores))
  and (not filters ? 'threads' or filters->'threads' @> to_jsonb(threads))
  and (not filters ? 'cache' or filters->'cache' @> to_jsonb(cache))
  and (not filters ? 'min_price' or price >= (filters->>'min_price')::numeric)
  and (not filters ? 'max_price' or price <= (filters->>'max_price')::numeric)
  and (not filters ? 'min_base' or base >= (filters->>'min_base')::numeric)
  and (not filters ? 'min_boost' or boost >= (filters->>'min_boost')::numeric)
  and (not filters ? 'max_tdp' or tdp <= (filters->>'max_tdp')::numeric)
), paged as (
  select * from matched order by
    case when filters->>'sort' = 'recommended' then stores end desc,
    case when filters->>'sort' = 'price_asc' then price end asc nulls last,
    case when filters->>'sort' = 'price_desc' then price end desc nulls last,
    case when filters->>'sort' = 'cores' then cores end desc nulls last,
    case when filters->>'sort' = 'boost' then boost end desc nulls last,
    name, slug
  limit 12 offset ((filters->>'page')::int - 1)::bigint * 12
)
select jsonb_build_object(
  'items', coalesce((select jsonb_agg(paged) from paged),'[]'),
  'total', (select count(*) from matched),
  'facets', coalesce((select jsonb_object_agg(key,options) from (
    select key,jsonb_object_agg(val,n) options from choices group by key
  ) grouped),'{}'),
  'limits', (select jsonb_build_object('price',ceil(max(price)), 'base',max(base),
    'boost',max(boost),'tdp',ceil(max(tdp))) from catalog)
);
$$;
revoke execute on function public.processor_catalog(jsonb) from public, anon, authenticated;
grant execute on function public.processor_catalog(jsonb) to service_role;
notify pgrst, 'reload schema';
