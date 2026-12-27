import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend/.env');
  }
  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in the current terminal session.');
  }
  if (password.length < 8 || password.length > 200) {
    throw new Error('ADMIN_PASSWORD must be between 8 and 200 characters.');
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let userId: string | undefined;
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not look up the administrator account: ${error.message}`);

    userId = data.users.find((user) => user.email?.toLowerCase() === email)?.id;
    if (userId || data.users.length < 1000) break;
  }

  if (!userId) {
    throw new Error(`No Supabase user was found for ${email}.`);
  }

  const { data: role, error: roleError } = await supabase
    .from('admin_roles')
    .select('is_active')
    .eq('user_id', userId)
    .maybeSingle();

  if (roleError) {
    throw new Error(`Could not verify administrator access: ${roleError.message}`);
  }
  if (!role?.is_active) {
    throw new Error('This account is not an active administrator; password was not changed.');
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(userId, { password });
  if (updateError) {
    throw new Error(`Could not update the administrator password: ${updateError.message}`);
  }

  console.log(`Password reset successfully for ${email}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
