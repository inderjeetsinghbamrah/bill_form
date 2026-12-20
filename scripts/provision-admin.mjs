#!/usr/bin/env node
/**
 * Server-side provisioning helper for the PSBTE & IT Admin account.
 * No invite link required — sets password directly via hidden prompt and confirms email.
 *
 * Usage:
 *   node --env-file=.env.local scripts/provision-admin.mjs --set-password
 *   node --env-file=.env.local scripts/provision-admin.mjs --link-existing
 */
import readline from "readline";
import { createClient } from "@supabase/supabase-js";
import { Pool } from "pg";

const ADMIN_EMAIL = "inderjeet.s.bamrah@gmail.com";
const mode = process.argv[2];

if (mode !== "--set-password" && mode !== "--link-existing") {
  console.error(
    "Usage: node --env-file=.env.local scripts/provision-admin.mjs <--set-password|--link-existing>"
  );
  process.exit(1);
}

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.DATABASE_URL;

if (!supabaseUrl || !serviceRoleKey || !databaseUrl) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DATABASE_URL."
  );
  process.exit(1);
}

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    const origWrite = rl._writeToOutput;
    let muted = false;
    rl._writeToOutput = function (str) {
      if (muted && !str.includes("\n") && !str.includes("\r")) return;
      origWrite.call(rl, str);
    };
    process.stdout.write(question);
    muted = true;
    rl.question("", (answer) => {
      muted = false;
      process.stdout.write("\n");
      rl.close();
      resolve(answer);
    });
  });
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    perPage: 1000,
  });
  if (listErr) throw listErr;
  let user =
    listData.users.find(
      (u) => (u.email || "").trim().toLowerCase() === ADMIN_EMAIL
    ) ?? null;

  if (mode === "--set-password") {
    const password = await promptHidden(
      `Enter new password for ${ADMIN_EMAIL} (min 12 chars): `
    );
    if (!password || password.length < 12) {
      console.error("Password must be at least 12 characters.");
      process.exit(1);
    }
    const confirm = await promptHidden("Confirm password: ");
    if (password !== confirm) {
      console.error("Passwords do not match.");
      process.exit(1);
    }

    if (!user) {
      const { data: created, error: createErr } =
        await supabase.auth.admin.createUser({
          email: ADMIN_EMAIL,
          password,
          email_confirm: true,
          app_metadata: { psbte_admin: true, role: "super_admin" },
        });
      if (createErr) throw createErr;
      user = created.user;
    } else {
      const { data: updated, error: updateErr } =
        await supabase.auth.admin.updateUserById(user.id, {
          password,
          email_confirm: true,
          app_metadata: {
            ...(user.app_metadata || {}),
            psbte_admin: true,
            role: "super_admin",
          },
        });
      if (updateErr) throw updateErr;
      user = updated.user;
    }
  } else {
    if (!user) {
      console.error(`No Supabase Auth user found for ${ADMIN_EMAIL}.`);
      process.exit(1);
    }
    const { error: updateErr } = await supabase.auth.admin.updateUserById(
      user.id,
      {
        email_confirm: true,
        app_metadata: {
          ...(user.app_metadata || {}),
          psbte_admin: true,
          role: "super_admin",
        },
      }
    );
    if (updateErr) throw updateErr;
  }

  await pool.query(
    `INSERT INTO public.psbte_proforma_admins (user_id, email, role, is_active, updated_at)
     VALUES ($1, $2, 'super_admin', true, now())
     ON CONFLICT (email) DO UPDATE
     SET user_id = EXCLUDED.user_id,
         role = 'super_admin',
         is_active = true,
         updated_at = now()`,
    [user.id, ADMIN_EMAIL]
  );

  console.log(`Admin ready for ${ADMIN_EMAIL} (${user.id}).`);
  const path = process.env.ADMIN_PORTAL_PATH;
  if (path) {
    console.log(`Secret login path: /${path}`);
  }
} catch (err) {
  console.error("Admin provisioning failed:", err);
  process.exit(1);
} finally {
  await pool.end();
}
