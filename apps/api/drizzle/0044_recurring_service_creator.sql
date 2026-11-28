-- Sunday services are generated from these templates only when the template
-- has a creator. Templates made before any event existed never got one, so no
-- Sunday services were generated for members. Use the church's earliest
-- active administrator.
UPDATE recurring_service_templates AS template
SET created_by = admin.user_id, updated_at = now()
FROM (
  SELECT DISTINCT ON (u.church_id) u.church_id, u.id AS user_id
  FROM users u
  JOIN user_roles ur ON ur.user_id = u.id
  JOIN roles r ON r.id = ur.role_id
  WHERE r.name IN ('SUPER_ADMIN', 'ADMIN')
    AND u.account_status = 'ACTIVE'
  ORDER BY u.church_id, (r.name = 'SUPER_ADMIN') DESC, u.created_at
) AS admin
WHERE admin.church_id = template.church_id
  AND template.created_by IS NULL;
