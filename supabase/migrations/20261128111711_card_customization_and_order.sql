alter table public.preparations add column color text, add column sort_order integer;
alter table public.responses add column color text, add column sort_order integer;
alter table public.preparations drop constraint preparations_icon_check, add constraint preparations_icon_check check (icon ~ '^[a-z0-9][a-z0-9-]{0,63}$');
alter table public.responses drop constraint responses_icon_check, add constraint responses_icon_check check (icon ~ '^[a-z0-9][a-z0-9-]{0,63}$');
alter table public.preparations add constraint preparations_color_check check (color ~ '^#[0-9A-Fa-f]{6}$'), add constraint preparations_sort_order_check check (sort_order >= 0);
alter table public.responses add constraint responses_color_check check (color ~ '^#[0-9A-Fa-f]{6}$'), add constraint responses_sort_order_check check (sort_order >= 0);
create index preparations_owner_sort_idx on public.preparations(user_id,sort_order,created_at,id);
create index responses_owner_sort_idx on public.responses(user_id,preparation_id,sort_order,created_at,id);
