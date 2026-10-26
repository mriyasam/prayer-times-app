alter table public.purchase_items
  add column if not exists crawl_price text,
  add column if not exists crawl_store text,
  add column if not exists crawl_brand text,
  add column if not exists crawl_checked_at timestamptz,
  add column if not exists crawl_offers jsonb not null default '[]'::jsonb;

alter table public.purchase_items
  drop constraint if exists purchase_items_crawl_offers_array,
  add constraint purchase_items_crawl_offers_array check (jsonb_typeof(crawl_offers) = 'array');

comment on column public.purchase_items.crawl_price is 'Lowest recent price supplied by the external grocery-price crawler.';
comment on column public.purchase_items.crawl_store is 'Retailer offering the crawled price.';
comment on column public.purchase_items.crawl_brand is 'Brand associated with the crawled offer.';
comment on column public.purchase_items.crawl_checked_at is 'Time the external crawler last verified this offer.';
comment on column public.purchase_items.crawl_offers is 'Store, price, and brand options supplied by the external grocery-price crawler.';
