REVOKE ALL ON FUNCTION public.guard_employee_pay_center() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.route_pay_center_ledger() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.clear_removed_center_assignments() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guard_employee_pay_center() TO service_role;
GRANT EXECUTE ON FUNCTION public.route_pay_center_ledger() TO service_role;
GRANT EXECUTE ON FUNCTION public.clear_removed_center_assignments() TO service_role;