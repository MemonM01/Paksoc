// the committee dashboard "backend"
// this runs on supabase not on the website. every time someone on the dashboard
// adds/deletes something it gets sent here, this checks the passcode and then does it.
//
// to update it: supabase -> Edge Functions -> dashboard-api -> paste this whole file -> Deploy
// (changing this file on my laptop does NOTHING until u deploy it)
//
// it uses the admin key so it can change anything, thats why it checks the passcode first.
// its not proper security tho, just stops random people messing with it
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// lets the website talk to this from a different address
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const BUCKET = 'paksoc-media'; // the folder where photos are saved

// sends a reply back to the website
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// the website sends photos as a big long text string,
// this turns it back into an actual image file
function dataUrlToBytes(dataUrl: string) {
  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
  if (!m) throw new Error('bad_image_data');
  return { contentType: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
}

// this runs every time the dashboard sends something
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);

  // read what the website sent
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  const { action, passcode, payload = {} } = body || {};
  if (!action || typeof passcode !== 'string') return json({ ok: false, error: 'bad_request' }, 400);

  // connect to the database with the admin key (supabase gives it to us automaticly)
  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // check the passcode, stop here if its wrong
  const { data: validPasscode, error: verifyErr } = await admin.rpc('verify_passcode', { input: passcode });
  if (verifyErr) return json({ ok: false, error: 'server_error', message: verifyErr.message }, 500);
  if (!validPasscode) return json({ ok: false, error: 'invalid_passcode' }, 401);

  try {
    // do whatever the dashboard asked for
    switch (action) {
      // just checking the passcode (when signing in)
      case 'verify_passcode':
        return json({ ok: true });

      // ----- announcements -----
      case 'post_announcement': {
        const { title, body: text = '', date, pinned = false } = payload;
        if (!title || !date) throw new Error('title and date are required');
        const { error } = await admin.from('announcements').insert({ title, body: text, date, pinned });
        if (error) throw error;
        return json({ ok: true });
      }

      case 'delete_announcement': {
        const { error } = await admin.from('announcements').delete().eq('id', payload.id);
        if (error) throw error;
        return json({ ok: true });
      }

      // ----- events -----
      case 'add_event': {
        const { title, date, time = '', place = '', body: text = '' } = payload;
        if (!title) throw new Error('title is required');
        const { error } = await admin.from('events').insert({ title, date: date || null, time, place, body: text });
        if (error) throw error;
        return json({ ok: true });
      }

      case 'delete_event': {
        const { error } = await admin.from('events').delete().eq('id', payload.id);
        if (error) throw error;
        return json({ ok: true });
      }

      // ----- albums + photos -----
      case 'create_album': {
        const { name, date } = payload;
        if (!name) throw new Error('name is required');
        const { error } = await admin.from('albums').insert({ name, date: date || null });
        if (error) throw error;
        return json({ ok: true });
      }

      // delete the photo files first, then the album
      case 'delete_album': {
        const { id } = payload;
        const { data: photos, error: findErr } = await admin.from('photos').select('storage_path').eq('album_id', id);
        if (findErr) throw findErr;
        const paths = (photos || []).map((p) => p.storage_path).filter(Boolean);
        if (paths.length) await admin.storage.from(BUCKET).remove(paths);
        const { error } = await admin.from('albums').delete().eq('id', id); // cascades photo rows
        if (error) throw error;
        return json({ ok: true });
      }

      // save the photo with a random name so they never clash
      case 'upload_photo': {
        const { albumId, tags = [], caption = '', dataUrl } = payload;
        if (!albumId || !dataUrl) throw new Error('albumId and dataUrl are required');
        const { contentType, bytes } = dataUrlToBytes(dataUrl);
        const path = `photos/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: false });
        if (upErr) throw upErr;
        const { error } = await admin.from('photos').insert({ album_id: albumId, tags, caption, storage_path: path });
        if (error) throw error;
        return json({ ok: true });
      }

      // ----- committee -----
      // upsert = update it if its there already, add it if its not
      case 'set_crew_name': {
        const { memberId, name } = payload;
        if (!memberId) throw new Error('memberId is required');
        const { error } = await admin
          .from('crew_overrides')
          .upsert({ member_id: memberId, name, updated_at: new Date().toISOString() }, { onConflict: 'member_id' });
        if (error) throw error;
        return json({ ok: true });
      }

      case 'upload_crew_poster': {
        const { memberId, name, dataUrl } = payload;
        if (!memberId || !dataUrl) throw new Error('memberId and dataUrl are required');
        const { contentType, bytes } = dataUrlToBytes(dataUrl);
        const path = `posters/${memberId}.jpg`;
        const { error: upErr } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true });
        if (upErr) throw upErr;
        const { error } = await admin.from('crew_overrides').upsert(
          { member_id: memberId, name, has_img: true, storage_path: path, updated_at: new Date().toISOString() },
          { onConflict: 'member_id' },
        );
        if (error) throw error;
        return json({ ok: true });
      }

      case 'remove_crew_poster': {
        const { memberId } = payload;
        if (!memberId) throw new Error('memberId is required');
        await admin.storage.from(BUCKET).remove([`posters/${memberId}.jpg`]);
        const { error } = await admin
          .from('crew_overrides')
          .upsert(
            { member_id: memberId, has_img: false, storage_path: null, updated_at: new Date().toISOString() },
            { onConflict: 'member_id' },
          );
        if (error) throw error;
        return json({ ok: true });
      }

      // ----- last year photo -----
      case 'upload_highlight': {
        const { dataUrl } = payload;
        if (!dataUrl) throw new Error('dataUrl is required');
        const { contentType, bytes } = dataUrlToBytes(dataUrl);
        const { error: upErr } = await admin.storage
          .from(BUCKET)
          .upload('highlight/highlight.jpg', bytes, { contentType, upsert: true });
        if (upErr) throw upErr;
        const { error } = await admin
          .from('site_flags')
          .update({ highlight_img: true, highlight_updated_at: new Date().toISOString() })
          .eq('id', true);
        if (error) throw error;
        return json({ ok: true });
      }

      // ----- charity links -----
      case 'set_charity_field': {
        const { charityId, field, value } = payload;
        if (!charityId || !['org', 'url', 'blurb'].includes(field)) throw new Error('bad charity field');
        const { error } = await admin
          .from('charity_overrides')
          .upsert({ charity_id: charityId, [field]: value, updated_at: new Date().toISOString() }, { onConflict: 'charity_id' });
        if (error) throw error;
        return json({ ok: true });
      }

      // ----- settings -----
      case 'change_passcode': {
        const { newPasscode } = payload;
        if (!newPasscode || newPasscode.length < 4) throw new Error('newPasscode must be at least 4 characters');
        const { error } = await admin.rpc('set_passcode', { input: newPasscode });
        if (error) throw error;
        return json({ ok: true });
      }

      // delete all the example stuff from seed.sql
      case 'clear_samples': {
        await admin.from('photos').delete().eq('sample', true);
        await admin.from('albums').delete().eq('sample', true);
        await admin.from('events').delete().eq('sample', true);
        await admin.from('announcements').delete().eq('sample', true);
        return json({ ok: true });
      }

      // anything else = not a real action
      default:
        return json({ ok: false, error: 'unknown_action' }, 400);
    }
  } catch (e) {
    // something went wrong, tell the website what
    return json({ ok: false, error: 'server_error', message: e instanceof Error ? e.message : String(e) }, 500);
  }
});
