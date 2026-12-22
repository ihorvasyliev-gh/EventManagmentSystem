/**
 * Cloudflare Pages Function — the public /submit form
 * URL: POST /api/submit   multipart: event (JSON), poster (image, optional), turnstileToken
 *                          poster_screen, poster_thumb (the poster's lighter copies, optional)
 *
 * Anyone can submit (no account needed): the event is saved as a draft for review. Signed-in
 * admins can publish straight away, or keep their own event as a draft to publish later. The flyer and the event are saved in one request, so an
 * event never arrives without the flyer that was sent with it. Everyone but admins is limited
 * to SUBMIT_LIMIT submissions per network (server/rateLimit.ts).
 *
 * Needs SUPABASE_SERVICE_ROLE_KEY and the R2 binding BUCKET. Optional: TURNSTILE_SECRET_KEY
 * (bot check) and the email settings in server/email.ts (tell admins about new submissions).
 */
import { json, fail, bearerToken } from '../../server/http.ts';
import { supabaseConfig, getCaller, serviceRest, type SupabaseEnv } from '../../server/supabase.ts';
import { verifyTurnstile, type TurnstileEnv } from '../../server/turnstile.ts';
import { type EmailEnv, sendEmail, appUrl } from '../../server/email.ts';
import { type FileBucket, MAX_FLYER_REQUEST_BYTES, storeFlyer, flyerVariantsOf, fileKeyFromUrl, deleteStoredFile } from '../../server/files.ts';
import { checkSubmission, type SubmissionInput } from '../../server/submission.ts';
import { newSubmissionEmail } from '../../server/notifications.ts';
import { SUBMIT_LIMIT, withinRateLimit } from '../../server/rateLimit.ts';

interface Env extends SupabaseEnv, TurnstileEnv, EmailEnv {
  BUCKET?: FileBucket;
}

interface Context {
  request: Request;
  env: Env;
  waitUntil?: (promise: Promise<unknown>) => void;
}

/** Admins to tell about a new submission: NOTIFY_ADMIN_EMAILS, or every admin account */
const adminEmails = async (env: Env, cfg: NonNullable<ReturnType<typeof supabaseConfig>>): Promise<string[]> => {
  if (env.NOTIFY_ADMIN_EMAILS?.trim()) return env.NOTIFY_ADMIN_EMAILS.split(',').map((a) => a.trim());
  const res = await serviceRest(cfg, 'users?select=email&role=eq.admin');
  return res.ok ? ((await res.json()) as Array<{ email: string }>).map((u) => u.email) : [];
};

// Typed by hand (not PagesFunction) so the app's type check and tests can import it
export const onRequestPost = async (context: Context): Promise<Response> => {
  const { request, env } = context;
  const cfg = supabaseConfig(env);
  if (!cfg?.serviceKey) return fail('Submissions are not set up on the server (missing Supabase keys).', 500);

  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_FLYER_REQUEST_BYTES + 256 * 1024) return fail('The flyer is too large (max 15 MB).', 413);

  // Before the upload is read: a flood is turned away cheaply
  const caller = await getCaller(cfg, bearerToken(request));
  if (caller?.role !== 'admin' && !(await withinRateLimit(cfg, SUBMIT_LIMIT, request.headers.get('CF-Connecting-IP')))) {
    const minutes = Math.round(SUBMIT_LIMIT.windowSeconds / 60);
    return json(
      { error: `A lot of events have just been sent from this network. Please wait ${minutes} minutes and send it again: your event stays in the form.` },
      429,
      { 'Retry-After': String(SUBMIT_LIMIT.windowSeconds) }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('Invalid request.', 400);
  }

  if (!caller) {
    const token = form.get('turnstileToken');
    const human = await verifyTurnstile(env, typeof token === 'string' ? token : null, request.headers.get('CF-Connecting-IP'));
    if (!human) return fail('We couldn’t confirm the form was sent by a person. Please complete the check above the Send button and try again.', 403);
  }

  let input: SubmissionInput & { publish?: unknown; poster_url?: unknown };
  try {
    input = JSON.parse(String(form.get('event') ?? ''));
  } catch {
    return fail('Invalid request.', 400);
  }
  const checked = checkSubmission(input);
  if ('error' in checked) return fail(checked.error, 400);
  const isAdmin = caller?.role === 'admin';
  // Admins publish straight away, or keep their own event as a draft to publish later
  const publish = isAdmin && input.publish === true;

  let posterUrl: string | null = null;
  // Admins duplicating an event keep its poster (one already stored here, or an older https one)
  if (caller?.role === 'admin' && typeof input.poster_url === 'string' && input.poster_url.length <= 500 &&
      (fileKeyFromUrl(input.poster_url) || input.poster_url.startsWith('https://'))) {
    posterUrl = input.poster_url;
  } else if (caller && typeof input.poster_url === 'string' && input.poster_url.length <= 500) {
    // Staff sending one of their events in again keep its poster too, only ever a file stored here
    const key = fileKeyFromUrl(input.poster_url);
    if (key) posterUrl = `/api/file/${key}`;
  }
  const poster = form.get('poster');
  if (poster && typeof poster !== 'string') {
    const stored = await storeFlyer(env.BUCKET, poster, flyerVariantsOf(form));
    if ('error' in stored) return fail(stored.error, stored.status);
    posterUrl = stored.url;
  }

  const row = {
    ...checked.row,
    poster_url: posterUrl,
    status: publish ? 'published' : 'draft',
    creator_id: caller?.id ?? null,
    tags: [isAdmin ? 'admin-created' : 'staff-submission']
  };
  const insert = (body: object) => serviceRest(cfg, 'events?select=id', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(body)
  });
  let res = await insert(row);
  // A database without migration 013 has no extra_contacts: save the event without them
  if (res.status === 400 && (await res.clone().text()).includes('extra_contacts')) {
    console.error('events.extra_contacts is missing: run supabase/migrations/013_extra_contacts.sql. Saving without the extra contacts.');
    const { extra_contacts: _dropped, ...withoutContacts } = row;
    res = await insert(withoutContacts);
  }
  if (!res.ok) {
    console.error('Saving a submission failed:', res.status, await res.text());
    const key = poster && typeof poster !== 'string' ? fileKeyFromUrl(posterUrl) : null;
    if (key && env.BUCKET) await deleteStoredFile(env.BUCKET, key).catch(() => undefined);
    return fail('The event could not be saved. Please try again.', 502);
  }
  const [saved] = (await res.json()) as Array<{ id: string }>;

  // A submission waiting for review (not an admin's own draft) is announced to the admins
  if (!publish && !isAdmin) {
    const notify = adminEmails(env, cfg).then((to) => {
      const email = newSubmissionEmail(checked.row, appUrl(env, request));
      return sendEmail(env, { to, ...email, replyTo: checked.row.submitter_email ?? undefined });
    });
    // Called on the context (not destructured): the runtime needs it bound
    if (context.waitUntil) context.waitUntil(notify);
    else await notify;
  }

  return json({ id: saved?.id, status: row.status, posterUrl }, 201);
};
