alter policy fit_photo_read on storage.objects
using(bucket_id='fede-fit-progress' and exists(
  select 1 from public.fit_students s where s.id::text=(storage.foldername(objects.name))[1] and s.photo_consent
));
alter policy fit_photo_upload on storage.objects
with check(bucket_id='fede-fit-progress' and array_length(storage.foldername(objects.name),1)=1 and exists(
  select 1 from public.fit_students s where s.id::text=(storage.foldername(objects.name))[1]
    and s.photo_consent and s.status='active'
    and (s.coach_id=(select auth.uid()) or (s.user_id=(select auth.uid()) and s.allow_checkins))
));
alter policy fit_photo_delete on storage.objects
using(bucket_id='fede-fit-progress' and exists(
  select 1 from public.fit_students s where s.id::text=(storage.foldername(objects.name))[1]
    and (s.coach_id=(select auth.uid()) or (s.user_id=(select auth.uid()) and objects.owner_id=(select auth.uid())::text))
));
