-- Allow authenticated teachers to insert admin notifications for their own actions
-- (lesson_plan_submitted, assessment_saved, assessment_submitted) without aborting the transaction.
-- Teachers still CANNOT SELECT, UPDATE, or DELETE admin_notifications.

DROP POLICY IF EXISTS admin_notifications_teacher_insert ON public.admin_notifications;
CREATE POLICY admin_notifications_teacher_insert
  ON public.admin_notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    current_setting('app.user_role', true) = 'teacher'
    AND actor_user_id = current_setting('app.user_id', true)
  );
