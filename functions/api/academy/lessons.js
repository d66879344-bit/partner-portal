import { ensureAcademy, lessonView } from "../../_lib/academy.js";

// Public, no sign-in: the lessons that are published and have a video.
export async function onRequestGet(context) {
  const { env } = context;
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    await ensureAcademy(env);
    const res = await env.DB.prepare(
      `SELECT * FROM academy_lessons
       WHERE published = 1 AND (video_key IS NOT NULL OR (video_url IS NOT NULL AND video_url <> ''))
       ORDER BY sort_order, id`
    ).all();
    return Response.json({ ok: true, lessons: (res.results || []).map(lessonView) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
