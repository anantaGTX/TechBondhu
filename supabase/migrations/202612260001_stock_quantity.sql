alter table public.merchant_listings
    add column if not exists stock_quantity integer check (stock_quantity >= 0);
notify pgrst, 'reload schema';
