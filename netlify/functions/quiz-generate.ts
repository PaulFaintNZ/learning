// POST /api/quiz-generate  →  drafts quiz questions for a module from its lessons. Authors and admins.
//
// Body: { moduleId, count }   (count: 1 to 10)
// Reply: { added, model }
//
// What the AI is given: for each uploaded video the captions Mux writes of what is said (asked for here when a video
// has none yet; the reply is then 409 until they are ready) and stills from it, the text of each SOP and the captions
// of each set of pictures. A video linked from elsewhere cannot be read. The questions are saved switched off ("In
// quiz" is unticked), so an author reads and edits them before any learner sees one.

import { AiError, configuredModel, request } from './_ai'
import { asUuid, AUTHORS, readBody, requireUser, serviceClient } from './_auth'
import { fetchTranscript, mux, requestCaptions, thumbnailUrl, type MuxAsset } from './_mux'
import { asError, json, type NetlifyHandler } from './_types'

const MAX_FRAMES_TOTAL = 20
const MIN_FRAMES_PER_VIDEO = 4
const SECONDS_PER_FRAME = 15
const MAX_TEXT = 20_000

const SYSTEM = `You write quiz questions for staff training at a New Zealand vending machine business. You are given the lessons of one training module: for each video its narration (what is said, with times) and stills taken at intervals (in order), the text of its procedures (SOPs) and the captions of its step-by-step pictures.

Write questions that check a person understood what to do and why, in the order and with the wording the lessons use. Rules:
- Use only what the lessons show or say. Never add facts from elsewhere, and never guess what something means. The narration is the main teaching; the stills show what is on screen while it is said. If a detail is shown but not explained, do not ask about it. If the lessons give little to ask about, write fewer questions than asked for.
- Ask about the job: the steps, what a screen or colour means, when to do or not do something. Do not ask about example data in a demonstration (customer names, machine numbers, product names, quantities) unless a rule depends on it.
- Plain New Zealand English, short sentences, for people who may not read easily. No trick questions.
- Each question has 3 or 4 options. Usually exactly one is correct. Mark more than one correct only when the lessons really give several right answers and the question says to choose all that apply.
- Wrong options must be plausible but clearly wrong according to the lessons.
- Where a lesson gives a numbered procedure or a clearly stated sequence of steps, include one "order" question about it: kind "order", options are the 3 to 8 steps that belong with is_correct true, listed in the correct order, plus up to 2 plausible steps that do not belong with is_correct false (listed last). The learner must pick exactly the right steps in exactly the right order, so only use it when the order really matters and the lessons state it. Never write more than one order question for every three questions.
- "explanation" is one or two sentences saying why the right answer is right, shown to a learner who got it wrong.
- Do not repeat a question that is already in the quiz.
- Reply only by calling write_questions.`

const TOOL = {
  name: 'write_questions',
  description: 'Give the quiz questions.',
  input_schema: {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['choice', 'order'], description: '"choice" to pick the right option(s); "order" to put steps in order.' },
            prompt: { type: 'string', description: 'The question.' },
            options: {
              type: 'array',
              items: {
                type: 'object',
                properties: { label: { type: 'string' }, is_correct: { type: 'boolean' } },
                required: ['label', 'is_correct'],
              },
            },
            explanation: { type: 'string' },
          },
          required: ['prompt', 'options', 'explanation'],
        },
      },
    },
    required: ['questions'],
  },
}

interface Draft {
  kind?: string
  prompt: string
  explanation: string
  options: { label: string; is_correct: boolean }[]
}

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** An SOP's text without its markup or its (base64) pictures. */
const htmlToText = (html: string): string =>
  html
    .replace(/<img[^>]*>/gi, '')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT)

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** The options with a repeated wording left out (a correct one is kept over a wrong one). */
const dedupe = (options: Draft['options']): Draft['options'] => {
  const seen = new Map<string, Draft['options'][number]>()
  for (const o of options) {
    const key = o.label.toLowerCase()
    const first = seen.get(key)
    if (!first || (o.is_correct && !first.is_correct)) seen.set(key, o)
  }
  return [...seen.values()]
}

type Block = { type: string; [key: string]: unknown }

/**
 * What is said in a video, from the captions Mux writes. `pending` while Mux is still writing them; a video uploaded
 * before captions were switched on has them asked for here. A video with no speech, or whose captions cannot be had,
 * is read from its stills alone.
 */
async function captionsOf(assetId: string | null, playbackId: string): Promise<{ text: string; pending: boolean }> {
  if (!assetId) return { text: '', pending: false }
  try {
    const asset = await mux<MuxAsset>('GET', `/video/v1/assets/${assetId}`)
    const captions = asset.tracks?.find((t) => t.type === 'text' && t.text_source === 'generated_vod')
    if (captions?.status === 'ready') return { text: (await fetchTranscript(playbackId, captions.id)).slice(0, MAX_TEXT), pending: false }
    if (captions?.status === 'preparing') return { text: '', pending: true }
    const audio = asset.tracks?.find((t) => t.type === 'audio')
    if (!captions && audio) {
      await requestCaptions(assetId, audio.id)
      return { text: '', pending: true }
    }
  } catch (e) {
    console.error(`Captions for ${assetId}: ${asError(e).message}`)
  }
  return { text: '', pending: false }
}

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event, AUTHORS)
  if ('statusCode' in who) return who

  const body = readBody(event)
  const moduleId = asUuid(body.moduleId)
  if (!moduleId) return json(400, { error: 'Which module?' })
  const count = Math.min(10, Math.max(1, Math.floor(Number(body.count) || 5)))

  const supabase = serviceClient()
  const [{ data: module }, { data: lessons }, { data: existing }] = await Promise.all([
    supabase.from('modules').select('id, title, summary').eq('id', moduleId).maybeSingle(),
    supabase.from('lessons').select('id, kind, title, body_html, video_source, mux_asset_id, mux_playback_id, duration_seconds').eq('module_id', moduleId).order('position'),
    supabase.from('questions').select('prompt, position').eq('module_id', moduleId),
  ])
  if (!module) return json(404, { error: 'That module no longer exists.' })

  const videos = (lessons ?? []).filter((l) => l.kind === 'video' && l.video_source === 'mux' && l.mux_playback_id)
  const perVideo = Math.max(MIN_FRAMES_PER_VIDEO, Math.floor(MAX_FRAMES_TOTAL / Math.max(1, videos.length)))

  const content: Block[] = [{ type: 'text', text: `Module: ${module.title}\n${module.summary ?? ''}`.trim() }]
  let material = 0
  const skipped: string[] = []
  const waiting: string[] = []
  try {
    for (const [index, lesson] of (lessons ?? []).entries()) {
      const heading = `Lesson ${index + 1}: ${lesson.title}`
      if (lesson.kind === 'sop') {
        const text = htmlToText(lesson.body_html)
        if (text) {
          content.push({ type: 'text', text: `${heading} (procedure)\n${text}` })
          material++
        }
      } else if (lesson.kind === 'pictures') {
        const { data: pictures } = await supabase.from('lesson_pictures').select('caption, position').eq('lesson_id', lesson.id).order('position')
        const steps = (pictures ?? []).map((p, i) => `${i + 1}. ${p.caption.trim()}`).filter((line) => !/^\d+\.$/.test(line))
        if (steps.length) {
          content.push({ type: 'text', text: `${heading} (step-by-step pictures, captions only)\n${steps.join('\n')}` })
          material++
        }
      } else if (lesson.mux_playback_id) {
        const length = lesson.duration_seconds ?? 60
        const frames = Math.min(perVideo, Math.max(MIN_FRAMES_PER_VIDEO, Math.ceil(length / SECONDS_PER_FRAME)))
        const speech = await captionsOf(lesson.mux_asset_id, lesson.mux_playback_id)
        if (speech.pending) {
          waiting.push(lesson.title)
          continue
        }
        content.push({ type: 'text', text: `${heading} (video)${speech.text ? `\nNarration:\n${speech.text}` : '\nNo narration could be read; judge it from the stills.'}\n${frames} stills in order:` })
        for (let i = 0; i < frames; i++) {
          const at = ((i + 0.5) * length) / frames
          content.push({ type: 'text', text: `${clock(at)}` }, { type: 'image', source: { type: 'url', url: thumbnailUrl(lesson.mux_playback_id, at) } })
        }
        material++
      } else if (lesson.kind === 'video') {
        skipped.push(lesson.title)
      }
    }
  } catch (e) {
    return json(500, { error: asError(e).message })
  }
  if (waiting.length) {
    return json(409, { error: `Mux is writing out what is said in "${waiting.join('", "')}". Try again in a few minutes.` })
  }
  if (!material) {
    const linked = (lessons ?? []).filter((l) => l.kind === 'video' && l.video_source === 'link').length
    const preparing = skipped.length - linked
    const reasons = [
      linked ? `${linked === 1 ? 'The video is a link' : 'The videos are links'} (YouTube or similar), and the AI cannot watch linked videos. Upload the file to Mux instead, or add an SOP or picture lesson.` : '',
      preparing > 0 ? 'An uploaded video is still being prepared. Try again in a minute.' : '',
    ].filter(Boolean)
    return json(422, { error: reasons.join(' ') || 'Add a video, pictures or an SOP to this module first.' })
  }

  const known = (existing ?? []).map((q) => `- ${q.prompt}`).join('\n')
  content.push({ type: 'text', text: `${known ? `Questions already in the quiz:\n${known}\n\n` : ''}Write up to ${count} new questions.` })

  const model = await configuredModel()
  const send = (auto: boolean) =>
    request('/messages', {
      method: 'POST',
      timeoutMs: 24_000,
      body: { model, max_tokens: 4000, system: SYSTEM, tools: [TOOL], tool_choice: auto ? { type: 'auto' } : { type: 'tool', name: TOOL.name }, messages: [{ role: 'user', content }] },
    })

  let drafts: Draft[] = []
  try {
    let reply: Record<string, any>
    try {
      reply = await send(false)
    } catch (e) {
      // Some models reason first and refuse a forced tool call.
      if (!(e instanceof AiError && /tool_choice/i.test(e.message))) throw e
      reply = await send(true)
    }
    const call = ((reply.content ?? []) as { type: string; name?: string; input?: { questions?: Draft[] } }[]).find((b) => b.type === 'tool_use' && b.name === TOOL.name)
    drafts = Array.isArray(call?.input?.questions) ? call.input.questions : []
  } catch (e) {
    if (e instanceof AiError) return json(e.status, { error: e.message })
    return json(500, { error: 'The questions could not be written.', detail: asError(e).message })
  }

  const usable = drafts
    .map((d) => {
      const kind = d.kind === 'order' ? 'order' : 'choice'
      const options = dedupe((Array.isArray(d.options) ? d.options : []).map((o) => ({ label: String(o.label ?? '').trim(), is_correct: o.is_correct === true })).filter((o) => o.label))
      return {
        kind,
        prompt: String(d.prompt ?? '').trim(),
        explanation: String(d.explanation ?? '').trim(),
        // An order question's correct options are its steps in order, so they go first; the rest are decoys.
        options: kind === 'order' ? [...options.filter((o) => o.is_correct), ...options.filter((o) => !o.is_correct)].slice(0, 12) : options.slice(0, 8),
      }
    })
    .filter((d) => d.prompt && d.options.length >= 2 && (d.kind === 'order' ? d.options.filter((o) => o.is_correct).length >= 2 : d.options.some((o) => o.is_correct)))
    .slice(0, count)
  if (!usable.length) return json(502, { error: 'The AI did not give any usable questions. Try again.' })

  let position = (existing ?? []).reduce((max, q) => Math.max(max, q.position), 0)
  let added = 0
  for (const draft of usable) {
    position += 1
    const { data: question, error } = await supabase
      .from('questions')
      .insert({ module_id: moduleId, prompt: draft.prompt, explanation: draft.explanation, position, active: false, kind: draft.kind })
      .select('id')
      .single()
    if (error || !question) return json(500, { error: 'A question could not be saved.', detail: error?.message, added })
    const options = await supabase
      .from('question_options')
      .insert(draft.options.map((o, i) => ({ question_id: question.id, label: o.label, is_correct: o.is_correct, position: i + 1 })))
    if (options.error) {
      await supabase.from('questions').delete().eq('id', question.id)
      return json(500, { error: 'A question could not be saved.', detail: options.error.message, added })
    }
    added += 1
  }
  return json(200, { added, model })
}
