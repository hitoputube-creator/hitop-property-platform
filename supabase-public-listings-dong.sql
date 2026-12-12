-- 홈페이지 공개 매물 주소를 '동/리'까지만 보여주기 (2026-12-12 적용)
-- 모든 종류의 매물에 적용. 번지, 건물명, 동·호수는 공개 화면으로 나가지 않는다.
-- 좌표(lat/lng)는 소수 둘째 자리(약 1km)로 줄여서 내보낸다.

CREATE OR REPLACE FUNCTION public.hitop_mask_address(raw text, cat text, pub text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(
    (select case when x ~ '(^|[[:space:]])[^[:space:]]+(시|군)([[:space:]]|$)' then x else '파주시 ' || x end
       from (select nullif(btrim((regexp_match(
                      regexp_replace(coalesce(c,''), '[[:space:]]*(산[[:space:]]*)?[0-9,.(].*$', ''),
                      '^((?:[^[:space:]]+(?:도|시|군|구|읍|면|동|리)(?:[[:space:]]+|$))+)'))[1]), '') as x, ord
               from unnest(array[pub, raw]) with ordinality as t(c, ord)) q
      where x is not null
      order by (x !~ '(^|[[:space:]])[^[:space:]]+(시|군)([[:space:]]|$)'), ord
      limit 1),
    '파주시')
$function$;

-- public_listings 뷰는 address, display_address, data.publicAddress/displayAddress/mapAddress를
-- 모두 위 함수로 가리고, data.lat/lng는
--   case when (data->>'lat') ~ '^-?[0-9]+(\.[0-9]+)?$' then to_jsonb(round((data->>'lat')::numeric, 2)) end
-- 처럼 반올림한다. 연락처·메모·소유자 정보는 뷰의 허용 목록에 없어서 나가지 않는다.
