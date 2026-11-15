import { supabase } from "@/integrations/supabase/client";

/**
 * Resolve only the signed-in user's active business; never guess a tenant.
 */
export async function getBusinessId(): Promise<string> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: emp } = await (supabase as any)
        .from('employees')
        .select('business_id')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .order('business_id', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (emp?.business_id) return emp.business_id;
    }
  } catch {
    // fall through
  }

  try {
    const { data: businessAccess, error: businessError } = await supabase
      .rpc('get_user_business_access');

    if (!businessError && businessAccess && businessAccess.length > 0) {
      return businessAccess[0].business_id;
    }
  } catch {
    // RPC failed, try fallback
  }

  return "";
}
