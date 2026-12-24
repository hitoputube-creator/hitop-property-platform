-- 홈페이지 공개 매물에 표시·광고 필수항목 6가지를 추가로 내보낸다 (2026-12-24)
-- 총 층수, 방향, 입주가능일, 욕실·화장실 수, 방 수, 지목. 매물 자료(listings)는 바꾸지 않고 공개 뷰의 허용 목록만 늘린다.
do $$
declare
  def text := pg_get_viewdef('public.public_listings'::regclass, true);
  opts text[] := (select reloptions from pg_class where oid = 'public.public_listings'::regclass);
  marker text := $m$'approvalDate', data -> 'approvalDate'::text,$m$;
begin
  if position('''totalFloors''' in def) > 0 then return; end if;
  if position(marker in def) = 0 then raise exception 'public_listings 정의가 예상과 달라 중단합니다'; end if;
  def := replace(def, marker, marker || $m$ 'totalFloors', data -> 'totalFloors'::text, 'direction', data -> 'direction'::text, 'moveInDate', data -> 'moveInDate'::text, 'bathroomCount', data -> 'bathroomCount'::text, 'roomCount', data -> 'roomCount'::text, 'landCategory', data -> 'landCategory'::text,$m$);
  execute 'create or replace view public.public_listings '
    || case when opts is null then '' else 'with (' || array_to_string(opts, ', ') || ') ' end
    || 'as ' || def;
end $$;
